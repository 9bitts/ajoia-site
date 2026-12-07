import { NextResponse } from "next/server";
import { recordAudit } from "@/lib/audit";
import { prisma } from "@/lib/db";
import { clientIp } from "@/lib/rate-limit";
import { rejectCrossOrigin } from "@/lib/same-origin";
import { uniqueSlug } from "@/lib/slug";
import { ensureBookstore } from "@/lib/store-defaults";
import { requireStoreStaff } from "@/lib/store-access";
import { zipDigits } from "@/lib/store-freight";

function text(value: unknown, max: number) {
  return String(value ?? "")
    .replace(/\u0000/g, "")
    .trim()
    .slice(0, max);
}

function authorInput(body: Record<string, unknown>) {
  const name = text(body.name, 120);
  if (name.length < 2) return { error: "Informe o nome do associado." };
  const state = text(body.state, 2).toUpperCase();
  if (state && state.length !== 2) return { error: "A UF precisa ter 2 letras." };
  const email = text(body.email, 180).toLowerCase();
  if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return { error: "E-mail inválido." };
  const originZip = zipDigits(text(body.originZip, 12));
  if (originZip && originZip.length !== 8) return { error: "O CEP de postagem precisa ter 8 dígitos." };
  return {
    data: {
      name,
      state,
      email,
      phone: text(body.phone, 30),
      originZip,
      notes: text(body.notes, 500),
      active: body.active !== false,
    },
  };
}

export async function GET() {
  const { error } = await requireStoreStaff();
  if (error) return error;
  await ensureBookstore();
  const authors = await prisma.storeAuthor.findMany({
    orderBy: { name: "asc" },
    select: {
      id: true,
      slug: true,
      name: true,
      state: true,
      email: true,
      phone: true,
      originZip: true,
      mercadoPagoCollectorId: true,
      active: true,
      notes: true,
      mpTokenExpiresAt: true,
    },
  });
  return NextResponse.json({ authors });
}

export async function POST(req: Request) {
  const origin = rejectCrossOrigin(req);
  if (origin) return origin;
  const { session, error } = await requireStoreStaff();
  if (error || !session) return error;
  const body = (await req.json().catch(() => null)) as Record<string, unknown> | null;
  if (!body) return NextResponse.json({ error: "Dados inválidos." }, { status: 400 });
  const parsed = authorInput(body);
  if ("error" in parsed) return NextResponse.json({ error: parsed.error }, { status: 400 });
  const slug = await uniqueSlug(parsed.data.name, async (candidate) => {
    const found = await prisma.storeAuthor.findUnique({ where: { slug: candidate }, select: { id: true } });
    return Boolean(found);
  });
  const author = await prisma.storeAuthor.create({
    data: { ...parsed.data, slug },
    select: { id: true, name: true, slug: true },
  });
  await recordAudit({
    action: "store.author.create",
    actorId: session.user.id,
    actorEmail: session.user.email,
    targetType: "storeAuthor",
    targetId: author.id,
    detail: author.name,
    ip: clientIp(req),
  });
  return NextResponse.json({ author }, { status: 201 });
}
