import { livrariaPublic } from "@/data/site";
import { prisma } from "@/lib/db";
import { uniqueSlug } from "@/lib/slug";
import type { ComboPartInput, StoreItemInput } from "@/lib/store-input";

function catalogWhere() {
  return livrariaPublic ? { status: "PUBLISHED" as const } : {};
}

const categoryPick = { slug: true, name: true } as const;

export const itemInclude = {
  category: { select: categoryPick },
  author: { select: { id: true, slug: true, name: true, state: true, email: true, originZip: true } },
  comboParts: {
    include: {
      item: { select: { id: true, name: true, slug: true, stock: true, weightGrams: true, status: true, isCombo: true } },
    },
  },
} as const;

export function itemWriteData(data: StoreItemInput, slug: string) {
  return {
    kind: data.kind,
    slug,
    name: data.name,
    synopsis: data.synopsis,
    description: data.description,
    priceCents: data.priceCents,
    coverUrl: data.coverUrl,
    coverAlt: data.coverAlt || data.name,
    status: data.status,
    featured: data.featured,
    weightGrams: data.weightGrams,
    widthCm: data.widthCm,
    heightCm: data.heightCm,
    depthCm: data.depthCm,
    isbn13: data.isbn13,
    authors: data.authors,
    publisher: data.publisher,
    edition: data.edition,
    year: data.year,
    pages: data.pages,
    language: data.language,
    binding: data.binding,
    categoryId: data.categoryId,
    authorId: data.authorId,
    format: data.format,
    digitalPriceCents: data.digitalPriceCents,
    digitalFileUrl: data.digitalFileUrl,
    backCoverUrl: data.backCoverUrl,
    backCoverAlt: data.backCoverAlt,
    libraryRecord: data.libraryRecord,
    promoPriceCents: data.promoPriceCents,
    promoUntil: data.promoUntil,
    runtimeMinutes: data.runtimeMinutes,
    isCombo: data.isCombo,
  };
}

export async function uniqueItemSlug(base: string, ignoreId?: string) {
  return uniqueSlug(base, async (slug) => {
    const found = await prisma.storeItem.findUnique({ where: { slug }, select: { id: true } });
    return Boolean(found && found.id !== ignoreId);
  });
}

export async function uniqueCategorySlug(base: string, ignoreId?: string) {
  return uniqueSlug(base, async (slug) => {
    const found = await prisma.storeCategory.findUnique({
      where: { slug },
      select: { id: true },
    });
    return Boolean(found && found.id !== ignoreId);
  });
}

export async function getPublishedBySlug(slug: string) {
  return prisma.storeItem.findFirst({
    where: { slug, ...catalogWhere() },
    include: itemInclude,
  });
}

export async function listPublishedHome() {
  const visible = catalogWhere();
  const [featured, recent, categories] = await Promise.all([
    prisma.storeItem.findMany({
      where: { status: "PUBLISHED", featured: true },
      include: itemInclude,
      orderBy: { updatedAt: "desc" },
      take: 8,
    }),
    prisma.storeItem.findMany({
      where: visible,
      include: itemInclude,
      orderBy: livrariaPublic ? { createdAt: "desc" } : { name: "asc" },
      take: livrariaPublic ? 12 : 200,
    }),
    prisma.storeCategory.findMany({
      where: { items: { some: visible } },
      orderBy: [{ position: "asc" }, { name: "asc" }],
    }),
  ]);
  return { featured, recent, categories };
}

export async function getCategoryBySlug(slug: string) {
  return prisma.storeCategory.findUnique({
    where: { slug },
    include: {
      items: {
        where: catalogWhere(),
        include: itemInclude,
        orderBy: { name: "asc" },
      },
    },
  });
}

export async function searchPublished(q: string) {
  const term = q.trim().slice(0, 80);
  if (term.length < 2) return [];
  const isbn = term.replace(/\D/g, "");
  return prisma.storeItem.findMany({
    where: {
      ...catalogWhere(),
      OR: [
        { name: { contains: term, mode: "insensitive" } },
        { authors: { contains: term, mode: "insensitive" } },
        { publisher: { contains: term, mode: "insensitive" } },
        ...(isbn.length >= 3 ? [{ isbn13: { contains: isbn } }] : []),
      ],
    },
    include: itemInclude,
    orderBy: { name: "asc" },
    take: 60,
  });
}

export async function publishedBySlugs(slugs: string[]) {
  const unique = [...new Set(slugs.map((slug) => slug.trim()).filter(Boolean))].slice(0, 30);
  if (!unique.length) return [];
  return prisma.storeItem.findMany({
    where: { slug: { in: unique }, status: "PUBLISHED" },
    include: itemInclude,
  });
}

export async function listStoreSitemapPaths() {
  const [categories, items] = await Promise.all([
    prisma.storeCategory.findMany({
      where: { items: { some: { status: "PUBLISHED" } } },
      select: { slug: true },
    }),
    prisma.storeItem.findMany({
      where: { status: "PUBLISHED" },
      select: { slug: true },
    }),
  ]);
  return [
    "/livraria",
    ...categories.map((category) => `/livraria/c/${category.slug}`),
    ...items.map((item) => `/livraria/p/${item.slug}`),
  ];
}

export async function replaceComboParts(comboId: string, parts: ComboPartInput[]) {
  const ids = parts.map((part) => part.itemId);
  if (ids.includes(comboId)) return "O combo não pode incluir a própria obra.";
  if (ids.length) {
    const found = await prisma.storeItem.findMany({
      where: { id: { in: ids } },
      select: { id: true, isCombo: true },
    });
    if (found.length !== ids.length) return "Uma obra do combo não existe.";
    if (found.some((item) => item.isCombo)) return "Um combo não entra dentro de outro.";
  }
  await prisma.$transaction([
    prisma.storeComboPart.deleteMany({ where: { comboId } }),
    ...parts.map((part) =>
      prisma.storeComboPart.create({
        data: { comboId, itemId: part.itemId, quantity: part.quantity },
      }),
    ),
  ]);
  return null;
}
