import { prisma } from "@/lib/db";
import {
  clipCaption,
  decodeEntities,
  INTAKE_SOURCE_NOTE,
  isFooterLine,
  plainText,
  sectionFromCategories,
} from "@/lib/intake-html";
import { recordMedia } from "@/lib/media";
import { saoPauloDay } from "@/lib/format";
import { uniqueSlug } from "@/lib/slug";
import { saveUploadedImage } from "@/lib/upload";

const MAX_POSTS = 8;
const MAX_GALLERY = 12;

type WpUser = { id: number; name: string; slug: string; description?: string };
type WpTerm = { taxonomy?: string; slug?: string; name?: string };
type WpPost = {
  id: number;
  date: string;
  link: string;
  title?: { rendered?: string };
  excerpt?: { rendered?: string };
  content?: { rendered?: string };
  _embedded?: {
    author?: WpUser[];
    "wp:term"?: WpTerm[][];
    "wp:featuredmedia"?: {
      source_url?: string;
      alt_text?: string;
      caption?: { rendered?: string };
    }[];
  };
};

export type IntakeRunResult = {
  imported: number;
  skipped: number;
  error: string;
};

function fold(value: string) {
  return value
    .normalize("NFD")
    .replace(/\p{M}/gu, "")
    .toLowerCase();
}

export function siteOrigin(input: string) {
  let url: URL;
  try {
    url = new URL(input.trim());
  } catch {
    return null;
  }
  if (url.protocol !== "http:" && url.protocol !== "https:") return null;
  return url.origin;
}

function startOfTodaySaoPaulo() {
  const day = saoPauloDay(new Date().toISOString());
  return new Date(`${day}T00:00:00-03:00`);
}

function saoPauloHour(date = new Date()) {
  const hour = new Intl.DateTimeFormat("en-US", {
    timeZone: "America/Sao_Paulo",
    hour: "2-digit",
    hourCycle: "h23",
  }).format(date);
  return Number(hour);
}

export function intakeIsDue(lastRunAt: Date | null, now = new Date()) {
  if (saoPauloHour(now) < 7) return false;
  if (!lastRunAt) return true;
  return saoPauloDay(lastRunAt.toISOString()) < saoPauloDay(now.toISOString());
}

function authorScore(user: WpUser, columnistName: string) {
  const wanted = fold(columnistName);
  const haystack = fold(`${user.name} ${user.slug} ${user.description || ""}`);
  const parts = wanted.split(/\s+/).filter((part) => part.length > 2);
  if (!parts.length) return 0;
  let score = 0;
  if (haystack.includes(wanted)) score += 10;
  for (const part of parts) {
    if (haystack.includes(part)) score += 2;
  }
  const first = parts[0];
  const last = parts[parts.length - 1];
  if (first && last && first !== last && haystack.includes(first) && haystack.includes(last)) {
    score += 4;
  }
  const longest = [...parts].sort((a, b) => b.length - a.length)[0];
  if (
    longest &&
    longest.length >= 6 &&
    (fold(user.slug).includes(longest) || fold(user.name).includes(longest))
  ) {
    score += 6;
  }
  return score;
}

async function readJson<T>(url: string): Promise<T> {
  const response = await fetch(url, {
    headers: { Accept: "application/json", "User-Agent": "AjoiaColeta/1.0" },
    signal: AbortSignal.timeout(20_000),
  });
  if (!response.ok) {
    throw new Error(`O site respondeu ${response.status} ao ler as matérias.`);
  }
  return (await response.json()) as T;
}

async function resolveRemoteUser(origin: string, columnistName: string, savedId: string) {
  if (savedId) return savedId;
  let users: WpUser[] = [];
  try {
    users = await readJson<WpUser[]>(`${origin}/wp-json/wp/v2/users?per_page=100`);
  } catch {
    users = [];
  }
  let best: { id: string; score: number } | null = null;
  for (const user of users) {
    const score = authorScore(user, columnistName);
    if (!best || score > best.score) best = { id: String(user.id), score };
  }
  if (best && best.score >= 8) return best.id;
  throw new Error(
    "Não encontrei esse colunista entre os autores do site. Confira o link e o nome."
  );
}

function categorySlugs(post: WpPost) {
  const terms = post._embedded?.["wp:term"]?.flat() || [];
  return terms
    .filter((term) => term.taxonomy === "category" && term.slug)
    .map((term) => term.slug as string);
}

