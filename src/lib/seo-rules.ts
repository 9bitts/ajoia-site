import { siteConfig } from "@/data/site";
import { isSectionSlug, sectionDefaultsToOpinion } from "@/lib/sections";

export const SEO_TITLE_MIN = 50;
export const SEO_TITLE_MAX = 70;
export const SEO_DESCRIPTION_MIN = 120;
export const SEO_DESCRIPTION_MAX = 160;

/** Entra no <title> pelo template do layout. O limite vale para o título inteiro. */
export const SEARCH_TITLE_SUFFIX = ` · ${siteConfig.name}`;

export function fitSearchText(value: string, max: number) {
  const clean = value.replace(/\s+/g, " ").trim();
  if (clean.length <= max) return clean;
  const slice = clean.slice(0, max);
  const cut = slice.lastIndexOf(" ");
  const word = cut > Math.floor(max * 0.6) ? slice.slice(0, cut) : slice;
  return word.replace(/[\s.,;:!?–—-]+$/u, "").trim();
}

/** Manchete que, com a marca, cabe no resultado. A página continua com o título inteiro. */
export function fitSearchTitle(headline: string) {
  const budget = SEO_TITLE_MAX - SEARCH_TITLE_SUFFIX.length;
  const clean = headline.replace(/\s+/g, " ").trim();
  if (clean.length <= budget) return clean;

  const lead = clean.split(/\s*(?::|[—–])\s*|\s+-\s+/)[0]?.trim() ?? "";
  if (lead.length >= 20 && lead.length <= budget) {
    return lead.replace(/[\s.,;:!?–—-]+$/u, "");
  }
  return fitSearchText(clean, budget);
}

export type PublishGap = {
  field:
    | "author"
    | "title"
    | "body"
    | "section"
    | "opinion"
    | "seoDescription"
    | "imageAlt";
  label: string;
};

/** O que impede a matéria de ir ao ar. Capa, foto do meio, YouTube e galeria ficam de fora. */
export function publishGaps(input: {
  status: string;
  title?: string;
  bodyText?: string;
  dek: string;
  seoDescription?: string;
  imageAlt: string;
  imageUrl?: string | null;
  section?: string;
  isOpinion?: boolean;
  authorId?: string;
  requireAuthor?: boolean;
}): PublishGap[] {
  if (input.status !== "PUBLISHED" && input.status !== "PENDING") return [];
  const gaps: PublishGap[] = [];
  if (input.requireAuthor && !input.authorId?.trim()) {
    gaps.push({ field: "author", label: "Colunista" });
  }
  if (input.title !== undefined && input.title.trim().length < 3) {
    gaps.push({ field: "title", label: "Título" });
  }
  if (input.bodyText !== undefined && input.bodyText.trim().length < 10) {
    gaps.push({ field: "body", label: "Texto da matéria" });
  }
  if (!input.section || !isSectionSlug(input.section)) {
    gaps.push({ field: "section", label: "Categoria" });
  }
  if (input.section && sectionDefaultsToOpinion(input.section) && !input.isOpinion) {
    gaps.push({ field: "opinion", label: "Marcar como opinião" });
  }
  if (!(input.seoDescription?.trim() || input.dek.trim())) {
    gaps.push({ field: "seoDescription", label: "Descrição no Google" });
  }
  if (input.imageUrl?.trim() && !input.imageAlt.trim()) {
    gaps.push({ field: "imageAlt", label: "Descrição da foto de capa" });
  }
  return gaps;
}

export function publishSeoError(input: {
  status: string;
  title?: string;
  bodyText?: string;
  dek: string;
  seoDescription?: string;
  imageAlt: string;
  imageUrl?: string | null;
  section?: string;
  isOpinion?: boolean;
  authorId?: string;
  requireAuthor?: boolean;
}) {
  const gaps = publishGaps(input);
  if (!gaps.length) return null;
  return `Antes de publicar, preencha: ${gaps.map((gap) => gap.label).join(", ")}.`;
}
