export const SEARCH_WINDOW_DAYS = 28;
export const SEARCH_TOP_QUERIES = 10;

/** Recortes da redação. O piso de impressões evita alarme com pouca amostra. */
export const LOW_CLICK_MIN_IMPRESSIONS = 100;
export const LOW_CLICK_MAX_CTR = 0.01;
export const DROP_MIN_IMPRESSIONS = 30;
export const DROP_MIN_POSITIONS = 3;

export type SearchNumbers = {
  clicks: number;
  impressions: number;
  position: number;
};

export type SearchQuery = SearchNumbers & { query: string };

export type SearchStats = SearchNumbers & {
  previousClicks: number;
  previousImpressions: number;
  previousPosition: number | null;
};

export function ctr(numbers: { clicks: number; impressions: number }) {
  return numbers.impressions > 0 ? numbers.clicks / numbers.impressions : 0;
}

export function formatCount(value: number) {
  return Math.round(value).toLocaleString("pt-BR");
}

export function formatPosition(value: number) {
  return value.toLocaleString("pt-BR", { minimumFractionDigits: 1, maximumFractionDigits: 1 });
}

export function formatCtr(value: number) {
  return value.toLocaleString("pt-BR", {
    style: "percent",
    minimumFractionDigits: 1,
    maximumFractionDigits: 1,
  });
}

/** Positivo quando a matéria subiu no Google (o número da posição diminuiu). */
export function positionGain(stats: SearchStats) {
  if (stats.previousPosition === null || stats.impressions === 0) return null;
  return stats.previousPosition - stats.position;
}

export function hasLowClicks(stats: SearchStats) {
  return stats.impressions >= LOW_CLICK_MIN_IMPRESSIONS && ctr(stats) < LOW_CLICK_MAX_CTR;
}

export function isDropping(stats: SearchStats) {
  const gain = positionGain(stats);
  return (
    gain !== null &&
    stats.impressions >= DROP_MIN_IMPRESSIONS &&
    stats.previousImpressions >= DROP_MIN_IMPRESSIONS &&
    gain <= -DROP_MIN_POSITIONS
  );
}

export function sumSearch(rows: SearchNumbers[]): SearchNumbers {
  let clicks = 0;
  let impressions = 0;
  let weighted = 0;
  for (const row of rows) {
    clicks += row.clicks;
    impressions += row.impressions;
    weighted += row.position * row.impressions;
  }
  return { clicks, impressions, position: impressions > 0 ? weighted / impressions : 0 };
}

export function parseQueries(json: string): SearchQuery[] {
  try {
    const value: unknown = JSON.parse(json);
    if (!Array.isArray(value)) return [];
    return value.filter(
      (item): item is SearchQuery =>
        Boolean(item) &&
        typeof item.query === "string" &&
        typeof item.clicks === "number" &&
        typeof item.impressions === "number" &&
        typeof item.position === "number"
    );
  } catch {
    return [];
  }
}
