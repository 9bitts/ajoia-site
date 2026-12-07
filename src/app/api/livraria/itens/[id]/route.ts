import { NextResponse } from "next/server";
import { Prisma } from "@prisma/client";
import { recordAudit } from "@/lib/audit";
import { prisma } from "@/lib/db";
import { clientIp } from "@/lib/rate-limit";
import { rejectCrossOrigin } from "@/lib/same-origin";
import { requireStoreStaff } from "@/lib/store-access";
import { parseStoreItem } from "@/lib/store-input";
import { itemInclude, itemWriteData, replaceComboParts, uniqueItemSlug } from "@/lib/store";

type Params = { params: Promise<{ id: string }> };

function uniqueMessage(error: unknown) {
  if (!(error instanceof Prisma.PrismaClientKnownRequestError) || error.code !== "P2002") {
    return null;
  }
  const target = String(error.meta?.target || "");
  if (target.includes("isbn")) return "Este ISBN já está cadastrado.";
  return "Já existe um item com este endereço.";
}

export async function GET(_req: Request, { params }: Params) {
  const { error } = await requireStoreStaff();
  if (error) return error;
  const { id } = await params;
  const item = await prisma.storeItem.findUnique({ where: { id }, include: itemInclude });
  if (!item) return NextResponse.json({ error: "Item não encontrado." }, { status: 404 });
  return NextResponse.json({ item });
}

export async function PATCH(req: Request, { params }: Params) {
  const origin = rejectCrossOrigin(req);
  if (origin) return origin;

  const { session, error } = await requireStoreStaff();
  if (error || !session) return error;

  const { id } = await params;
  const existing = await prisma.storeItem.findUnique({ where: { id } });
  if (!existing) return NextResponse.json({ error: "Item não encontrado." }, { status: 404 });

  const json = await req.json().catch(() => null);
  const parsed = parseStoreItem(json, "update");
  if ("error" in parsed) return NextResponse.json({ error: parsed.error }, { status: 400 });
  const data = parsed.data;

  if (data.categoryId) {
    const category = await prisma.storeCategory.findUnique({
      where: { id: data.categoryId },
      select: { id: true },
    });
    if (!category) return NextResponse.json({ error: "Categoria inválida." }, { status: 400 });
  }

  const slug = await uniqueItemSlug(data.slug || existing.slug, existing.id);
  if (data.authorId) {
    const author = await prisma.storeAuthor.findUnique({ where: { id: data.authorId }, select: { id: true, name: true } });
    if (!author) return NextResponse.json({ error: "Associado inválido." }, { status: 400 });
    if (!data.authors) data.authors = author.name;
  }

  try {
    const item = await prisma.storeItem.update({
      where: { id },
      data: itemWriteData(data, slug),
      include: itemInclude,
    });
    const comboError = await replaceComboParts(item.id, data.isCombo ? data.comboParts : []);
    if (comboError) return NextResponse.json({ error: comboError }, { status: 400 });

    await recordAudit({
      action: "store.item.update",
      actorId: session.user.id,
      actorEmail: session.user.email,
      targetType: "storeItem",
      targetId: item.id,
      detail: item.name,
      ip: clientIp(req),
    });

    return NextResponse.json({ item });
  } catch (err) {
    const message = uniqueMessage(err);
    if (message) return NextResponse.json({ error: message }, { status: 409 });
    throw err;
  }
}

export async function DELETE(req: Request, { params }: Params) {
  const origin = rejectCrossOrigin(req);
  if (origin) return origin;

  const { session, error } = await requireStoreStaff();
  if (error || !session) return error;

  const { id } = await params;
  const existing = await prisma.storeItem.findUnique({ where: { id }, select: { id: true, name: true } });
  if (!existing) return NextResponse.json({ error: "Item não encontrado." }, { status: 404 });

  try {
    await prisma.storeItem.delete({ where: { id } });
  } catch (error) {
    const code = typeof error === "object" && error && "code" in error ? String(error.code) : "";
    if (code === "P2003") {
      return NextResponse.json({ error: "Esta obra faz parte de um combo. Tire ela do combo antes de apagar." }, { status: 409 });
    }
    throw error;
  }
  await recordAudit({
    action: "store.item.delete",
    actorId: session.user.id,
    actorEmail: session.user.email,
    targetType: "storeItem",
    targetId: id,
    detail: existing.name,
    ip: clientIp(req),
  });

  return NextResponse.json({ ok: true });
}
