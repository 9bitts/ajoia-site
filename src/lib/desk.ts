import { prisma } from "@/lib/db";

const HOUR = 60 * 60 * 1000;
const TWELVE_HOURS = 12 * HOUR;
const DAY = 24 * HOUR;
const FORTNIGHT = 14 * DAY;

const networkLabel: Record<string, string> = {
  FACEBOOK: "Facebook",
  INSTAGRAM: "Instagram",
  X: "X",
};

export function ageLabel(from: Date, now = new Date()) {
  const minutes = Math.max(0, Math.round((now.getTime() - from.getTime()) / 60000));
  if (minutes < 1) return "agora";
  if (minutes < 60) return minutes === 1 ? "há 1 min" : `há ${minutes} min`;
  const hours = Math.round(minutes / 60);
  if (hours < 48) return hours === 1 ? "há 1 hora" : `há ${hours} horas`;
  const days = Math.round(hours / 24);
  return days === 1 ? "há 1 dia" : `há ${days} dias`;
}

export function waitedTooLong(from: Date, now = new Date()) {
  return now.getTime() - from.getTime() >= DAY;
}

export function editionArticleIds(targetId: string | null, detail: string | null) {
  const ids = new Set<string>();
  if (targetId) ids.add(targetId);
  const marked = detail?.match(/\nids:([a-z0-9,]+)$/i)?.[1];
  if (marked) {
    for (const id of marked.split(",")) {
      if (id) ids.add(id);
    }
  }
  return [...ids];
}

export function networkLabels(networks: string[]) {
  const seen = new Set<string>();
  const labels: string[] = [];
  for (const network of networks) {
    const label = networkLabel[network] || network;
    if (seen.has(label)) continue;
    seen.add(label);
    labels.push(label);
  }
  return labels;
}

export async function loadNewsroom(now = new Date()) {
  const since = new Date(now.getTime() - TWELVE_HOURS);
  const quietBefore = new Date(now.getTime() - FORTNIGHT);
  const lateBefore = new Date(now.getTime() - DAY);

  const [
    pendingCount,
    lateCount,
    publishedCount,
    draftCount,
    pending,
    principal,
    featured,
    recent,
    columnists,
    publishedMax,
    sends,
  ] = await Promise.all([
      prisma.article.count({ where: { status: "PENDING" } }),
      prisma.article.count({
        where: { status: "PENDING", updatedAt: { lte: lateBefore } },
      }),
      prisma.article.count({ where: { status: "PUBLISHED" } }),
      prisma.article.count({ where: { status: "DRAFT" } }),
      prisma.article.findMany({
        where: { status: "PENDING" },
        orderBy: { updatedAt: "asc" },
        take: 12,
        include: { author: { select: { name: true, slug: true } } },
      }),
      prisma.article.findFirst({
        where: { status: "PUBLISHED", principal: true },
        orderBy: { updatedAt: "desc" },
        include: { author: { select: { name: true } } },
      }),
      prisma.article.findFirst({
        where: { status: "PUBLISHED", featured: true },
        orderBy: { updatedAt: "desc" },
        include: { author: { select: { name: true } } },
      }),
      prisma.article.findMany({
        where: { status: "PUBLISHED", publishedAt: { gte: since } },
        orderBy: { publishedAt: "desc" },
        include: {
          author: { select: { name: true, slug: true } },
          socialPosts: { where: { ok: true }, select: { network: true } },
        },
      }),
      prisma.user.findMany({
        where: { role: "COLUMNIST", active: true, approved: true },
        orderBy: { name: "asc" },
        select: { id: true, name: true, slug: true },
      }),
      prisma.article.groupBy({
        by: ["authorId"],
        where: { status: "PUBLISHED" },
        _max: { publishedAt: true },
      }),
      prisma.auditLog.findMany({
        where: { action: "newsletter.send", createdAt: { gte: since } },
        select: { targetId: true, detail: true },
      }),
    ]);

  const mailed = new Set<string>();
  for (const send of sends) {
    for (const id of editionArticleIds(send.targetId, send.detail)) mailed.add(id);
  }

  const recentRows = recent.map((article) => ({
    id: article.id,
    title: article.title,
    slug: article.slug,
    authorName: article.author.name,
    publishedAt: article.publishedAt,
    missingSocial: networkLabels(article.socialPosts.map((post) => post.network)).length === 0,
    missingEdition: !mailed.has(article.id),
  }));
  const circulating = recentRows.filter(
    (article) => article.missingSocial || article.missingEdition
  );
  const missingSocialCount = recentRows.filter((article) => article.missingSocial).length;
  const missingEditionCount = recentRows.filter((article) => article.missingEdition).length;

  const lastByAuthor = new Map(
    publishedMax.map((row) => [row.authorId, row._max.publishedAt])
  );
  const quiet = columnists
    .map((user) => ({
      id: user.id,
      name: user.name,
      slug: user.slug,
      lastPublishedAt: lastByAuthor.get(user.id) ?? null,
    }))
    .filter((user) => !user.lastPublishedAt || user.lastPublishedAt < quietBefore)
    .sort((a, b) => {
      if (!a.lastPublishedAt && !b.lastPublishedAt) {
        return a.name.localeCompare(b.name, "pt-BR");
      }
      if (!a.lastPublishedAt) return -1;
      if (!b.lastPublishedAt) return 1;
      return a.lastPublishedAt.getTime() - b.lastPublishedAt.getTime();
    });

  return {
    now,
    pendingCount,
    lateCount,
    publishedCount,
    draftCount,
    missingSocialCount,
    missingEditionCount,
    neverPublishedCount: quiet.filter((user) => !user.lastPublishedAt).length,
    pending,
    principal,
    featured,
    recentCount: recent.length,
    circulating,
    quiet,
  };
}

export type Newsroom = Awaited<ReturnType<typeof loadNewsroom>>;
