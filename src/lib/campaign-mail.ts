import { siteConfig } from "@/data/site";
import { siteUrl } from "@/lib/site-url";

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const FONT = "Georgia,'Times New Roman',serif";
const SANS = "Arial,Helvetica,sans-serif";

export type CampaignRow = { name?: string; email: string };

export function escapeHtml(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

const TITLE_STYLE = `margin:26px 0 10px;font-family:${FONT};font-size:28px;line-height:1.2;font-weight:normal;color:#111113;`;
const SUBTITLE_STYLE = `margin:20px 0 8px;font-family:${FONT};font-size:18px;line-height:1.35;font-weight:normal;font-style:italic;color:#8a6a22;`;
const PARAGRAPH_STYLE = `margin:0 0 14px;font-family:${FONT};font-size:17px;line-height:1.65;color:#1c1c1c;`;

function plainCampaignText(html: string): string {
  return html
    .replace(/<h1[^>]*>([\s\S]*?)<\/h1>/gi, (_, inner) => `\n# ${inner}\n`)
    .replace(/<h2[^>]*>([\s\S]*?)<\/h2>/gi, (_, inner) => `\n## ${inner}\n`)
    .replace(/<br\s*\/?>/gi, "\n")
    .replace(/<\/p>/gi, "\n")
    .replace(/<[^>]+>/g, "");
}

export function sanitizeCampaignBody(html: string): string {
  return plainCampaignText(html)
    .split("\n")
    .map((line) => {
      const trimmed = line.trim();
      if (!trimmed) return `<div style="height:8px;line-height:8px;font-size:8px;">&nbsp;</div>`;
      if (trimmed === "{{link}}") return "{{link}}";
      if (trimmed.startsWith("## ")) {
        return `<h2 style="${SUBTITLE_STYLE}">${escapeHtml(trimmed.slice(3))}</h2>`;
      }
      if (trimmed.startsWith("# ")) {
        return `<h1 style="${TITLE_STYLE}">${escapeHtml(trimmed.slice(2))}</h1>`;
      }
      return `<p style="${PARAGRAPH_STYLE}">${escapeHtml(trimmed)}</p>`;
    })
    .join("");
}

export function applyCampaignLinePrefix(
  value: string,
  start: number,
  end: number,
  prefix: "# " | "## ",
): { value: string; cursor: number } {
  const from = Math.min(start, end);
  const to = Math.max(start, end);
  const lineStart = value.lastIndexOf("\n", Math.max(0, from - 1)) + 1;
  const nextBreak = value.indexOf("\n", to);
  const lineEnd = nextBreak === -1 ? value.length : nextBreak;
  const nextBlock = value
    .slice(lineStart, lineEnd)
    .split("\n")
    .map((line) => {
      const stripped = line.replace(/^#{1,2}\s+/, "");
      if (!stripped.trim()) return line;
      return prefix + stripped;
    })
    .join("\n");
  return {
    value: value.slice(0, lineStart) + nextBlock + value.slice(lineEnd),
    cursor: lineStart + nextBlock.length,
  };
}

export function campaignComposeWarnings(subject: string, body: string): {
  subjectLong: boolean;
  missingLink: boolean;
} {
  return {
    subjectLong: subject.trim().length > 60,
    missingLink: !/\{\{link\}\}/i.test(body),
  };
}

export function normalizeDestinationUrl(raw?: string | null): string | null {
  const value = raw?.trim() || "";
  if (!value) return null;
  let url: URL;
  try {
    url = new URL(value);
  } catch {
    throw new Error("INVALID_URL");
  }
  if (url.protocol !== "https:" && url.protocol !== "http:") throw new Error("INVALID_URL");
  return url.toString();
}

function newsletterFromAddress() {
  return process.env.NEWSLETTER_FROM?.trim() || "Ajoia Brasil <newsletter@news.ajoiabrasil.com.br>";
}

export function campaignFromLine(fromName?: string | null): string {
  const base = newsletterFromAddress();
  const match = base.match(/<([^>]+)>/);
  const email = match?.[1] || "newsletter@news.ajoiabrasil.com.br";
  const name = (fromName?.trim() || "Ajoia Brasil").replace(/[<>\r\n]/g, "").slice(0, 80);
  return `${name} <${email}>`;
}

export function campaignReplyTo(replyTo?: string | null): string {
  const value = replyTo?.trim();
  if (value && EMAIL_RE.test(value)) return value;
  return siteConfig.email;
}

function readerName(name: string | null | undefined, email: string): string {
  const given = name?.replace(/[\r\n]+/g, " ").trim();
  if (given) return given;
  const local = email.split("@")[0]?.replace(/[._+-]+/g, " ").trim();
  return local ? local.slice(0, 40) : "leitor";
}

function linkButton(url: string): string {
  const safe = escapeHtml(url);
  return `<p style="margin:26px 0 8px;"><a href="${safe}" style="display:inline-block;background:#111113;color:#e8c56b;font-family:${SANS};font-size:12px;font-weight:bold;letter-spacing:0.14em;text-transform:uppercase;text-decoration:none;padding:14px 18px;">Abrir o link</a></p><p style="margin:0;font-family:${SANS};font-size:12px;line-height:1.5;color:#6b6b6b;word-break:break-all;">${safe}</p>`;
}

export function renderCampaignEmail(opts: {
  subject: string;
  bodyHtml: string;
  preheader?: string | null;
  name?: string | null;
  email: string;
  destinationUrl?: string | null;
  fromName?: string | null;
  token?: string | null;
  test?: boolean;
  preview?: boolean;
}): { subject: string; html: string; text: string; from: string } {
  const displayName = readerName(opts.name, opts.email);
  const subject = opts.subject.replace(/[\r\n]+/g, " ").replace(/\{\{nome\}\}/gi, displayName);
  const destination = opts.destinationUrl?.trim() || siteUrl();
  const link =
    opts.test || opts.preview || !opts.token
      ? destination
      : `${siteUrl()}/campanha/ir/${encodeURIComponent(opts.token)}`;
  const preheader = (opts.preheader || "").replace(/\{\{nome\}\}/gi, displayName).trim();
  const hidden = preheader
    ? `<div style="display:none;font-size:1px;line-height:1px;max-height:0;max-width:0;opacity:0;overflow:hidden;">${escapeHtml(preheader)}${"&nbsp;".repeat(40)}</div>`
    : "";
  const safeBody = sanitizeCampaignBody(opts.bodyHtml)
    .replace(/\{\{nome\}\}/gi, escapeHtml(displayName))
    .replace(/\{\{link\}\}/gi, linkButton(link));
  const testNote =
    opts.test && !opts.preview
      ? `<tr><td style="background:#e8c56b;padding:10px 24px;"><p style="margin:0;font-family:${SANS};font-size:12px;letter-spacing:0.08em;text-transform:uppercase;color:#111113;">Teste da redação · não foi para a lista</p></td></tr>`
      : "";
  const unsubscribe =
    opts.test || opts.preview || !opts.token
      ? ""
      : `<p style="margin:8px 0 0;font-family:${SANS};font-size:12px;line-height:1.5;"><a href="${escapeHtml(`${siteUrl()}/campanha/sair?token=${encodeURIComponent(opts.token)}`)}" style="color:#111113;">Sair desta lista</a></p>`;
  const pixel =
    opts.test || opts.preview || !opts.token
      ? ""
      : `<img src="${escapeHtml(`${siteUrl()}/campanha/visto/${encodeURIComponent(opts.token)}`)}" width="1" height="1" alt="" style="display:block;width:1px;height:1px;border:0;">`;

  const html = `<!DOCTYPE html>
<html lang="pt-BR">
<head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${escapeHtml(subject)}</title></head>
<body style="margin:0;padding:0;background:#f3efe6;">
${hidden}
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#f3efe6;">
<tr><td align="center" style="padding:24px 12px;">
<table role="presentation" width="600" cellpadding="0" cellspacing="0" style="width:100%;max-width:600px;background:#ffffff;">
<tr><td style="background:#111113;padding:28px 24px 22px;">
<p style="margin:0;font-family:${SANS};font-size:11px;letter-spacing:0.18em;text-transform:uppercase;color:#e8c56b;">Ajoia Brasil</p>
<p style="margin:8px 0 0;font-family:${FONT};font-size:28px;line-height:1.1;color:#ffffff;">${escapeHtml(opts.fromName?.trim() || "Ajoia Brasil")}</p>
</td></tr>
${testNote}
<tr><td style="padding:28px 24px 8px;">${safeBody}</td></tr>
<tr><td style="padding:8px 24px 32px;">
<p style="margin:0;font-family:${SANS};font-size:12px;line-height:1.5;color:#6b6b6b;">Ajoia Brasil · ${escapeHtml(siteConfig.city)} · <a href="mailto:${escapeHtml(siteConfig.email)}" style="color:#6b6b6b;">${escapeHtml(siteConfig.email)}</a></p>
${unsubscribe}
${pixel}
</td></tr>
</table>
</td></tr>
</table>
</body>
</html>`;

  const text = [
    opts.test ? "Teste da redação. Este e-mail não foi para a lista." : "",
    preheader,
    plainCampaignText(opts.bodyHtml)
      .replace(/\{\{nome\}\}/gi, displayName)
      .replace(/\{\{link\}\}/gi, link)
      .trim(),
    "",
    `Ajoia Brasil · ${siteConfig.city}`,
    opts.test || opts.preview || !opts.token
      ? ""
      : `Sair desta lista: ${siteUrl()}/campanha/sair?token=${encodeURIComponent(opts.token)}`,
  ]
    .filter((line) => line !== "")
    .join("\n\n");

  return { subject, html, text, from: campaignFromLine(opts.fromName) };
}

export function campaignPreviewSrcDoc(html: string): string {
  return html;
}

export const CAMPAIGN_CSV_SAMPLE = "nome,email\nAna Souza,ana@example.com\nJoão Silva,joao@example.com\n";

type BrtParts = { year: number; month: number; day: number; hour: number; minute: number; second: number };

export function brtParts(now = new Date()): BrtParts {
  const fmt = new Intl.DateTimeFormat("en-US", {
    timeZone: "America/Sao_Paulo",
    hourCycle: "h23",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
  });
  const bag: Record<string, string> = {};
  for (const part of fmt.formatToParts(now)) bag[part.type] = part.value;
  return {
    year: Number(bag.year),
    month: Number(bag.month),
    day: Number(bag.day),
    hour: Number(bag.hour) % 24,
    minute: Number(bag.minute),
    second: Number(bag.second),
  };
}

export function brtStartOfToday(now = new Date()): Date {
  const p = brtParts(now);
  const month = String(p.month).padStart(2, "0");
  const day = String(p.day).padStart(2, "0");
  return new Date(`${p.year}-${month}-${day}T03:00:00.000Z`);
}

function secondsUntilHour(targetHour: number, tomorrow: boolean, now = new Date()): number {
  const p = brtParts(now);
  const addDays = tomorrow || p.hour > targetHour ? 1 : 0;
  const secondsToday = p.hour * 3600 + p.minute * 60 + p.second;
  const target = addDays * 86400 + targetHour * 3600;
  return Math.max(60, target - secondsToday);
}

export function secondsUntilSendWindow(start: number, end: number, now = new Date()): number {
  if (start >= end) return 0;
  const hour = brtParts(now).hour;
  if (hour >= start && hour < end) return 0;
  return secondsUntilHour(start, hour >= end, now);
}

export function secondsUntilTomorrowWindow(start: number, now = new Date()): number {
  return secondsUntilHour(start, true, now);
}

export function batchMinutes(batchSize: number): number {
  return Math.max(1, Math.round((Math.max(1, batchSize) * 0.6) / 60));
}

function normalizeHeader(value: string): string {
  return value
    .trim()
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-z0-9]/g, "");
}

