import { randomBytes } from "crypto";
import bcrypt from "bcryptjs";
import { NextResponse } from "next/server";
import { auth } from "@/auth";
import { associateDeskOpen } from "@/lib/associate-gate";
import { recordAudit } from "@/lib/audit";
import { prisma } from "@/lib/db";
import { clientIp } from "@/lib/rate-limit";
import { rejectCrossOrigin } from "@/lib/same-origin";
import { slugify, uniqueSlug } from "@/lib/slug";

export async function POST(req: Request, context: { params: Promise<{ id: string }> }) {
  const origin = rejectCrossOrigin(req);
  if (origin) return origin;
  const session = await auth();
  if (!session?.user || session.user.role !== "ADMIN") {
    return NextResponse.json({ error: "Sem permissão" }, { status: 403 });
  }
  if (!(await associateDeskOpen(session.user.id))) {
    return NextResponse.json({ error: "Digite a senha de associados." }, { status: 401 });
  }

  const { id } = await context.params;
  const application = await prisma.associateApplication.findUnique({ where: { id } });
  if (!application) return NextResponse.json({ error: "Cadastro não encontrado." }, { status: 404 });

  const json = await req.json().catch(() => null);
  const action = String(json?.action || "");

  if (action === "unlink") {
    await prisma.associateApplication.update({ where: { id }, data: { userId: null } });
    await recordAudit({
      action: "associate.column.unlink",
      actorId: session.user.id,
      actorEmail: session.user.email,
      targetType: "associateApplication",
      targetId: id,
      detail: application.professionalName,
      ip: clientIp(req),
    });
    return NextResponse.json({ ok: true });
  }

  if (action === "pause" || action === "resume") {
    if (!application.userId) {
      return NextResponse.json({ error: "Esta ficha não está ligada a um colunista." }, { status: 400 });
    }
    await prisma.user.update({
      where: { id: application.userId },
      data: { active: action === "resume" },
    });
    await recordAudit({
      action: action === "resume" ? "associate.column.resume" : "associate.column.pause",
      actorId: session.user.id,
      actorEmail: session.user.email,
      targetType: "associateApplication",
      targetId: id,
      detail: application.professionalName,
      ip: clientIp(req),
    });
    return NextResponse.json({ ok: true });
  }

  if (action === "link") {
    const userId = String(json?.userId || "");
    const user = await prisma.user.findUnique({ where: { id: userId } });
    if (!user || user.role !== "COLUMNIST") {
      return NextResponse.json({ error: "Escolha uma conta de colunista." }, { status: 400 });
    }
    const taken = await prisma.associateApplication.findUnique({ where: { userId } });
    if (taken && taken.id !== id) {
      return NextResponse.json({ error: "Essa conta já está ligada a outra ficha." }, { status: 409 });
    }
    await prisma.associateApplication.update({ where: { id }, data: { userId } });
    await recordAudit({
      action: "associate.column.link",
      actorId: session.user.id,
      actorEmail: session.user.email,
      targetType: "associateApplication",
      targetId: id,
      detail: user.email,
      ip: clientIp(req),
    });
    return NextResponse.json({ ok: true });
  }

  if (action === "create") {
    if (application.userId) {
      return NextResponse.json({ error: "Esta ficha já está ligada a uma conta." }, { status: 400 });
    }
    const email = application.email?.trim().toLowerCase() || "";
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      return NextResponse.json({ error: "Grave um e-mail na ficha antes de criar a conta." }, { status: 400 });
    }
    const existing = await prisma.user.findUnique({ where: { email } });
    if (existing) {
      return NextResponse.json(
        { error: "Já existe uma conta com esse e-mail. Ligue a ficha a ela." },
        { status: 409 },
      );
    }
    const password = randomBytes(9).toString("base64url");
    const slug = await uniqueSlug(application.professionalName, async (candidate) => {
      const found = await prisma.user.findUnique({ where: { slug: candidate } });
      return Boolean(found);
    });
    const user = await prisma.user.create({
      data: {
        name: application.professionalName,
        email,
        passwordHash: await bcrypt.hash(password, 10),
        slug: slugify(slug),
        bio: application.bio.slice(0, 2000),
        role: "COLUMNIST",
        roleLabel: "Colunista",
        active: false,
        approved: false,
        mustChangePassword: true,
      },
      select: { id: true, email: true },
    });
    await prisma.associateApplication.update({ where: { id }, data: { userId: user.id } });
    await recordAudit({
      action: "associate.column.create",
      actorId: session.user.id,
      actorEmail: session.user.email,
      targetType: "associateApplication",
      targetId: id,
      detail: user.email,
      ip: clientIp(req),
    });
    return NextResponse.json({ ok: true, password });
  }

  return NextResponse.json({ error: "Ação inválida." }, { status: 400 });
}
