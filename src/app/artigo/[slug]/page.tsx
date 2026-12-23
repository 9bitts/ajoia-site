import Image from "next/image";
import Link from "next/link";
import { notFound, permanentRedirect } from "next/navigation";
import type { Metadata } from "next";
import { AdSlot, AdStack } from "@/components/AdSlot";
import { ArticleAnalytics } from "@/components/ArticleAnalytics";
import { ArticleListen } from "@/components/ArticleListen";
import { ArticleShare } from "@/components/ArticleShare";
import { JsonLd } from "@/components/JsonLd";
import { sidebarAds } from "@/data/ads";
import { sectionHref } from "@/data/site";
import { ArticleSupportNote } from "@/components/ArticleSupportNote";
import { AuthorNote } from "@/components/AuthorNote";
import { ArticleGallery } from "@/components/ArticleGallery";
import { ArticleHtml } from "@/components/ArticleHtml";
import { MoreArticles } from "@/components/MoreArticles";
import { Newsletter } from "@/components/Newsletter";
import {
  findPublicSlugAlias,
  getArticleBySlug,
  getArticleGallery,
  getAuthorProfile,
  getLatestArticles,
  getMoreArticles,
} from "@/lib/articles";
import { formatDateTimeLong, readingTimeLabel, saoPauloDay } from "@/lib/format";
import { visibleImageCaption } from "@/lib/image-facts";
import { findRedirectTarget } from "@/lib/redirects";
import { absoluteUrl } from "@/lib/site-url";
import { articleJsonLd, articleMetadata } from "@/lib/seo";
import { sectionMeta } from "@/lib/sections";

type Props = { params: Promise<{ slug: string }> };

export const dynamic = "force-dynamic";

async function resolveArticle(slug: string) {
  const article = await getArticleBySlug(slug);
  if (article) return article;
  const stored = await findRedirectTarget(`/artigo/${slug}`);
  if (stored) permanentRedirect(stored);
  const alias = await findPublicSlugAlias(slug);
  if (alias) permanentRedirect(`/artigo/${alias}`);
  return null;
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { slug } = await params;
  const article = await resolveArticle(slug);
  if (!article) return { title: "Artigo", robots: { index: false, follow: false } };
  return articleMetadata(article);
}

export default async function ArticlePage({ params }: Props) {
  const { slug } = await params;
  const article = await resolveArticle(slug);
  if (!article) notFound();

  const [related, gallery, more, author] = await Promise.all([
    getLatestArticles(4),
    getArticleGallery(article.id),
    getMoreArticles(0, article.slug),
    getAuthorProfile(article.authorSlug),
  ]);
  const relatedItems = related.filter((item) => item.slug !== article.slug);
  const section = sectionMeta[article.section];
  const image = article.image;
  const coverCaption = visibleImageCaption(article.imageAlt, article.title);
  const publishedDay = saoPauloDay(article.publishedAt);
  const updatedDay = saoPauloDay(article.updatedAt);
  const shareUrl = absoluteUrl(`/artigo/${article.slug}`);
  const readingTime = readingTimeLabel(article.html || article.body.join(" "));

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
            <div className="mt-6 flex flex-wrap items-center justify-between gap-4 border-y border-[var(--line)] py-4">
              <div className="min-w-0 text-sm text-mist-dim">
                <p>
                  Por{" "}
                  <Link
                    href={`/colunistas/${article.authorSlug}`}
                    className="font-semibold text-[var(--text)] hover:text-gold"
                  >
                    {article.authorName}
                  </Link>
                </p>
                <p className="mt-1">
                  <time dateTime={article.publishedAt}>
                    {formatDateTimeLong(article.publishedAt)}
                  </time>
                  <span aria-hidden="true"> · </span>
                  {readingTime}
                  {updatedDay !== publishedDay && (
                    <>
                      <span aria-hidden="true"> · </span>
                      <time dateTime={article.updatedAt}>
                        Atualizado em {formatDateTimeLong(article.updatedAt)}
                      </time>
                    </>
                  )}
                </p>
              </div>
              <ArticleShare title={article.title} url={shareUrl} />
            </div>
            <ArticleListen
              title={article.title}
              subtitle={article.subtitle}
              html={article.html || article.body.join("\n\n")}
            />
          </header>

          <figure className="mt-8">
            <div className="relative aspect-[3/2] overflow-hidden rounded-2xl bg-[var(--bg-soft)] sm:aspect-[16/8]">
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
            {coverCaption ? (
              <figcaption className="mt-2 font-sans text-[0.78rem] font-normal leading-[1.45] text-mist-dim">
                {coverCaption}
              </figcaption>
            ) : null}
          </figure>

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
            <ArticleSupportNote />
            {author && <AuthorNote author={author} />}
          </div>

          <ArticleShare title={article.title} url={shareUrl} variant="banner" />

          <p className="mt-8 border-t border-[var(--line)] pt-6 font-serif text-[1.0625rem] leading-relaxed text-mist-muted">
            Aviso: artigos e opiniões publicados são de inteira responsabilidade e
            autoria dos colunistas.
          </p>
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