function splitCsvLine(line: string): string[] {
  const cells: string[] = [];
  let current = "";
  let quoted = false;
  for (let i = 0; i < line.length; i += 1) {
    const ch = line[i];
    if (quoted) {
      if (ch === '"') {
        if (line[i + 1] === '"') {
          current += '"';
          i += 1;
        } else quoted = false;
      } else current += ch;
    } else if (ch === '"') quoted = true;
    else if (ch === "," || ch === ";") {
      cells.push(current.trim());
      current = "";
    } else current += ch;
  }
  cells.push(current.trim());
  return cells;
}

export function parseCampaignCsv(text: string): { rows: CampaignRow[]; invalid: number } {
  const lines = text.replace(/^\uFEFF/, "").split(/\r?\n/).filter((line) => line.trim());
  if (lines.length === 0) return { rows: [], invalid: 0 };

  const first = splitCsvLine(lines[0]);
  const headers = first.map(normalizeHeader);
  const emailIndex = headers.findIndex((header) => ["email", "mail", "emailaddress"].includes(header));
  const nameIndex = headers.findIndex((header) => ["nome", "name", "fullname", "nomecompleto"].includes(header));
  const hasHeader = emailIndex >= 0;
  const rows: CampaignRow[] = [];
  let invalid = 0;

  for (const line of lines.slice(hasHeader ? 1 : 0)) {
    const cells = splitCsvLine(line);
    const emailRaw = hasHeader ? cells[emailIndex] : cells.find((cell) => EMAIL_RE.test(cell.toLowerCase()));
    if (!emailRaw || !EMAIL_RE.test(emailRaw.toLowerCase().trim())) {
      invalid += 1;
      continue;
    }
    const email = emailRaw.toLowerCase().trim();
    let name: string | undefined;
    if (hasHeader && nameIndex >= 0) name = cells[nameIndex]?.trim() || undefined;
    else name = cells.find((cell) => cell.toLowerCase() !== email)?.trim();
    rows.push({ email, name });
  }

  return { rows, invalid };
}

export function analyzeCampaignCsv(text: string): {
  rows: CampaignRow[];
  invalid: number;
  duplicateInFile: number;
  total: number;
} {
  const parsed = parseCampaignCsv(text);
  const seen = new Set<string>();
  const rows: CampaignRow[] = [];
  let duplicateInFile = 0;
  for (const row of parsed.rows) {
    if (seen.has(row.email)) {
      duplicateInFile += 1;
      continue;
    }
    seen.add(row.email);
    rows.push(row);
  }
  return { rows, invalid: parsed.invalid, duplicateInFile, total: rows.length };
}

export function campaignIdFromTags(tags: unknown): string | null {
  if (!tags) return null;
  if (Array.isArray(tags)) {
    for (const tag of tags) {
      if (!tag || typeof tag !== "object") continue;
      const record = tag as { name?: unknown; value?: unknown };
      if (record.name === "campaign" && typeof record.value === "string") return record.value;
    }
    return null;
  }
  if (typeof tags === "object" && tags && "campaign" in tags) {
    const value = (tags as { campaign?: unknown }).campaign;
    if (typeof value === "string" && value.trim()) return value.trim();
  }
  return null;
}
