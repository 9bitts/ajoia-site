import { notFound, redirect } from "next/navigation";
import { auth } from "@/auth";
import { accountId } from "@/lib/account-id";
import { ArticleForm } from "@/components/admin/ArticleForm";
import { ArticleSearchPanel } from "@/components/admin/ArticleSearchPanel";
import { SocialPublish } from "@/components/admin/SocialPublish";
import { loadArticleSearch } from "@/lib/search-desk";
import { formatCount, formatPosition } from "@/lib/search-metrics";
import { listAssignableColumnists } from "@/lib/article-author";
import { prisma } from "@/lib/db";
import { networkLabels } from "@/lib/desk";
import { sectionDefaultsToOpinion } from "@/lib/sections";
import { parseGalleryJson } from "@/lib/gallery";
import { collectedArticleBody, isCollectedArticle } from "@/lib/intake-html";

type Props = { params: Promise<{ id: string }> };

export const dynamic = "force-dynamic";

export default async function EditArticlePage({ params }: Props) {
  const session = await auth();
  const userId = accountId(session);
  if (!session?.user || !userId) redirect("/admin/login");

  const { id } = await params;
  const article = await prisma.article.findUnique({
    where: { id },
    include: {
      author: {
        select: { id: true, name: true, email: true, approved: true, roleLabel: true },
      },
      gallery: { orderBy: { position: "asc" } },
    },
  });
  if (!article) notFound();

  if (
    session.user.role !== "ADMIN" &&
    article.authorId !== userId
  ) {
    redirect("/admin");
  }

  const isAdmin = session.user.role === "ADMIN";
  const [me, revision, columnists, socialPosts, editionHit, search] = await Promise.all([
    prisma.user.findUnique({
      where: { id: userId },
      select: { approved: true },
    }),
    prisma.articleRevision.findUnique({ where: { articleId: article.id } }),
    isAdmin ? listAssignableColumnists() : Promise.resolve([]),
    isAdmin
      ? prisma.socialPublication.findMany({
          where: { articleId: article.id, ok: true },
          select: { network: true },
        })
      : Promise.resolve([]),
    isAdmin
      ? prisma.auditLog.findFirst({
          where: {
            action: "newsletter.send",
            OR: [{ targetId: article.id }, { detail: { contains: article.id } }],
          },
          select: { id: true },
        })
      : Promise.resolve(null),
    article.status === "PUBLISHED" ? loadArticleSearch(article.id) : Promise.resolve(null),
  ]);
  const authorOptions = columnists.some((columnist) => columnist.id === article.author.id)
    ? columnists
    : [
        {
          id: article.author.id,
          name: article.author.name,
          roleLabel: article.author.roleLabel,
          approved: article.author.approved,
        },
        ...columnists,
      ];
  const source = revision ?? article;

  return (
    <div>
      <p className="text-[11px] uppercase tracking-[0.22em] text-mist-dim">
        Artigos
      </p>
      <h1 className="mt-2 font-display text-4xl text-white">Editar artigo</h1>
      <div className="mt-8">
        <ArticleForm
          mode="edit"
          articleId={article.id}
          isAdmin={isAdmin}
          accountApproved={isAdmin || Boolean(me?.approved)}
          hasProposal={Boolean(revision)}
          author={article.author}
          columnists={authorOptions}
          initial={{
            title: source.title,
            dek: source.dek,
            showDek: isCollectedArticle(source.body) ? false : source.showDek,
            body: collectedArticleBody(source.body, source.dek),
            section: source.section,
            status: article.status,
            featured: article.featured,
            principal: article.principal,
            breaking: article.breaking,
            imageUrl: source.imageUrl,
            imageAlt: source.imageAlt,
            seoTitle: source.seoTitle,
            seoDescription:
              source.seoDescription.trim() ||
              source.dek.replace(/\s+/g, " ").trim().slice(0, 220),
            noindex: article.noindex,
            isOpinion:
              source.isOpinion ?? sectionDefaultsToOpinion(source.section),
            slug: source.slug,
            secondarySections: source.secondarySections,
            authorId: article.authorId,
            gallery: revision
              ? parseGalleryJson(revision.galleryJson)
              : article.gallery.map((item) => ({
                  url: item.url,
                  caption: item.caption,
                })),
          }}
          circulation={
            isAdmin && article.status === "PUBLISHED"
              ? {
                  networks: networkLabels(socialPosts.map((post) => post.network)),
                  inEdition: Boolean(editionHit),
                }
              : null
          }
          search={
            search
              ? {
                  summary: search.stats
                    ? `posição ${formatPosition(search.stats.position)} · ${formatCount(search.stats.clicks)} ${search.stats.clicks === 1 ? "clique" : "cliques"}`
                    : search.sync.configured
                      ? "sem números ainda"
                      : "não ligado",
                  panel: (
                    <ArticleSearchPanel
                      search={search}
                      isAdmin={isAdmin}
                      noindex={article.noindex}
                    />
                  ),
                }
              : null
          }
        />
      </div>
      {session.user.role === "ADMIN" && (
        <div className="mt-12">
          <SocialPublish
            articleId={article.id}
            published={article.status === "PUBLISHED"}
            imageUrl={source.imageUrl}
            imageAlt={source.imageAlt}
          />
        </div>
      )}
    </div>
  );
}
