import { NextResponse } from "next/server";
import { recordAudit } from "@/lib/audit";
import { prisma } from "@/lib/db";
import { clientIp } from "@/lib/rate-limit";
import { rejectCrossOrigin } from "@/lib/same-origin";
import { requireStoreStaff } from "@/lib/store-access";
import { zipDigits } from "@/lib/store-freight";

type Params = { params: Promise<{ id: string }> };

function text(value: unknown, max: number) {
  return String(value ?? "")
    .replace(/\u0000/g, "")
    .trim()
    .slice(0, max);
}

export async function PATCH(req: Request, { params }: Params) {
  const origin = rejectCrossOrigin(req);
  if (origin) return origin;
  const { session, error } = await requireStoreStaff();
  if (error || !session) return error;
  const { id } = await params;
  const existing = await prisma.storeAuthor.findUnique({ where: { id } });
  if (!existing) return NextResponse.json({ error: "Associado não encontrado." }, { status: 404 });
  const body = (await req.json().catch(() => null)) as Record<string, unknown> | null;
  if (!body) return NextResponse.json({ error: "Dados inválidos." }, { status: 400 });

  const name = text(body.name, 120);
  if (name.length < 2) return NextResponse.json({ error: "Informe o nome do associado." }, { status: 400 });
  const state = text(body.state, 2).toUpperCase();
  if (state && state.length !== 2) return NextResponse.json({ error: "A UF precisa ter 2 letras." }, { status: 400 });
  const email = text(body.email, 180).toLowerCase();
  if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    return NextResponse.json({ error: "E-mail inválido." }, { status: 400 });
  }
  const originZip = zipDigits(text(body.originZip, 12));
  if (originZip && originZip.length !== 8) {
    return NextResponse.json({ error: "O CEP de postagem precisa ter 8 dígitos." }, { status: 400 });
  }

  const author = await prisma.storeAuthor.update({
    where: { id },
    data: {
      name,
      state,
      email,
      phone: text(body.phone, 30),
      originZip,
      mercadoPagoCollectorId: text(body.mercadoPagoCollectorId, 40),
      notes: text(body.notes, 500),
      active: body.active !== false,
    },
  });
  await recordAudit({
    action: "store.author.update",
    actorId: session.user.id,
    actorEmail: session.user.email,
    targetType: "storeAuthor",
    targetId: author.id,
    detail: author.name,
    ip: clientIp(req),
  });
  return NextResponse.json({ author });
}
