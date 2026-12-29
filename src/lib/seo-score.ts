import { collectedArticleBody } from "@/lib/intake-html";
import { isSectionSlug, sectionMeta } from "@/lib/sections";
import {
  fitSearchTitle,
  SEARCH_TITLE_SUFFIX,
  SEO_DESCRIPTION_MAX,
  SEO_DESCRIPTION_MIN,
  SEO_TITLE_MAX,
  SEO_TITLE_MIN,
} from "@/lib/seo-rules";

/** Corpo a partir do qual uma notícia ganha os pontos todos. */
export const SEO_WORDS_FULL = 400;
export const SEO_WORDS_FAIR = 250;
export const SEO_WORDS_SHORT = 120;

export type SeoScoreInput = {
  title: string;
  dek: string;
  body: string;
  section: string;
  imageUrl: string | null;
  imageAlt: string;
  seoTitle: string;
  seoDescription: string;
  noindex: boolean;
};

export type SeoCheck = {
  id: "index" | "title" | "description" | "body" | "cover" | "section";
  label: string;
  points: number;
  max: number;
  state: "ready" | "adjust" | "gap";
  detail: string;
};

export type SeoTone = "good" | "fair" | "weak" | "off";

export type SeoScore = {
  score: number;
  tone: SeoTone;
  checks: SeoCheck[];
};

function clean(value: string) {
  return value.replace(/\s+/g, " ").trim();
}

function check(
  id: SeoCheck["id"],
  label: string,
  points: number,
  max: number,
  detail: string
): SeoCheck {
  const state = points >= max ? "ready" : points > 0 ? "adjust" : "gap";
  return { id, label, points, max, state, detail };
}

export function countWords(body: string) {
  const text = clean(
    body
      .replace(/<script[\s\S]*?<\/script>/gi, " ")
      .replace(/<style[\s\S]*?<\/style>/gi, " ")
      .replace(/<[^>]+>/g, " ")
      .replace(/&nbsp;/gi, " ")
  );
  return text ? text.split(" ").filter((word) => /[\p{L}\d]/u.test(word)).length : 0;
}

function titleCheck(input: SeoScoreInput) {
  const max = 25;
  const label = "Título";
  const headline = clean(input.seoTitle) || clean(input.title);
  if (!headline) return check("title", label, 0, max, "Escreva o título da matéria.");

  const budget = SEO_TITLE_MAX - SEARCH_TITLE_SUFFIX.length;
  const full = headline.length + SEARCH_TITLE_SUFFIX.length;
  if (full > SEO_TITLE_MAX) {
    const shown = fitSearchTitle(headline);
    const lead = headline.split(/\s*(?::|[—–])\s*|\s+-\s+/)[0]?.trim() ?? "";
    const natural = lead.length >= 20 && lead.length <= budget;
    return check(
      "title",
      label,
      natural ? 20 : 15,
      max,
      `Título longo. No Google aparece “${shown}”. Use “Título no Google” com até ${budget} caracteres.`
    );
  }
  if (full < SEO_TITLE_MIN) {
    return check(
      "title",
      label,
      full >= 35 ? 18 : 10,
      max,
      `Título curto (${full} caracteres com a marca). Diga mais sobre o assunto; o ideal é de ${SEO_TITLE_MIN} a ${SEO_TITLE_MAX}.`
    );
  }
  return check("title", label, max, max, `Título no tamanho ideal (${full} caracteres com a marca).`);
}

