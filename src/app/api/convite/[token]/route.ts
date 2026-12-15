import { NextResponse } from "next/server";
import { saveAssociateSlot, removeAssociateFile, type AssociateFileSlot } from "@/lib/associate-files";
import {
  ASSOCIATE_RECEIVED_MESSAGE,
  inviteIsOpen,
  parseAssociateFields,
} from "@/lib/associate";
import { recordAudit } from "@/lib/audit";
import { prisma } from "@/lib/db";
import { sendPortalMail } from "@/lib/mail";
import { clientIp, isRateLimited } from "@/lib/rate-limit";
import { rejectCrossOrigin } from "@/lib/same-origin";
import { readTurnstileToken, turnstileError } from "@/lib/turnstile";

export const runtime = "nodejs";

const RECEIVED = { ok: true, message: ASSOCIATE_RECEIVED_MESSAGE };

function uploaded(form: FormData, name: string) {
  const value = form.get(name);
  return value instanceof File && value.size > 0 ? value : null;
}

export async function POST(req: Request, context: { params: Promise<{ token: string }> }) {
  const origin = rejectCrossOrigin(req);
  if (origin) return origin;

  const ip = clientIp(req);
  if (await isRateLimited(`associate:${ip}`, 8, 60 * 60 * 1000)) {
    return NextResponse.json(
      { error: "Muitos envios. Tente de novo mais tarde." },
      { status: 429 },
    );
  }

  const { token } = await context.params;
  const invite = await prisma.associateInvite.findUnique({ where: { token } });
  if (!invite || !inviteIsOpen(invite)) {
    return NextResponse.json({ error: "Este convite não está aberto." }, { status: 404 });
  }

  const form = await req.formData().catch(() => null);
  if (!form) return NextResponse.json({ error: "Envie o formulário de novo." }, { status: 400 });

  const parsed = parseAssociateFields(form);
  if ("error" in parsed) {
    if (parsed.error === "honeypot") {
      return NextResponse.json(RECEIVED, { status: 201 });
    }
    return NextResponse.json({ error: parsed.error }, { status: 400 });
  }

  const captcha = await turnstileError(
    readTurnstileToken({
      turnstileToken: String(form.get("cf-turnstile-response") || ""),
    }),
    ip,
  );
  if (captcha) return NextResponse.json({ error: captcha }, { status: 400 });

  const data = parsed.data;
  const existing = await prisma.associateApplication.findFirst({
    where: { OR: [{ email: data.email }, { cpf: data.cpf }] },
    select: { id: true },
  });
  if (existing) return NextResponse.json(RECEIVED, { status: 201 });

  const slots: { slot: AssociateFileSlot; file: File; optional?: boolean }[] = [
    { slot: "carteira", file: uploaded(form, "photoCard")! },
    { slot: "coluna", file: uploaded(form, "photoColumn")! },
    { slot: "documento", file: uploaded(form, "identityDocument")! },
  ];
  if (!slots[0].file) return NextResponse.json({ error: "Envie a foto 3x4." }, { status: 400 });
  if (!slots[1].file) return NextResponse.json({ error: "Envie a foto de colunista." }, { status: 400 });
  if (!slots[2].file) {
    return NextResponse.json({ error: "Envie a cópia do documento com foto e CPF." }, { status: 400 });
  }
  const registryFile = uploaded(form, "registryDocument");
  if (registryFile) slots.push({ slot: "registro", file: registryFile, optional: true });

  const saved: string[] = [];
  const keys: Partial<Record<AssociateFileSlot, string>> = {};
  try {
    for (const item of slots) {
      const result = await saveAssociateSlot(item.slot, item.file);
      if ("error" in result) {
        await Promise.all(saved.map((key) => removeAssociateFile(key)));
        return NextResponse.json({ error: result.error }, { status: 400 });
      }
      saved.push(result.key);
      keys[item.slot] = result.key;
    }

    await prisma.associateApplication.create({
      data: {
        inviteId: invite.id,
        ...data,
        photoCardKey: keys.carteira!,
        photoColumnKey: keys.coluna!,
        identityDocumentKey: keys.documento!,
        registryDocumentKey: keys.registro || "",
      },
    });
  } catch {
    await Promise.all(saved.map((key) => removeAssociateFile(key)));
    const again = await prisma.associateApplication.findFirst({
      where: { OR: [{ email: data.email }, { cpf: data.cpf }] },
      select: { id: true },
    });
    if (again) return NextResponse.json(RECEIVED, { status: 201 });
    return NextResponse.json({ error: "Não foi possível guardar o cadastro." }, { status: 500 });
  }

  await recordAudit({
    action: "associate.application.create",
    actorEmail: data.email,
    targetType: "associateApplication",
    detail: data.professionalName,
    ip,
  });

  await sendPortalMail({
    replyTo: data.email,
    subject: "[Associação] novo cadastro de associado",
    text: [
      `Nome profissional: ${data.professionalName}`,
      `Nome completo: ${data.fullName}`,
      `E-mail: ${data.email}`,
      "",
      "A ficha está em Associados, aguardando aprovação.",
      "Este cadastro não cria conta de colunista.",
    ].join("\n"),
  });

  await sendPortalMail({
    to: data.email,
    subject: "Cadastro recebido — Ajoia Brasil",
    text: [
      `Olá, ${data.professionalName}.`,
      "",
      "Recebemos o cadastro de associado. A associação confere os dados antes de concluir o registro.",
      "Este formulário não abre conta nem página no site.",
    ].join("\n"),
  });

  return NextResponse.json(RECEIVED, { status: 201 });
}
