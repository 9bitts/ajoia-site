import { prisma } from "@/lib/db";
import { reportError } from "@/lib/report-error";
import { searchConsoleAccount, searchConsoleConfigured } from "@/lib/search-console";
import { parseQueries, type SearchQuery, type SearchStats } from "@/lib/search-metrics";
import { seoScore, type SeoScoreInput, type SeoTone } from "@/lib/seo-score";

export type SearchSyncState = {
  configured: boolean;
  account: string;
  property: string;
  startDate: string;
  endDate: string;
  syncedAt: Date | null;
  error: string;
};

export type ArticleSearch = {
  sync: SearchSyncState;
  stats: (SearchStats & { queries: SearchQuery[] }) | null;
};

export type RowSearch = {
  score: number;
  tone: SeoTone;
  /** null quando não há números; undefined quando a coluna não se aplica. */
  position?: number | null;
};

const emptySync = {
  property: "",
  startDate: "",
  endDate: "",
  syncedAt: null,
  error: "",
};

/** Os números do Google são complemento. Uma falha aqui não derruba a tela. */
async function safely<T>(load: () => Promise<T>, fallback: T): Promise<T> {
  try {
    return await load();
  } catch (error) {
    reportError(error, "search-desk");
    return fallback;
  }
}

export async function loadSearchSync(): Promise<SearchSyncState> {
  if (!searchConsoleConfigured()) return { configured: false, account: "", ...emptySync };
  const base = { configured: true, account: searchConsoleAccount() };
  try {
    const row = await prisma.searchConsoleSync.findUnique({ where: { id: "google" } });
    if (!row) return { ...base, ...emptySync };
    return {
      ...base,
      property: row.property,
      startDate: row.startDate,
      endDate: row.endDate,
      syncedAt: row.syncedAt,
      error: row.error,
    };
  } catch (error) {
    reportError(error, "search-desk");
    return {
      ...base,
      ...emptySync,
      error: "Não foi possível ler os números guardados. Rode a atualização do banco.",
    };
  }
}

/** Quem chama já conferiu que a pessoa pode ver esta matéria. */
export async function loadArticleSearch(articleId: string): Promise<ArticleSearch> {
  const sync = await loadSearchSync();
  if (!sync.syncedAt) return { sync, stats: null };
  const row = await safely(() => prisma.articleSearchStats.findUnique({ where: { articleId } }), null);
  if (!row) return { sync, stats: null };
  const { queriesJson, ...stats } = row;
  return { sync, stats: { ...stats, queries: parseQueries(queriesJson) } };
}

export async function loadSearchOverview() {
  const sync = await loadSearchSync();
  if (!sync.syncedAt) return { sync, rows: [] };
  const rows = await safely(
    () =>
      prisma.articleSearchStats.findMany({
        where: { article: { status: "PUBLISHED" } },
        select: {
          articleId: true,
          clicks: true,
          impressions: true,
          position: true,
          previousClicks: true,
          previousImpressions: true,
          previousPosition: true,
          article: { select: { title: true, author: { select: { name: true } } } },
        },
        orderBy: [{ clicks: "desc" }, { impressions: "desc" }],
      }),
    []
  );
  return { sync, rows };
}

/** Acrescenta preparo e posição às linhas de uma lista já filtrada por permissão. */
export async function withSearch<R extends { id: string }>(
  rows: R[],
  articles: (SeoScoreInput & { id: string; status: string })[]
): Promise<(R & { search?: RowSearch })[]> {
  const published = articles.filter((article) => article.status === "PUBLISHED").map((a) => a.id);
  const sync = published.length ? await loadSearchSync() : null;
  const positions = sync?.syncedAt
    ? new Map(
        (
          await safely(
            () =>
              prisma.articleSearchStats.findMany({
                where: { articleId: { in: published } },
                select: { articleId: true, position: true },
              }),
            []
          )
        ).map((row) => [row.articleId, row.position])
      )
    : null;

  const byId = new Map<string, RowSearch>(
    articles.map((article) => {
      const { score, tone } = seoScore(article);
      const showPosition = positions && article.status === "PUBLISHED";
      return [
        article.id,
        { score, tone, ...(showPosition ? { position: positions.get(article.id) ?? null } : {}) },
      ];
    })
  );
  return rows.map((row) => ({ ...row, search: byId.get(row.id) }));
}