function descriptionCheck(input: SeoScoreInput) {
  const max = 25;
  const label = "Descrição";
  const text = clean(input.seoDescription) || clean(input.dek);
  const range = `O ideal é de ${SEO_DESCRIPTION_MIN} a ${SEO_DESCRIPTION_MAX}.`;
  if (!text) return check("description", label, 0, max, "Preencha “Descrição no Google”.");
  if (text.toLocaleLowerCase("pt-BR") === clean(input.title).toLocaleLowerCase("pt-BR")) {
    return check(
      "description",
      label,
      8,
      max,
      "A descrição repete o título. Resuma o que o leitor encontra na matéria."
    );
  }
  if (text.length > SEO_DESCRIPTION_MAX) {
    return check(
      "description",
      label,
      18,
      max,
      `Descrição longa (${text.length} caracteres). O fim é cortado no Google. ${range}`
    );
  }
  if (text.length < SEO_DESCRIPTION_MIN) {
    return check(
      "description",
      label,
      text.length >= 80 ? 15 : 8,
      max,
      `Descrição curta (${text.length} caracteres). ${range}`
    );
  }
  return check("description", label, max, max, `Descrição no tamanho ideal (${text.length} caracteres).`);
}

function bodyCheck(input: SeoScoreInput) {
  const max = 20;
  const label = "Texto";
  const body = collectedArticleBody(input.body, input.dek);
  const words = countWords(body);
  const count = `${words.toLocaleString("pt-BR")} ${words === 1 ? "palavra" : "palavras"}`;
  if (words >= SEO_WORDS_FULL) return check("body", label, max, max, `Texto com ${count}.`);
  if (/<(?:iframe|video)\b/i.test(body)) {
    return check("body", label, 16, max, `Matéria com vídeo e ${count}. Um resumo escrito ajuda o Google a entender o vídeo.`);
  }
  if (!words) return check("body", label, 0, max, "Escreva o texto da matéria.");
  const points = words >= SEO_WORDS_FAIR ? 15 : words >= SEO_WORDS_SHORT ? 8 : 3;
  return check(
    "body",
    label,
    points,
    max,
    `Texto com ${count}. Se o assunto pedir contexto, desenvolva; a referência é ${SEO_WORDS_FULL} palavras.`
  );
}

function coverCheck(input: SeoScoreInput) {
  const max = 20;
  const label = "Capa";
  if (!input.imageUrl?.trim()) {
    return check("cover", label, 0, max, "Sem foto de capa. Uma imagem própria ajuda a matéria a aparecer no Google.");
  }
  const alt = clean(input.imageAlt);
  if (!alt) return check("cover", label, 10, max, "Preencha a descrição da imagem de capa.");
  if (alt.toLocaleLowerCase("pt-BR") === clean(input.title).toLocaleLowerCase("pt-BR")) {
    return check("cover", label, 15, max, "A descrição da imagem repete o título. Diga o que aparece na foto.");
  }
  return check("cover", label, max, max, "Foto de capa com descrição.");
}

function sectionCheck(input: SeoScoreInput) {
  if (!isSectionSlug(input.section)) {
    return check("section", "Categoria", 0, 10, "Escolha a categoria da matéria.");
  }
  return check("section", "Categoria", 10, 10, `Categoria ${sectionMeta[input.section].label}.`);
}

export function seoTone(score: number): SeoTone {
  if (score >= 80) return "good";
  if (score >= 60) return "fair";
  return "weak";
}

export const seoToneLabel: Record<SeoTone, string> = {
  good: "Bom",
  fair: "Razoável",
  weak: "Fraco",
  off: "Fora do Google",
};

/** Nota interna de preparo. Orienta a redação e nunca impede a publicação. */
export function seoScore(input: SeoScoreInput): SeoScore {
  const checks = [
    titleCheck(input),
    descriptionCheck(input),
    bodyCheck(input),
    coverCheck(input),
    sectionCheck(input),
  ];
  if (input.noindex) {
    return {
      score: 0,
      tone: "off",
      checks: [
        {
          id: "index",
          label: "Indexação",
          points: 0,
          max: 0,
          state: "gap",
          detail: "“Não indexar” está marcado. A matéria fica fora do Google.",
        },
        ...checks,
      ],
    };
  }
  const score = checks.reduce((sum, item) => sum + item.points, 0);
  return { score, tone: seoTone(score), checks };
}