function uploadPath(src: string) {
  try {
    const url = new URL(src, "https://example.com");
    return url.pathname;
  } catch {
    return src.split("?")[0] || src;
  }
}

async function storeRemoteImage(url: string) {
  const response = await fetch(url, {
    headers: { "User-Agent": "AjoiaColeta/1.0" },
    signal: AbortSignal.timeout(20_000),
  });
  if (!response.ok) return "";
  const bytes = Buffer.from(await response.arrayBuffer());
  if (!bytes.length || bytes.length > 8_000_000) return "";
  const file = new File([new Uint8Array(bytes)], "foto.jpg", { type: "image/jpeg" });
  const saved = await saveUploadedImage(file);
  await recordMedia({ url: saved, bytes: bytes.length });
  return saved;
}

function articleFromHtml(html: string) {
  const pattern =
    /<figure\b[\s\S]*?<\/figure>|<h2\b[^>]*>[\s\S]*?<\/h2>|<p\b[^>]*>[\s\S]*?<\/p>/gi;
  const paragraphs: string[] = [];
  const figures: { src: string; caption: string }[] = [];
  let dek = "";

  for (const match of html.matchAll(pattern)) {
    const block = match[0];
    if (/^<figure\b/i.test(block)) {
      const src = block.match(/\bsrc="([^"]+)"/i)?.[1] || "";
      if (!src || src.startsWith("data:")) continue;
      const caption = plainText(
        block.match(/<figcaption\b[^>]*>([\s\S]*?)<\/figcaption>/i)?.[1] || ""
      );
      figures.push({ src, caption });
      continue;
    }
    if (/^<p\b/i.test(block)) {
      for (const image of block.matchAll(/<img\b[^>]*\bsrc="([^"]+)"/gi)) {
        const src = image[1];
        if (src && !src.startsWith("data:")) figures.push({ src, caption: "" });
      }
    }
    const line = plainText(block);
    if (!line || isFooterLine(line)) continue;
    const styledLead = /^<p\b/i.test(block) && /<(em|span)\b/i.test(block) && !dek && !paragraphs.length;
    if (styledLead && line.length >= 40 && line.length <= 320) dek = line;
    paragraphs.push(line);
  }

  return { dek, paragraphs, figures };
}

async function importPost(input: {
  intakeId: string;
  authorId: string;
  post: WpPost;
}) {
  const remoteId = String(input.post.id);
  const existing = await prisma.articleIntakeItem.findUnique({
    where: { intakeId_remoteId: { intakeId: input.intakeId, remoteId } },
  });
  if (existing) return "skipped" as const;

  const title = decodeEntities(input.post.title?.rendered || "").replace(/<[^>]+>/g, "").trim();
  if (title.length < 3) return "skipped" as const;
  const html = input.post.content?.rendered || "";
  const parsed = articleFromHtml(html);
  const sourceUrl = input.post.link;
  const credit = `${INTAKE_SOURCE_NOTE} ${sourceUrl}`;
  const paragraphs = [...parsed.paragraphs, credit];
  const body = paragraphs.join("\n\n").trim();
  if (body.length < 10) return "skipped" as const;

  const media = input.post._embedded?.["wp:featuredmedia"]?.[0];
  const featured = media?.source_url || "";
  const seen = new Set<string>();
  let imageUrl: string | null = null;
  let imageAlt = title.slice(0, 300);
  if (featured) {
    seen.add(uploadPath(featured));
    imageUrl = (await storeRemoteImage(featured)) || null;
    const caption = plainText(media?.caption?.rendered || "");
    const alt = plainText(media?.alt_text || "");
    imageAlt = (caption || alt || title).slice(0, 300);
  }

  const gallery: { url: string; caption: string }[] = [];
  for (const figure of parsed.figures) {
    if (gallery.length >= MAX_GALLERY) break;
    const path = uploadPath(figure.src);
    if (seen.has(path)) continue;
    seen.add(path);
    const url = await storeRemoteImage(figure.src);
    if (!url) continue;
    gallery.push({ url, caption: clipCaption(figure.caption) });
  }

  const duplicate = await prisma.article.findFirst({
    where: {
      authorId: input.authorId,
      OR: [{ title: title.slice(0, 300) }, { body: { contains: sourceUrl } }],
    },
    select: { id: true },
  });
  if (duplicate) {
    await prisma.articleIntakeItem.create({
      data: {
        intakeId: input.intakeId,
        remoteId,
        remoteUrl: sourceUrl,
        articleId: duplicate.id,
      },
    }).catch((error: { code?: string }) => {
      if (error.code !== "P2002") throw error;
    });
    return "skipped" as const;
  }

  const section = sectionFromCategories(categorySlugs(input.post));
  const slug = await uniqueSlug(title, async (candidate) => {
    const found = await prisma.article.findUnique({ where: { slug: candidate }, select: { id: true } });
    return Boolean(found);
  });

  try {
    await prisma.$transaction(async (tx) => {
    await tx.articleIntakeItem.create({
      data: {
        intakeId: input.intakeId,
        remoteId,
        remoteUrl: sourceUrl,
      },
    });
    const article = await tx.article.create({
      data: {
        title: title.slice(0, 300),
        dek: parsed.dek.slice(0, 2000),
        showDek: false,
        body,
        section,
        status: "PENDING",
        principal: true,
        featured: false,
        imageUrl,
        imageAlt: imageAlt.slice(0, 300),
        seoDescription: parsed.dek.slice(0, 220),
        isOpinion: false,
        slug,
        authorId: input.authorId,
      },
    });
    if (gallery.length) {
      await tx.articleGalleryImage.createMany({
        data: gallery.map((item, position) => ({
          articleId: article.id,
          url: item.url,
          caption: item.caption,
          position,
        })),
      });
    }
    await tx.articleIntakeItem.update({
      where: { intakeId_remoteId: { intakeId: input.intakeId, remoteId } },
      data: { articleId: article.id },
    });
    });
  } catch (error) {
    const code = (error as { code?: string }).code;
    if (code === "P2002") return "skipped" as const;
    throw error;
  }

  return "imported" as const;
}

