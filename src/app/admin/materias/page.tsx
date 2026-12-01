import Link from "next/link";
import { redirect } from "next/navigation";
import type { Prisma } from "@prisma/client";
import { auth } from "@/auth";
import { ArticleTable, type ArticleRow } from "@/components/admin/ArticleTable";
import { AdminSearch, StatusFilters } from "@/components/admin/AdminSearch";
import { prisma } from "@/lib/db";
import { articleStatuses, type ArticleStatusValue } from "@/lib/editorial";

export const dynamic = "force-dynamic";

const PAGE_SIZE = 40;

type Props = {
  searchParams: Promise<{ q?: string; status?: string; page?: string }>;
};

function asStatus(value: string | undefined): ArticleStatusValue | undefined {
  if (!value) return undefined;
  return articleStatuses.includes(value as ArticleStatusValue)
    ? (value as ArticleStatusValue)
    : undefined;
}

function pageNumber(value: string | undefined) {
  const page = Number(value);
  if (!Number.isFinite(page) || page < 1) return 1;
  return Math.min(Math.floor(page), 500);
}

function listHref(q: string, status: string, page: number) {
  const params = new URLSearchParams();
  if (q) params.set("q", q);
  if (status) params.set("status", status);
  if (page > 1) params.set("page", String(page));
  const qs = params.toString();
  return qs ? `/admin/materias?${qs}` : "/admin/materias";
}

export default async function AllArticlesPage({ searchParams }: Props) {
  const session = await auth();
  if (!session?.user) return null;
  if (session.user.role !== "ADMIN") redirect("/admin");

  const query = await searchParams;
  const q = (query.q || "").trim().slice(0, 80);
  const status = asStatus(query.status);
  const requested = pageNumber(query.page);

  const where: Prisma.ArticleWhereInput = {
    ...(status ? { status } : {}),
    ...(q
      ? {
          OR: [
            { title: { contains: q, mode: "insensitive" } },
            { author: { name: { contains: q, mode: "insensitive" } } },
          ],
        }
      : {}),
  };

  const total = await prisma.article.count({ where });
  const pages = Math.max(1, Math.ceil(total / PAGE_SIZE));
  if (requested > pages) redirect(listHref(q, status || "", pages));

  const articles = await prisma.article.findMany({
    where,
    include: { author: { select: { name: true, slug: true } } },
    orderBy: [{ publishedAt: "desc" }, { updatedAt: "desc" }],
    skip: (requested - 1) * PAGE_SIZE,
    take: PAGE_SIZE,
  });

  const rows: ArticleRow[] = articles.map((article) => ({
    id: article.id,
    title: article.title,
    slug: article.slug,
    section: article.section,
    status: article.status,
    publishedAt: article.publishedAt,
    updatedAt: article.updatedAt,
    authorName: article.author.name,
    authorSlug: article.author.slug,
  }));

  const pageLinks = pager(requested, pages);

  return (
    <div>
      <p className="text-[11px] uppercase tracking-[0.22em] text-mist-dim">Redação</p>
      <div className="mt-2 flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-4xl text-white">Matérias</h1>
          <p className="mt-2 max-w-xl text-sm text-mist-muted">
            Todas as matérias, de todos os colunistas.
            {total === 1 ? " 1 no total." : ` ${total} no total.`}
          </p>
        </div>
        <Link
          href="/admin/artigos/novo"
          className="btn-primary text-xs uppercase tracking-[0.14em]"
        >
          Nova matéria
        </Link>
      </div>

      <div className="mt-8 space-y-4">
        <AdminSearch
          action="/admin/materias"
          defaultValue={q}
          placeholder="Buscar por título ou colunista"
          preserve={status ? { status } : undefined}
        />
        <StatusFilters base="/admin/materias" current={status || ""} q={q} />
      </div>

      <div className="mt-6">
        <ArticleTable
          rows={rows}
          showAuthor
          showSocial
          empty={q || status ? "Nenhuma matéria com esse filtro." : "Nenhuma matéria ainda."}
        />
      </div>

      {pages > 1 && (
        <nav aria-label="Páginas" className="mt-6 flex flex-wrap items-center gap-2">
          {requested > 1 && (
            <Link
              href={listHref(q, status || "", requested - 1)}
              className="inline-flex min-h-11 items-center border border-white/15 px-3 text-[11px] uppercase tracking-[0.14em] text-mist hover:text-white"
            >
              Anterior
            </Link>
          )}
          {pageLinks.map((item, index) =>
            item === "gap" ? (
              <span key={`gap-${index}`} className="px-1 text-mist-dim">
                …
              </span>
            ) : (
              <Link
                key={item}
                href={listHref(q, status || "", item)}
                aria-current={item === requested ? "page" : undefined}
                className={
                  item === requested
                    ? "inline-flex h-11 min-w-11 items-center justify-center border border-gold/70 px-2 text-sm text-gold"
                    : "inline-flex h-11 min-w-11 items-center justify-center border border-white/15 px-2 text-sm text-mist-muted hover:text-white"
                }
              >
                {item}
              </Link>
            ),
          )}
          {requested < pages && (
            <Link
              href={listHref(q, status || "", requested + 1)}
              className="inline-flex min-h-11 items-center border border-white/15 px-3 text-[11px] uppercase tracking-[0.14em] text-mist hover:text-white"
            >
              Próxima
            </Link>
          )}
        </nav>
      )}
    </div>
  );
}

function pager(page: number, pages: number): Array<number | "gap"> {
  const end = Math.min(pages, Math.max(page + 2, 5));
  const start = Math.max(1, end - 4);
  const items: Array<number | "gap"> = [];
  if (start > 1) items.push(1);
  if (start > 2) items.push("gap");
  for (let number = start; number <= end; number += 1) items.push(number);
  if (end < pages - 1) items.push("gap");
  if (end < pages) items.push(pages);
  return items;
}
