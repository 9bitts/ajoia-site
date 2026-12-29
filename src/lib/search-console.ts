import { createSign } from "crypto";
import { siteConfig } from "@/data/site";
import { prisma } from "@/lib/db";
import { reportError } from "@/lib/report-error";
import {
  SEARCH_TOP_QUERIES,
  SEARCH_WINDOW_DAYS,
  sumSearch,
  type SearchNumbers,
  type SearchQuery,
} from "@/lib/search-metrics";

const TOKEN_URL = "https://oauth2.googleapis.com/token";
const API_URL = "https://www.googleapis.com/webmasters/v3/sites";
const SCOPE = "https://www.googleapis.com/auth/webmasters.readonly";
const SYNC_ID = "google";
const PAGE_ROWS = 25000;
const MAX_ROWS = 50000;
const DAY_MS = 24 * 60 * 60 * 1000;
const REFRESH_MS = 20 * 60 * 60 * 1000;
const RETRY_MS = 2 * 60 * 60 * 1000;

type Credentials = { email: string; privateKey: string };

type ApiRow = { keys?: string[]; clicks?: number; impressions?: number; position?: number };

export type SyncResult =
  | { ok: true; articles: number; startDate: string; endDate: string }
  | { ok: false; error: string };

class SearchConsoleError extends Error {}

function rawCredentials() {
  return process.env.GOOGLE_SEARCH_CONSOLE_CREDENTIALS?.trim() || "";
}

export function searchConsoleConfigured() {
  return Boolean(rawCredentials());
}

/** Aceita o JSON da conta de serviço, puro ou em base64. */
function readCredentials(): Credentials {
  const raw = rawCredentials();
  if (!raw) throw new SearchConsoleError("O Search Console ainda não foi configurado.");
  let parsed: { client_email?: unknown; private_key?: unknown };
  try {
    const json = raw.startsWith("{") ? raw : Buffer.from(raw, "base64").toString("utf8");
    parsed = JSON.parse(json);
  } catch {
    throw new SearchConsoleError(
      "GOOGLE_SEARCH_CONSOLE_CREDENTIALS não é um JSON válido. Cole o arquivo inteiro da conta de serviço."
    );
  }
  if (typeof parsed?.client_email !== "string" || typeof parsed.private_key !== "string") {
    throw new SearchConsoleError(
      "O JSON informado não é de uma conta de serviço do Google. Faltam client_email e private_key."
    );
  }
  return { email: parsed.client_email, privateKey: parsed.private_key.replace(/\\n/g, "\n") };
}

/** E-mail que precisa ser adicionado como usuário no Search Console. */
export function searchConsoleAccount() {
  try {
    return readCredentials().email;
  } catch {
    return "";
  }
}

function portalHost() {
  return new URL(siteConfig.url).hostname.replace(/^www\./, "");
}

function base64url(value: object) {
  return Buffer.from(JSON.stringify(value)).toString("base64url");
}

async function call(url: string, init: RequestInit) {
  try {
    return await fetch(url, { ...init, cache: "no-store", signal: AbortSignal.timeout(60_000) });
  } catch {
    throw new SearchConsoleError("O Google não respondeu. Tente de novo em alguns minutos.");
  }
}

async function accessToken(credentials: Credentials) {
  const now = Math.floor(Date.now() / 1000);
  const unsigned = `${base64url({ alg: "RS256", typ: "JWT" })}.${base64url({
    iss: credentials.email,
    scope: SCOPE,
    aud: TOKEN_URL,
    iat: now,
    exp: now + 3600,
  })}`;
  let signature: string;
  try {
    signature = createSign("RSA-SHA256").update(unsigned).sign(credentials.privateKey, "base64url");
  } catch {
    throw new SearchConsoleError("A chave privada da conta de serviço é inválida. Gere um novo JSON no Google Cloud.");
  }
  const res = await call(TOKEN_URL, {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      grant_type: "urn:ietf:params:oauth:grant-type:jwt-bearer",
      assertion: `${unsigned}.${signature}`,
    }),
  });
  const json = (await res.json().catch(() => null)) as { access_token?: string } | null;
  if (!res.ok || !json?.access_token) {
    throw new SearchConsoleError(
      "O Google recusou a credencial. Confira se a chave da conta de serviço continua ativa."
    );
  }
  return json.access_token;
}