export async function runIntake(id: string): Promise<IntakeRunResult> {
  const intake = await prisma.articleIntake.findUnique({
    where: { id },
    include: { author: { select: { name: true, active: true, role: true } } },
  });
  if (!intake) return { imported: 0, skipped: 0, error: "Coleta não encontrada." };
  if (!intake.author.active || intake.author.role !== "COLUMNIST") {
    const error = "O colunista dessa coleta não está ativo.";
    await prisma.articleIntake.update({ where: { id }, data: { lastError: error } });
    return { imported: 0, skipped: 0, error };
  }

  try {
    const remoteUserId = await resolveRemoteUser(
      intake.origin,
      intake.author.name,
      intake.remoteUserId
    );
    if (remoteUserId !== intake.remoteUserId) {
      await prisma.articleIntake.update({ where: { id }, data: { remoteUserId } });
    }

    const after = intake.lastRunAt
      ? new Date(intake.lastRunAt.getTime() - 6 * 60 * 60 * 1000)
      : startOfTodaySaoPaulo();
    const posts = await readJson<WpPost[]>(
      `${intake.origin}/wp-json/wp/v2/posts?author=${encodeURIComponent(remoteUserId)}&after=${encodeURIComponent(after.toISOString())}&per_page=${MAX_POSTS}&orderby=date&order=asc&_embed=1`
    );
    if (!Array.isArray(posts)) {
      throw new Error("O site não entregou a lista de matérias.");
    }

    let imported = 0;
    let skipped = 0;
    for (const post of posts) {
      const outcome = await importPost({
        intakeId: intake.id,
        authorId: intake.authorId,
        post,
      });
      if (outcome === "imported") imported += 1;
      else skipped += 1;
    }

    await prisma.articleIntake.update({
      where: { id },
      data: { lastRunAt: new Date(), lastError: "", lastImported: imported },
    });
    return { imported, skipped, error: "" };
  } catch (error) {
    const message = error instanceof Error ? error.message : "A coleta falhou.";
    await prisma.articleIntake.update({
      where: { id },
      data: { lastError: message.slice(0, 500) },
    });
    return { imported: 0, skipped: 0, error: message };
  }
}

let running = false;

export async function runDueIntakes() {
  if (running) return;
  running = true;
  try {
    const due = await prisma.articleIntake.findMany({
      where: { enabled: true },
      select: { id: true, lastRunAt: true },
    });
    for (const intake of due) {
      if (!intakeIsDue(intake.lastRunAt)) continue;
      await runIntake(intake.id);
    }
  } finally {
    running = false;
  }
}
