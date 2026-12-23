import { prisma } from "@/lib/db";
import { absoluteUrl } from "@/lib/site-url";
import { xDeskCaption } from "@/lib/x-copy";

/** Mesmo início da sessão Instagram: 22/12/2026 em São Paulo. */
export const X_DESK_START = new Date("2026-12-22T03:00:00.000Z");

export function xImagePath(slug: string, version?: string) {
  const path = `/artigo/${slug}/x.jpg`;
  return version ? `${path}?v=${encodeURIComponent(version)}` : path;
}

export function xPublishedSince(publishedAt: Date | null, createdAt: Date) {
  const when = publishedAt ?? createdAt;
  return when.getTime() >= X_DESK_START.getTime();
}

export async function listXDeskArticles() {
  const rows = await prisma.article.findMany({
    where: {
      status: "PUBLISHED",
      OR: [
        { publishedAt: { gte: X_DESK_START } },
        { publishedAt: null, createdAt: { gte: X_DESK_START } },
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
        where: { network: "X" },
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
    const url = absoluteUrl(`/artigo/${row.slug}`);
    return {
      id: row.id,
      slug: row.slug,
      title: row.title,
      authorName: row.author.name,
      imageUrl: row.imageUrl,
      imageAlt: row.imageAlt,
      publishedAt: (row.publishedAt ?? row.createdAt).toISOString(),
      updatedAt: row.updatedAt.toISOString(),
      artUrl: xImagePath(row.slug, row.updatedAt.toISOString()),
      caption: xDeskCaption(url),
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