async function api<T>(token: string, email: string, path: string, body?: object): Promise<T> {
  const res = await call(`${API_URL}${path}`, {
    method: body ? "POST" : "GET",
    headers: {
      Authorization: `Bearer ${token}`,
      ...(body ? { "Content-Type": "application/json" } : {}),
    },
    body: body ? JSON.stringify(body) : undefined,
  });
  const json = (await res.json().catch(() => null)) as (T & { error?: { message?: string } }) | null;
  if (res.ok && json) return json;

  const message = json?.error?.message || "";
  if (res.status === 403 && /has not been used|is disabled|SERVICE_DISABLED/i.test(message)) {
    throw new SearchConsoleError("Ative a “Google Search Console API” no projeto do Google Cloud.");
  }
  if (res.status === 429 || /quota/i.test(message)) {
    throw new SearchConsoleError("A cota do Search Console acabou por agora. A coleta tenta de novo mais tarde.");
  }
  if (res.status === 403 || res.status === 404) throw noAccess(email);
  throw new SearchConsoleError(`O Search Console respondeu com erro ${res.status}. Tente de novo mais tarde.`);
}

function noAccess(email: string) {
  return new SearchConsoleError(
    `A conta de serviço não tem acesso a ${portalHost()}. Adicione ${email} em Search Console → Configurações → Usuários e permissões.`
  );
}

async function findProperty(token: string, email: string) {
  const fixed = process.env.GOOGLE_SEARCH_CONSOLE_SITE?.trim();
  if (fixed) return fixed;
  const json = await api<{ siteEntry?: { siteUrl: string; permissionLevel?: string }[] }>(token, email, "");
  const available = new Set(
    (json.siteEntry ?? [])
      .filter((site) => site.permissionLevel !== "siteUnverifiedUser")
      .map((site) => site.siteUrl)
  );
  const host = portalHost();
  const found = [
    `sc-domain:${host}`,
    `https://${host}/`,
    `https://www.${host}/`,
    `http://${host}/`,
    `http://www.${host}/`,
  ].find((site) => available.has(site));
  if (!found) throw noAccess(email);
  return found;
}

async function queryRows(
  token: string,
  email: string,
  property: string,
  body: { startDate: string; endDate: string; dimensions: string[] }
) {
  const rows: ApiRow[] = [];
  for (let startRow = 0; startRow < MAX_ROWS; startRow += PAGE_ROWS) {
    const json = await api<{ rows?: ApiRow[] }>(
      token,
      email,
      `/${encodeURIComponent(property)}/searchAnalytics/query`,
      { ...body, type: "web", rowLimit: PAGE_ROWS, startRow }
    );
    const page = json.rows ?? [];
    rows.push(...page);
    if (page.length < PAGE_ROWS) break;
  }
  return rows;
}

function shiftDay(day: string, days: number) {
  return new Date(Date.parse(`${day}T00:00:00Z`) + days * DAY_MS).toISOString().slice(0, 10);
}

function pacificToday() {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: "America/Los_Angeles",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(new Date());
}

/** Caminho de matéria no portal, inclusive os endereços antigos do WordPress. */
function articlePath(page: string) {
  let url: URL;
  try {
    url = new URL(page);
  } catch {
    return null;
  }
  if (url.hostname.replace(/^www\./, "") !== portalHost()) return null;
  let path = url.pathname.replace(/\/+$/, "");
  try {
    path = decodeURIComponent(path);
  } catch {
    // Mantém o caminho como veio.
  }
  const dated = path.match(/^\/\d{4}\/\d{2}\/\d{2}\/([^/]+)$/);
  return dated ? `/artigo/${dated[1]}` : path;
}

async function articleResolver() {
  const [articles, redirects] = await Promise.all([
    prisma.article.findMany({ where: { status: "PUBLISHED" }, select: { id: true, slug: true } }),
    prisma.redirect.findMany({ where: { toPath: { startsWith: "/artigo/" } }, select: { fromPath: true, toPath: true } }),
  ]);
  const byPath = new Map(articles.map((article) => [`/artigo/${article.slug}`, article.id]));
  const moved = new Map(redirects.map((row) => [row.fromPath, row.toPath]));
  return (page: string) => {
    let path = articlePath(page);
    for (let hop = 0; path && hop < 5; hop += 1) {
      const id = byPath.get(path);
      if (id) return id;
      path = moved.get(path) ?? null;
    }
    return null;
  };
}

function numbers(row: ApiRow): SearchNumbers {
  return {
    clicks: Math.round(row.clicks ?? 0),
    impressions: Math.round(row.impressions ?? 0),
    position: row.position ?? 0,
  };
}

function groupBy<T>(rows: ApiRow[], key: (row: ApiRow) => T | null) {
  const groups = new Map<T, SearchNumbers[]>();
  for (const row of rows) {
    const id = key(row);
    if (id === null || !row.impressions) continue;
    const list = groups.get(id);
    if (list) list.push(numbers(row));
    else groups.set(id, [numbers(row)]);
  }
  return new Map([...groups].map(([id, list]) => [id, sumSearch(list)]));
}

