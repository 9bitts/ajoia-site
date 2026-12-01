import { NextResponse } from "next/server";
import { getArticleBySlug } from "@/lib/articles";
import { getSectionImage } from "@/lib/images";
import { renderShareCard } from "@/lib/share-card";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type Params = { params: Promise<{ slug: string }> };

export async function GET(_request: Request, { params }: Params) {
  const { slug } = await params;
  const article = await getArticleBySlug(slug);
  if (!article) return new NextResponse("Não encontrado", { status: 404 });

  const jpeg = await renderShareCard({
    title: article.title,
    imageSrc: article.image,
    fallbackSrc: getSectionImage(article.section),
  });

  return new NextResponse(new Uint8Array(jpeg), {
    headers: {
      "Content-Type": "image/jpeg",
      "Cache-Control": "public, max-age=86400, s-maxage=86400, stale-while-revalidate=604800",
      "X-Content-Type-Options": "nosniff",
      "X-Robots-Tag": "noindex",
    },
  });
}
