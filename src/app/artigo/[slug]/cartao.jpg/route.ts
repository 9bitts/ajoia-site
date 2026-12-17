import { readFileSync } from "fs";
import path from "path";
import { NextResponse } from "next/server";
import sharp from "sharp";
import { findPublicSlugAlias, getArticleBySlug } from "@/lib/articles";
import { getSectionImage } from "@/lib/images";
import { renderShareCard } from "@/lib/share-card";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type Params = { params: Promise<{ slug: string }> };

const headers = {
  "Content-Type": "image/jpeg",
  "Cache-Control": "public, max-age=86400, s-maxage=86400, stale-while-revalidate=604800",
  "X-Content-Type-Options": "nosniff",
  "X-Robots-Tag": "noindex",
};

function fallbackCard() {
  const file = path.join(process.cwd(), "public", "images", "og.jpg");
  return sharp(readFileSync(file))
    .resize(1200, 1200, { fit: "cover" })
    .jpeg({ quality: 80 })
    .toBuffer();
}

export async function GET(request: Request, { params }: Params) {
  const { slug } = await params;
  const article = await getArticleBySlug(slug);
  if (!article) {
    const alias = await findPublicSlugAlias(slug);
    if (!alias) return new NextResponse("Não encontrado", { status: 404 });
    return NextResponse.redirect(new URL(`/artigo/${alias}/cartao.jpg`, request.url), 308);
  }

  try {
    const jpeg = await renderShareCard({
      title: article.title,
      imageSrc: article.image,
      fallbackSrc: getSectionImage(article.section),
    });
    return new NextResponse(new Uint8Array(jpeg), { headers });
  } catch (error) {
    console.error("cartao", error);
    try {
      const jpeg = await fallbackCard();
      return new NextResponse(new Uint8Array(jpeg), { headers });
    } catch {
      return new NextResponse("Não encontrado", { status: 404 });
    }
  }
}
