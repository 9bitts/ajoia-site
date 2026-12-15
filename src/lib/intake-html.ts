import type { SectionSlug } from "@/lib/sections";

const NAMED: Record<string, string> = {
  amp: "&",
  lt: "<",
  gt: ">",
  quot: '"',
  apos: "'",
  nbsp: " ",
};

export function decodeEntities(value: string) {
  return value.replace(/&(#x?[0-9a-f]+|[a-z]+);/gi, (all, code: string) => {
    const key = code.toLowerCase();
    if (key.startsWith("#x")) {
      const n = Number.parseInt(key.slice(2), 16);
      return Number.isFinite(n) ? String.fromCodePoint(n) : all;
    }
    if (key.startsWith("#")) {
      const n = Number.parseInt(key.slice(1), 10);
      return Number.isFinite(n) ? String.fromCodePoint(n) : all;
    }
    return NAMED[key] ?? all;
  });
}

export function plainText(html: string) {
  return decodeEntities(html.replace(/<br\s*\/?>/gi, " ").replace(/<[^>]+>/g, " "))
    .replace(/\s+/g, " ")
    .replace(/[ \t]+([.,;:!?])/g, "$1")
    .replace(/[ \t]+([”»])/g, "$1")
    .replace(/([“«])[ \t]+/g, "$1")
    .trim();
}

const FOOTER =
  /jaribeirobh|wpp\s*\/\s*pix|fortalecendo o jornalismo|é jornalista e editor|presidente da ajoia brasil/i;

export function isFooterLine(text: string) {
  return FOOTER.test(text);
}

const SECTION_BY_CATEGORY: Record<string, SectionSlug> = {
  saude: "saude",
  economia: "economia",
  comercio: "economia",
  industria: "economia",
  "politica-nacional": "politica",
  politica: "politica",
  governanca: "politica",
  cultura: "cultura",
  turismo: "cultura",
  comportamento: "cultura",
  educacao: "cultura",
  "belo-horizonte": "cidade",
  cidades: "cidade",
  "meio-ambiente": "tema-livre",
  transito: "cidade",
  "mobilidade-urbana": "cidade",
};

export function sectionFromCategories(slugs: string[]): SectionSlug {
  for (const slug of slugs) {
    const mapped = SECTION_BY_CATEGORY[slug];
    if (mapped) return mapped;
  }
  return "tema-livre";
}

export const INTAKE_SOURCE_NOTE = "A matéria original se encontra no link:";

export function isCollectedArticle(body: string) {
  return body.includes(INTAKE_SOURCE_NOTE);
}

function escapeHtml(value: string) {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

/** A linha-fina da coleta volta ao texto. Na página ela não é subtítulo. */
export function collectedArticleBody(body: string, dek: string) {
  if (!isCollectedArticle(body)) return body;
  const lead = dek.replace(/\s+/g, " ").trim();
  if (lead.length < 40) return body;
  const plain = body.replace(/<[^>]+>/g, " ").replace(/\s+/g, " ");
  if (plain.includes(lead.slice(0, 48))) return body;
  if (/<(p|h2|ul|ol|figure|blockquote)\b/i.test(body)) {
    return `<p>${escapeHtml(lead)}</p>\n${body}`;
  }
  return `${lead}\n\n${body}`;
}

export function clipCaption(value: string) {
  const text = value.replace(/\s+/g, " ").trim();
  if (text.length <= 300) return text;
  const slice = text.slice(0, 297);
  const space = slice.lastIndexOf(" ");
  return `${(space > 180 ? slice.slice(0, space) : slice).trim()}…`;
}
