import { NextResponse } from "next/server";
import { auth } from "@/auth";
import { associateDeskOpen } from "@/lib/associate-gate";
import {
  associateCategoryLabel,
  parseAssociateDesk,
  parseAssociateReview,
  registrationNumbersCollide,
} from "@/lib/associate";
import { recordAudit } from "@/lib/audit";
import { prisma } from "@/lib/db";
import { sendPortalMail } from "@/lib/mail";
import { siteConfig } from "@/data/site";
import { clientIp } from "@/lib/rate-limit";
import { rejectCrossOrigin } from "@/lib/same-origin";

export async function PATCH(req: Request, context: { params: Promise<{ id: string }> }) {
  const origin = rejectCrossOrigin(req);
  if (origin) return origin;
  const session = await auth();
  if (!session?.user || session.user.role !== "ADMIN") {
    return NextResponse.json({ error: "Sem permissão" }, { status: 403 });
  }
  if (!(await associateDeskOpen(session.user.id))) {
    return NextResponse.json({ error: "Digite a senha de associados." }, { status: 401 });
  }

  const json = await req.json().catch(() => null);
  const action = String(json?.action || "");
  if (action === "update") {
    const parsed = parseAssociateDesk((json || {}) as Record<string, unknown>);
    if ("error" in parsed) return NextResponse.json({ error: parsed.error }, { status: 400 });
    const { id } = await context.params;
    const existing = await prisma.associateApplication.findUnique({ where: { id } });
    if (!existing) return NextResponse.json({ error: "Cadastro não encontrado." }, { status: 404 });
    if (parsed.data.registrationNumber) {
      const others = await prisma.associateApplication.findMany({
        where: { id: { not: id }, registrationNumber: { not: "" } },
        select: { registrationNumber: true, professionalName: true },
      });
      const taken = others.find((item) =>
        registrationNumbersCollide(item.registrationNumber, parsed.data.registrationNumber),
      );
      if (taken) {
        return NextResponse.json(
          { error: `O número ${parsed.data.registrationNumber} já é de ${taken.professionalName}.` },
          { status: 409 },
        );
      }
    }
    try {
      await prisma.associateApplication.update({ where: { id }, data: parsed.data });
    } catch {
      return NextResponse.json({ error: "E-mail ou CPF já está em outra ficha." }, { status: 409 });
    }
    await recordAudit({
      action: "associate.application.update",
      actorId: session.user.id,
      actorEmail: session.user.email,
      targetType: "associateApplication",
      targetId: id,
      detail: parsed.data.professionalName,
      ip: clientIp(req),
    });
    return NextResponse.json({ ok: true });
  }
  if (!["save", "receive", "refuse", "reopen"].includes(action)) {
    return NextResponse.json({ error: "Ação inválida." }, { status: 400 });
  }

  const review = parseAssociateReview({
    category: json?.category,
    registrationNumber: json?.registrationNumber,
    refusalNote: json?.refusalNote,
  });
  if ("error" in review) return NextResponse.json({ error: review.error }, { status: 400 });

  const { id } = await context.params;
  const existing = await prisma.associateApplication.findUnique({ where: { id } });
  if (!existing) return NextResponse.json({ error: "Cadastro não encontrado." }, { status: 404 });

  if (action === "reopen") {
    if (existing.status !== "REFUSED") {
      return NextResponse.json({ error: "Só um cadastro recusado volta para a fila." }, { status: 400 });
    }
    await prisma.associateApplication.update({
      where: { id },
      data: { status: "PENDING", refusalNote: "" },
    });
    await recordAudit({
      action: "associate.application.reopen",
      actorId: session.user.id,
      actorEmail: session.user.email,
      targetType: "associateApplication",
      targetId: id,
      detail: existing.professionalName,
      ip: clientIp(req),
    });
    return NextResponse.json({ ok: true });
  }

  if (action === "refuse") {
    if (existing.status !== "PENDING") {
      return NextResponse.json({ error: "Só um cadastro em análise pode ser recusado." }, { status: 400 });
    }
    await prisma.associateApplication.update({
      where: { id },
      data: {
        status: "REFUSED",
        refusalNote: review.refusalNote,
        category: review.category,
        registrationNumber: review.registrationNumber,
      },
    });
    await recordAudit({
      action: "associate.application.refuse",
      actorId: session.user.id,
      actorEmail: session.user.email,
      targetType: "associateApplication",
      targetId: id,
      detail: existing.professionalName,
      ip: clientIp(req),
    });
    if (existing.email) {
      await sendPortalMail({
        to: existing.email,
        subject: "Cadastro de associado — Ajoia Brasil",
        text: [
          `Olá, ${existing.professionalName}.`,
          "",
          "A AJOIA Brasil não concluiu este cadastro de associado.",
          `Se quiser tratar do pedido, escreva para ${siteConfig.email}.`,
        ].join("\n"),
      });
    }
    return NextResponse.json({ ok: true });
  }

  if (action === "receive" && existing.status !== "PENDING") {
    return NextResponse.json({ error: "Este cadastro já saiu da fila." }, { status: 400 });
  }
  if (action === "receive" || existing.status === "RECEIVED") {
    if (!review.category || !review.registrationNumber) {
      return NextResponse.json(
        { error: "Informe a categoria e o número do registro." },
        { status: 400 },
      );
    }
  }

  const received = action === "receive";
  await prisma.associateApplication.update({
    where: { id },
    data: {
      category: review.category,
      registrationNumber: review.registrationNumber,
      ...(received ? { status: "RECEIVED" } : {}),
    },
  });

  await recordAudit({
    action: received ? "associate.application.receive" : "associate.application.save",
    actorId: session.user.id,
    actorEmail: session.user.email,
    targetType: "associateApplication",
    targetId: id,
    detail: existing.professionalName,
    ip: clientIp(req),
  });

  if (received && review.category && existing.email) {
    await sendPortalMail({
      to: existing.email,
      subject: "Associado recebido — Ajoia Brasil",
      text: [
        `Olá, ${existing.professionalName}.`,
        "",
        "A AJOIA Brasil recebeu o seu cadastro de associado.",
        `Categoria: ${associateCategoryLabel(review.category)}`,
        `Número de registro: ${review.registrationNumber}`,
        "",
        "Este registro é interno. Ele não abre página nem conta de colunista.",
      ].join("\n"),
    });
  }

  return NextResponse.json({ ok: true });
}
