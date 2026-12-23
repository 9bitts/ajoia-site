import { readFileSync } from "fs";
import path from "path";
import { NextResponse } from "next/server";
import sharp from "sharp";
import { findPublicSlugAlias, getArticleBySlug } from "@/lib/articles";
import { getSectionImage } from "@/lib/images";
import { INSTAGRAM_CARD_HEIGHT, INSTAGRAM_CARD_WIDTH, renderInstagramCard } from "@/lib/instagram-card";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type Params = { params: Promise<{ slug: string }> };

function headersFor(download: boolean, slug: string) {
  const safe = slug.replace(/[^a-z0-9-]/gi, "").slice(0, 80) || "ajoia";
  return {
    "Content-Type": "image/jpeg",
    "Cache-Control": download
      ? "private, no-store"
      : "public, max-age=86400, s-maxage=86400, stale-while-revalidate=604800",
    "X-Content-Type-Options": "nosniff",
    "X-Robots-Tag": "noindex",
    ...(download
      ? { "Content-Disposition": `attachment; filename="instagram-${safe}.jpg"` }
      : {}),
  };
}

function fallbackCard() {
  const file = path.join(process.cwd(), "public", "images", "og.jpg");
  return sharp(readFileSync(file))
    .resize(INSTAGRAM_CARD_WIDTH, INSTAGRAM_CARD_HEIGHT, { fit: "cover", position: "attention" })
    .jpeg({ quality: 80 })
    .toBuffer();
}

export async function GET(request: Request, { params }: Params) {
  const { slug } = await params;
  const download = new URL(request.url).searchParams.get("baixar") === "1";
  const article = await getArticleBySlug(slug);
  if (!article) {
    const alias = await findPublicSlugAlias(slug);
    if (!alias) return new NextResponse("Não encontrado", { status: 404 });
    const next = new URL(`/artigo/${alias}/instagram.jpg`, request.url);
    next.search = new URL(request.url).search;
    return NextResponse.redirect(next, 308);
  }

  try {
    const jpeg = await renderInstagramCard({
      title: article.title,
      authorName: article.authorName,
      imageSrc: article.image,
      fallbackSrc: getSectionImage(article.section),
    });
    return new NextResponse(new Uint8Array(jpeg), { headers: headersFor(download, article.slug) });
  } catch (error) {
    console.error("instagram-card", error);
    try {
      const jpeg = await fallbackCard();
      return new NextResponse(new Uint8Array(jpeg), { headers: headersFor(download, article.slug) });
    } catch {
      return new NextResponse("Não encontrado", { status: 404 });
    }
  }
}
