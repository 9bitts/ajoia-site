import Image from "next/image";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import type { Metadata } from "next";
import { AdSlot, AdStack } from "@/components/AdSlot";
import { ArticleAnalytics } from "@/components/ArticleAnalytics";
import { JsonLd } from "@/components/JsonLd";
import { sidebarAds } from "@/data/ads";
import { sectionHref } from "@/data/site";
import { AuthorNote } from "@/components/AuthorNote";
import { ArticleGallery } from "@/components/ArticleGallery";
import { ArticleHtml } from "@/components/ArticleHtml";
import { MoreArticles } from "@/components/MoreArticles";
import { Newsletter } from "@/components/Newsletter";
import {
  getArticleBySlug,
  getArticleGallery,
  getAuthorProfile,
  getLatestArticles,
  getMoreArticles,
} from "@/lib/articles";
import { formatDateTimeLong, saoPauloDay } from "@/lib/format";
import { findRedirectTarget } from "@/lib/redirects";
import { articleJsonLd, articleMetadata } from "@/lib/seo";
import { sectionMeta } from "@/lib/sections";

type Props = { params: Promise<{ slug: string }> };

export const dynamic = "force-dynamic";

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { slug } = await params;
  const article = await getArticleBySlug(slug);
  if (!article) return { title: "Artigo" };
  return articleMetadata(article);
}

export default async function ArticlePage({ params }: Props) {
  const { slug } = await params;
  const article = await getArticleBySlug(slug);
  if (!article) {
    const target = await findRedirectTarget(`/artigo/${slug}`);
    if (target) redirect(target);
    notFound();
  }

  const [related, gallery, more, author] = await Promise.all([
    getLatestArticles(4),
    getArticleGallery(article.id),
    getMoreArticles(0, article.slug),
    getAuthorProfile(article.authorSlug),
  ]);
  const relatedItems = related.filter((item) => item.slug !== article.slug);
  const section = sectionMeta[article.section];
  const image = article.image;
  const publishedDay = saoPauloDay(article.publishedAt);
  const updatedDay = saoPauloDay(article.updatedAt);

  return (
    <article>
      <JsonLd data={articleJsonLd(article)} />
      <ArticleAnalytics
        section={section.label}
        author={article.authorName}
        title={article.title}
      />
      <div className="mx-auto grid max-w-content items-start gap-10 px-4 py-8 sm:px-5 sm:py-10 lg:grid-cols-12 lg:gap-12">
        <div className="min-w-0 lg:col-span-8">
          <header>
            <div className="flex flex-wrap items-center gap-3 text-xs text-mist-dim">
              <Link href={sectionHref(article.section)} className="kicker">
                {section.label}
              </Link>
              {article.isOpinion && article.section !== "opiniao" && (
                <span className="kicker">Opinião</span>
              )}
            </div>
            <h1 className="mt-3 font-display text-[1.85rem] leading-[1.08] text-[var(--text)] sm:text-4xl md:text-5xl">
              {article.title}
            </h1>
            {article.subtitle && (
              <p className="mt-5 font-serif text-lg leading-relaxed text-mist-muted md:text-xl">
                {article.subtitle}
              </p>
            )}
            <p className="mt-6 border-t border-[var(--line)] pt-4 text-sm text-mist-dim">
              Por{" "}
              <Link
                href={`/colunistas/${article.authorSlug}`}
                className="font-semibold text-[var(--text)] hover:text-gold"
              >
                {article.authorName}
              </Link>
              <span aria-hidden="true"> · </span>
              <time dateTime={article.publishedAt}>
                {formatDateTimeLong(article.publishedAt)}
              </time>
              {updatedDay !== publishedDay && (
                <>
                  <span aria-hidden="true"> · </span>
                  <time dateTime={article.updatedAt}>
                    Atualizado em {formatDateTimeLong(article.updatedAt)}
                  </time>
                </>
              )}
            </p>
          </header>

          <div className="relative mt-8 aspect-[3/2] overflow-hidden rounded-2xl bg-[var(--bg-soft)] sm:aspect-[16/8]">
            {image && (
              <Image
                src={image}
                alt={article.imageAlt || article.title}
                fill
                priority
                sizes="(max-width: 1024px) 100vw, 66vw"
                className="object-cover"
              />
            )}
          </div>

          {sidebarAds[0] && (
            <div className="mt-8 lg:hidden">
              <AdSlot ad={sidebarAds[0]} showLabel />
            </div>
          )}

          <div className="prose-ajoia mt-8">
            {article.html ? (
              <ArticleHtml html={article.html} />
            ) : (
              article.body.map((paragraph) => (
                <p key={paragraph.slice(0, 80)}>{paragraph}</p>
              ))
            )}
            <ArticleGallery items={gallery} />
            {author && <AuthorNote author={author} />}
            <div className="mt-10 border-t border-[var(--line)] pt-6 text-sm text-mist-dim">
              <p>
                Aviso: artigos e opiniões publicados são de inteira
                responsabilidade e autoria dos colunistas.
              </p>
            </div>
          </div>
        </div>

        <aside className="min-w-0 lg:col-span-4">
          <div className="hidden lg:block">
            <AdStack ads={sidebarAds} />
          </div>
          <div className="rounded-2xl bg-[var(--bg-soft)] p-5 sm:p-6 lg:mt-8">
            <p className="font-sans text-lg font-bold tracking-tight text-[var(--text)]">
              Continue lendo
            </p>
            <div className="mt-2 divide-y divide-[var(--line)]">
              {relatedItems.slice(0, 4).map((item) => (
                <Link
                  key={item.slug}
                  href={`/artigo/${item.slug}`}
                  className="group block py-3.5"
                >
                  <p className="kicker">{sectionMeta[item.section].label}</p>
                  <h3 className="mt-1 font-sans text-[15px] font-semibold leading-snug text-[var(--text)] group-hover:text-gold">
                    {item.title}
                  </h3>
                </Link>
              ))}
            </div>
          </div>
          {sidebarAds.length > 1 && (
            <div className="mt-8 lg:hidden">
              <AdStack ads={sidebarAds.slice(1)} />
            </div>
          )}
        </aside>
      </div>

      <Newsletter />

      <MoreArticles
        excludeSlug={article.slug}
        initial={more.articles}
        initialHasMore={more.hasMore}
      />
    </article>
  );
}