function topQueries(rows: ApiRow[], resolve: (page: string) => string | null) {
  const perArticle = new Map<string, ApiRow[]>();
  for (const row of rows) {
    const id = resolve(row.keys?.[0] ?? "");
    if (!id || !row.keys?.[1]) continue;
    const list = perArticle.get(id);
    if (list) list.push(row);
    else perArticle.set(id, [row]);
  }
  const out = new Map<string, SearchQuery[]>();
  for (const [id, list] of perArticle) {
    const queries = [...groupBy(list, (row) => row.keys?.[1] ?? null)]
      .map(([query, value]) => ({ query, ...value }))
      .sort((a, b) => b.clicks - a.clicks || b.impressions - a.impressions)
      .slice(0, SEARCH_TOP_QUERIES);
    out.set(id, queries);
  }
  return out;
}

async function runSync(): Promise<SyncResult> {
  const attemptedAt = new Date();
  try {
    const credentials = readCredentials();
    const { email } = credentials;
    const token = await accessToken(credentials);
    const property = await findProperty(token, email);
    const fetchRows = (startDate: string, endDate: string, dimensions: string[]) =>
      queryRows(token, email, property, { startDate, endDate, dimensions });

    // O Google fecha os números com alguns dias de atraso. A janela termina no último dia fechado.
    const today = pacificToday();
    const days = await fetchRows(shiftDay(today, -10), today, ["date"]);
    const endDate = days.map((row) => row.keys?.[0] ?? "").sort().pop() || shiftDay(today, -3);
    const startDate = shiftDay(endDate, -(SEARCH_WINDOW_DAYS - 1));
    const previousEnd = shiftDay(startDate, -1);
    const previousStart = shiftDay(previousEnd, -(SEARCH_WINDOW_DAYS - 1));

    const [currentRows, previousRows, queryList, resolve] = await Promise.all([
      fetchRows(startDate, endDate, ["page"]),
      fetchRows(previousStart, previousEnd, ["page"]),
      fetchRows(startDate, endDate, ["page", "query"]),
      articleResolver(),
    ]);
    const pageKey = (row: ApiRow) => resolve(row.keys?.[0] ?? "");
    const current = groupBy(currentRows, pageKey);
    const previous = groupBy(previousRows, pageKey);
    const queries = topQueries(queryList, resolve);

    const data = [...current].map(([articleId, value]) => {
      const before = previous.get(articleId);
      return {
        articleId,
        ...value,
        previousClicks: before?.clicks ?? 0,
        previousImpressions: before?.impressions ?? 0,
        previousPosition: before?.position ?? null,
        queriesJson: JSON.stringify(queries.get(articleId) ?? []),
      };
    });

    const state = { property, startDate, endDate, syncedAt: new Date(), attemptedAt, error: "" };
    await prisma.$transaction([
      prisma.articleSearchStats.deleteMany({}),
      prisma.articleSearchStats.createMany({ data }),
      prisma.searchConsoleSync.upsert({
        where: { id: SYNC_ID },
        create: { id: SYNC_ID, ...state },
        update: state,
      }),
    ]);
    return { ok: true, articles: data.length, startDate, endDate };
  } catch (error) {
    const known = error instanceof SearchConsoleError;
    if (!known) reportError(error, "search-console");
    const message = known ? error.message : "Não foi possível gravar os números do Google.";
    await prisma.searchConsoleSync
      .upsert({
        where: { id: SYNC_ID },
        create: { id: SYNC_ID, attemptedAt, error: message },
        update: { attemptedAt, error: message },
      })
      .catch((failure) => reportError(failure, "search-console"));
    return { ok: false, error: message };
  }
}

const globalForSync = globalThis as typeof globalThis & {
  __ajoiaSearchSync?: Promise<SyncResult> | null;
};

/** Busca os números no Google e troca o retrato guardado. Uma coleta por vez. */
export function syncSearchConsole() {
  if (!searchConsoleConfigured()) {
    return Promise.resolve<SyncResult>({ ok: false, error: "O Search Console ainda não foi configurado." });
  }
  globalForSync.__ajoiaSearchSync ??= runSync().finally(() => {
    globalForSync.__ajoiaSearchSync = null;
  });
  return globalForSync.__ajoiaSearchSync;
}

export async function syncSearchConsoleIfDue() {
  if (!searchConsoleConfigured()) return;
  const state = await prisma.searchConsoleSync.findUnique({ where: { id: SYNC_ID } });
  const now = Date.now();
  if (state?.syncedAt && now - state.syncedAt.getTime() < REFRESH_MS) return;
  if (state?.error && state.attemptedAt && now - state.attemptedAt.getTime() < RETRY_MS) return;
  await syncSearchConsole();
}
