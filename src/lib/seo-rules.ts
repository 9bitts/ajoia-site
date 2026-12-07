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

export function publishSeoError(input: {
  status: string;
  dek: string;
  seoDescription?: string;
  imageAlt: string;
  imageUrl?: string | null;
  section?: string;
  isOpinion?: boolean;
  allowMissingImage?: boolean;
}) {
  if (input.status !== "PUBLISHED") return null;
  if (!input.imageUrl?.trim() && !input.allowMissingImage) {
    return "A matéria precisa de foto de capa antes de ir ao ar.";
  }
  if (!input.imageAlt.trim()) {
    return "Descreva a imagem de capa antes de publicar. Esse texto é o alt da foto.";
  }
  if (!(input.seoDescription?.trim() || input.dek.trim())) {
    return "A descrição no Google precisa estar preenchida antes de publicar.";
  }
  if (input.section && !isSectionSlug(input.section)) {
    return "Escolha uma seção.";
  }
  if (input.section && sectionDefaultsToOpinion(input.section) && !input.isOpinion) {
    return "Editorial, Opinião e Tema Livre entram marcados como opinião.";
  }
  return null;
}
