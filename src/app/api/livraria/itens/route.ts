import { NextResponse } from "next/server";
import { Prisma } from "@prisma/client";
import { recordAudit } from "@/lib/audit";
import { prisma } from "@/lib/db";
import { clientIp } from "@/lib/rate-limit";
import { rejectCrossOrigin } from "@/lib/same-origin";
import { requireStoreStaff } from "@/lib/store-access";
import { parseStoreItem } from "@/lib/store-input";
import { itemInclude, itemWriteData, replaceComboParts, uniqueItemSlug } from "@/lib/store";

function uniqueMessage(error: unknown) {
  if (!(error instanceof Prisma.PrismaClientKnownRequestError) || error.code !== "P2002") {
    return null;
  }
  const target = String(error.meta?.target || "");
  if (target.includes("isbn")) return "Este ISBN já está cadastrado.";
  return "Já existe um item com este endereço.";
}

export async function GET() {
  const { session, error } = await requireStoreStaff();
  if (error || !session) return error;

  const items = await prisma.storeItem.findMany({
    include: itemInclude,
    orderBy: { updatedAt: "desc" },
  });
  return NextResponse.json({ items });
}

export async function POST(req: Request) {
  const origin = rejectCrossOrigin(req);
  if (origin) return origin;

  const { session, error } = await requireStoreStaff();
  if (error || !session) return error;

  const json = await req.json().catch(() => null);
  const parsed = parseStoreItem(json, "create");
  if ("error" in parsed) return NextResponse.json({ error: parsed.error }, { status: 400 });

  const data = parsed.data;
  if (data.categoryId) {
    const category = await prisma.storeCategory.findUnique({
      where: { id: data.categoryId },
      select: { id: true },
    });
    if (!category) return NextResponse.json({ error: "Categoria inválida." }, { status: 400 });
  }

  const slug = await uniqueItemSlug(data.slug || data.name);
  if (data.authorId) {
    const author = await prisma.storeAuthor.findUnique({ where: { id: data.authorId }, select: { id: true, name: true } });
    if (!author) return NextResponse.json({ error: "Associado inválido." }, { status: 400 });
    if (!data.authors) data.authors = author.name;
  }
  try {
    const item = await prisma.storeItem.create({
      data: {
        ...itemWriteData(data, slug),
        stock: data.stock ?? 0,
      },
      include: itemInclude,
    });
    const comboError = await replaceComboParts(item.id, data.isCombo ? data.comboParts : []);
    if (comboError) {
      await prisma.storeItem.delete({ where: { id: item.id } });
      return NextResponse.json({ error: comboError }, { status: 400 });
    }

    await recordAudit({
      action: "store.item.create",
      actorId: session.user.id,
      actorEmail: session.user.email,
      targetType: "storeItem",
      targetId: item.id,
      detail: `${item.name} · estoque ${item.stock}`,
      ip: clientIp(req),
    });

    return NextResponse.json({ item }, { status: 201 });
  } catch (err) {
    const message = uniqueMessage(err);
    if (message) return NextResponse.json({ error: message }, { status: 409 });
    throw err;
  }
}
