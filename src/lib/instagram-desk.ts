import { prisma } from "@/lib/db";
import { INSTAGRAM_CAPTION, INSTAGRAM_HANDLE } from "@/lib/instagram-copy";

export { INSTAGRAM_CAPTION, INSTAGRAM_HANDLE };

/** Meia-noite de 22/12/2026 em São Paulo. A sessão começa nesse dia. */
export const INSTAGRAM_DESK_START = new Date("2026-12-22T03:00:00.000Z");

export function instagramImagePath(slug: string, version?: string) {
  const path = `/artigo/${slug}/instagram.jpg`;
  return version ? `${path}?v=${encodeURIComponent(version)}` : path;
}

export function instagramPublishedSince(publishedAt: Date | null, createdAt: Date) {
  const when = publishedAt ?? createdAt;
  return when.getTime() >= INSTAGRAM_DESK_START.getTime();
}

export async function listInstagramDeskArticles() {
  const rows = await prisma.article.findMany({
    where: {
      status: "PUBLISHED",
      OR: [
        { publishedAt: { gte: INSTAGRAM_DESK_START } },
        { publishedAt: null, createdAt: { gte: INSTAGRAM_DESK_START } },
      ],
    },
    orderBy: [{ publishedAt: "desc" }, { createdAt: "desc" }],
    select: {
      id: true,
      slug: true,
      title: true,
      imageUrl: true,
      imageAlt: true,
      publishedAt: true,
      createdAt: true,
      updatedAt: true,
      author: { select: { name: true } },
      socialPosts: {
        where: { network: "INSTAGRAM" },
        orderBy: { createdAt: "desc" },
        take: 1,
        select: {
          ok: true,
          externalUrl: true,
          error: true,
          createdAt: true,
        },
      },
    },
  });

  return rows.map((row) => {
    const last = row.socialPosts[0] || null;
    return {
      id: row.id,
      slug: row.slug,
      title: row.title,
      authorName: row.author.name,
      imageUrl: row.imageUrl,
      imageAlt: row.imageAlt,
      publishedAt: (row.publishedAt ?? row.createdAt).toISOString(),
      updatedAt: row.updatedAt.toISOString(),
      artUrl: instagramImagePath(row.slug, row.updatedAt.toISOString()),
      last: last
        ? {
            ok: last.ok,
            url: last.externalUrl,
            error: last.error,
            at: last.createdAt.toISOString(),
          }
        : null,
    };
  });
}
