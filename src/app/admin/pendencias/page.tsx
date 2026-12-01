import Link from "next/link";
import { redirect } from "next/navigation";
import { auth } from "@/auth";
import { ArticleTable, type ArticleRow } from "@/components/admin/ArticleTable";
import { prisma } from "@/lib/db";
import type { ArticleStatus } from "@prisma/client";

export const dynamic = "force-dynamic";

type Props = { searchParams: Promise<{ status?: string }> };

function asQueue(value: string | undefined): "DRAFT" | "PENDING" | undefined {
  if (value === "DRAFT" || value === "PENDING") return value;
  return undefined;
}

export default async function PendingPage({ searchParams }: Props) {
  const session = await auth();
  if (!session?.user) return null;
  if (session.user.role !== "ADMIN") redirect("/admin");

  const status = asQueue((await searchParams).status);
  const whereStatus: ArticleStatus | { in: ArticleStatus[] } = status
    ? status
    : { in: ["DRAFT", "PENDING"] };

  const articles = await prisma.article.findMany({
    where: { status: whereStatus },
    include: { author: { select: { name: true, slug: true } } },
    orderBy: { updatedAt: "desc" },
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

  const filters = [
    { id: "", label: "Não publicadas" },
    { id: "PENDING", label: "Na fila" },
    { id: "DRAFT", label: "Rascunhos" },
  ];

  return (
    <div>
      <Link href="/admin" className="desk-back">
        ← Painel
      </Link>
      <p className="kicker mt-4">Redação</p>
      <h1 className="desk-title">Pendências</h1>
      <p className="desk-lede">
        Rascunhos e matérias que ainda não foram publicadas, de todos os
        colunistas.
      </p>
      <div className="desk-filters mt-6">
        {filters.map((filter) => {
          const href = filter.id ? `/admin/pendencias?status=${filter.id}` : "/admin/pendencias";
          const active = (status || "") === filter.id;
          return (
            <a
              key={filter.id || "all"}
              href={href}
              className={active ? "desk-filter is-active" : "desk-filter"}
              aria-current={active ? "page" : undefined}
            >
              {filter.label}
            </a>
          );
        })}
      </div>
      <div className="mt-6">
        <ArticleTable
          rows={rows}
          showAuthor
          empty="Nenhuma matéria fora do ar."
        />
      </div>
    </div>
  );
}
