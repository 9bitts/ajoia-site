import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { auth } from "@/auth";
import { ColumnistAvatar } from "@/components/ColumnistAvatar";
import { ArticleTable, type ArticleRow } from "@/components/admin/ArticleTable";
import { AdminSearch, StatusFilters } from "@/components/admin/AdminSearch";
import { ColumnistProfileForm } from "@/components/admin/ColumnistProfileForm";
import { UserAccessRow } from "@/components/admin/UserAccessRow";
import { prisma } from "@/lib/db";
import { withSearch } from "@/lib/search-desk";
import { articleStatuses, type ArticleStatusValue } from "@/lib/editorial";
import { formatDate } from "@/lib/format";

export const dynamic = "force-dynamic";

type Props = {
  params: Promise<{ slug: string }>;
  searchParams: Promise<{ q?: string; status?: string }>;
};

function asStatus(value: string | undefined): ArticleStatusValue | undefined {
  if (!value) return undefined;
  return articleStatuses.includes(value as ArticleStatusValue)
    ? (value as ArticleStatusValue)
    : undefined;
}

export default async function ColumnistDeskPage({ params, searchParams }: Props) {
  const session = await auth();
  if (!session?.user) return null;
  if (session.user.role !== "ADMIN") redirect("/admin");

  const { slug } = await params;
  const query = await searchParams;
  const q = (query.q || "").trim().slice(0, 80);
  const status = asStatus(query.status);

  const user = await prisma.user.findUnique({ where: { slug } });
  if (!user || user.role !== "COLUMNIST") notFound();

  const articles = await prisma.article.findMany({
    where: {
      authorId: user.id,
      ...(status ? { status } : {}),
      ...(q ? { title: { contains: q, mode: "insensitive" } } : {}),
    },
    orderBy: [{ publishedAt: "desc" }, { updatedAt: "desc" }],
  });

  const rows: ArticleRow[] = articles.map((article) => ({
    id: article.id,
    title: article.title,
    slug: article.slug,
    section: article.section,
    status: article.status,
    publishedAt: article.publishedAt,
    updatedAt: article.updatedAt,
  }));

  return (
    <div>
      <Link href="/admin" className="desk-back">
        ← Colunistas
      </Link>
      <header className="desk-page mt-4">
        <div className="desk-identity">
          <ColumnistAvatar name={user.name} avatarUrl={user.avatarUrl} size="lg" />
          <div>
            <p className="kicker">{user.roleLabel}</p>
            <h1 className="desk-title">{user.name}</h1>
            <p className="desk-lede">
              <a href={`/colunistas/${user.slug}`} target="_blank" rel="noreferrer">
                Página pública
              </a>
            </p>
          </div>
        </div>
      </header>

      <div className="mt-6">
        <ColumnistProfileForm
          userId={user.id}
          name={user.name}
          bio={user.bio}
          roleLabel={user.roleLabel}
          avatarUrl={user.avatarUrl}
          canEditRole
        />
      </div>

      <ul className="mt-6">
        <UserAccessRow
          showArticles={false}
          user={{
            id: user.id,
            name: user.name,
            email: user.email,
            slug: user.slug,
            roleLabel: user.roleLabel,
            approved: user.approved,
            active: user.active,
            createdLabel: formatDate(user.createdAt.toISOString().slice(0, 10)),
          }}
        />
      </ul>

      <div className="mt-8 space-y-4">
        <AdminSearch
          action={`/admin/colunistas/${user.slug}`}
          defaultValue={q}
          placeholder={`Buscar nas matérias de ${user.name}`}
        />
        <StatusFilters
          base={`/admin/colunistas/${user.slug}`}
          current={status || ""}
          q={q}
        />
      </div>

      <div className="mt-6">
        <ArticleTable
          rows={await withSearch(rows, articles)}
          showSocial
          empty={
            q || status
              ? "Nenhuma matéria com esse filtro."
              : "Este colunista ainda não tem matérias."
          }
        />
      </div>
    </div>
  );
}
