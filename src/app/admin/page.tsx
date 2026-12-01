import Link from "next/link";
import { auth } from "@/auth";
import { ArticleTable, type ArticleRow } from "@/components/admin/ArticleTable";
import { AdminSearch, StatusFilters } from "@/components/admin/AdminSearch";
import { ColumnistProfileForm } from "@/components/admin/ColumnistProfileForm";
import { ColumnistAvatar } from "@/components/ColumnistAvatar";
import { redirect } from "next/navigation";
import { accountId } from "@/lib/account-id";
import { prisma } from "@/lib/db";
import { articleStatuses, type ArticleStatusValue } from "@/lib/editorial";

export const dynamic = "force-dynamic";

type Props = { searchParams: Promise<{ q?: string; status?: string }> };

function asStatus(value: string | undefined): ArticleStatusValue | undefined {
  if (!value) return undefined;
  return articleStatuses.includes(value as ArticleStatusValue)
    ? (value as ArticleStatusValue)
    : undefined;
}

export default async function AdminDashboardPage({ searchParams }: Props) {
  const session = await auth();
  if (!session?.user) return null;

  const query = await searchParams;
  const q = (query.q || "").trim().slice(0, 80);
  const status = asStatus(query.status);
  const isAdmin = session.user.role === "ADMIN";
  const id = accountId(session);
  if (!id) redirect("/admin/login");

  if (!isAdmin) {
    const [articles, me] = await Promise.all([
      prisma.article.findMany({
        where: {
          authorId: id,
          ...(status ? { status } : {}),
          ...(q ? { title: { contains: q, mode: "insensitive" } } : {}),
        },
        orderBy: [{ publishedAt: "desc" }, { updatedAt: "desc" }],
      }),
      prisma.user.findUnique({
        where: { id },
        select: { name: true, bio: true, avatarUrl: true, roleLabel: true },
      }),
    ]);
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
        <header className="desk-page">
          <div className="desk-identity">
            {me ? (
              <ColumnistAvatar name={me.name} avatarUrl={me.avatarUrl} size="lg" />
            ) : null}
            <div>
              <p className="kicker">{me?.roleLabel || "Redação"}</p>
              <h1 className="desk-title">{me?.name || session.user.name}</h1>
              <p className="desk-lede">A publicação fica com os editores.</p>
            </div>
          </div>
          <Link
            href="/admin/artigos/novo"
            className="btn-primary text-xs uppercase tracking-[0.14em]"
          >
            Nova matéria
          </Link>
        </header>
        {me && (
          <div className="mt-8">
            <ColumnistProfileForm
              userId={id}
              name={me.name}
              bio={me.bio}
              roleLabel={me.roleLabel}
              avatarUrl={me.avatarUrl}
            />
          </div>
        )}
        <div className="mt-8 space-y-4">
          <AdminSearch
            action="/admin"
            defaultValue={q}
            placeholder="Buscar nas suas matérias"
          />
          <StatusFilters base="/admin" current={status || ""} q={q} />
        </div>
        <div className="mt-6">
          <ArticleTable rows={rows} empty="Nenhuma matéria ainda." />
        </div>
      </div>
    );
  }

  const [columnists, grouped, pendingCount, pending, matches] = await Promise.all([
    prisma.user.findMany({
      where: { role: "COLUMNIST" },
      orderBy: { name: "asc" },
      select: {
        id: true,
        name: true,
        slug: true,
        bio: true,
        avatarUrl: true,
        roleLabel: true,
        approved: true,
      },
    }),
    prisma.article.groupBy({
      by: ["authorId", "status"],
      _count: { _all: true },
    }),
    prisma.article.count({ where: { status: "PENDING" } }),
    prisma.article.findMany({
      where: { status: "PENDING" },
      include: { author: { select: { name: true, slug: true } } },
      orderBy: { updatedAt: "desc" },
      take: 12,
    }),
    q
      ? prisma.article.findMany({
          where: {
            OR: [
              { title: { contains: q, mode: "insensitive" } },
              { author: { name: { contains: q, mode: "insensitive" } } },
            ],
          },
          include: { author: { select: { name: true, slug: true } } },
          orderBy: [{ publishedAt: "desc" }, { updatedAt: "desc" }],
          take: 40,
        })
      : Promise.resolve([]),
  ]);

  const counts = new Map<string, { total: number; pending: number }>();
  for (const row of grouped) {
    const current = counts.get(row.authorId) || { total: 0, pending: 0 };
    current.total += row._count._all;
    if (row.status === "PENDING") current.pending += row._count._all;
    counts.set(row.authorId, current);
  }

  const needle = q.toLocaleLowerCase("pt-BR");
  const visibleColumnists = columnists.filter((user) => {
    if (!needle) return true;
    return (
      user.name.toLocaleLowerCase("pt-BR").includes(needle) ||
      user.roleLabel.toLocaleLowerCase("pt-BR").includes(needle)
    );
  });

  const pendingRows: ArticleRow[] = pending.map((article) => ({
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

  const matchRows: ArticleRow[] = matches.map((article) => ({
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

  return (
    <div>
      <header className="desk-page">
        <div>
          <p className="kicker">Painel</p>
          <h1 className="desk-title">Colunistas</h1>
          <p className="desk-lede">
            Escolha uma pessoa para ver as matérias dela. A fila de avaliação
            fica no topo, quando existe.
          </p>
        </div>
        <Link
          href="/admin/artigos/novo"
          className="btn-primary text-xs uppercase tracking-[0.14em]"
        >
          Nova matéria
        </Link>
      </header>

      <div className="mt-8">
        <AdminSearch
          action="/admin"
          defaultValue={q}
          placeholder="Buscar colunista ou matéria"
        />
      </div>

      {pendingRows.length > 0 && !q && (
        <section className="desk-queue">
          <h2 className="kicker">{pendingCount} para avaliar</h2>
          <ArticleTable rows={pendingRows} showAuthor empty="Nada na fila." />
          {pendingCount > pendingRows.length && (
            <Link href="/admin/pendencias" className="desk-back">
              Ver todas as {pendingCount} da fila
            </Link>
          )}
        </section>
      )}

      <p className="mt-4">
        <Link href="/admin/pendencias" className="desk-back">
          Ver pendências e matérias não publicadas
        </Link>
      </p>

      {q && (
        <section className="mt-8">
          <h2 className="kicker">Matérias</h2>
          <div className="mt-3">
            <ArticleTable
              rows={matchRows}
              showAuthor
              showSocial
              empty="Nenhuma matéria com esse termo."
            />
          </div>
        </section>
      )}

      <section className="mt-10">
        <h2 className="kicker">
          {q ? "Pessoas" : `${columnists.length} colunistas`}
        </h2>
        {visibleColumnists.length === 0 ? (
          <p className="desk-note">Nenhum colunista com esse nome.</p>
        ) : (
          <ul className="desk-people">
            {visibleColumnists.map((user) => {
              const count = counts.get(user.id) || { total: 0, pending: 0 };
              const incomplete = !user.avatarUrl || !user.bio.trim();
              return (
                <li key={user.id}>
                  <Link href={`/admin/colunistas/${user.slug}`} className="desk-person">
                    <ColumnistAvatar name={user.name} avatarUrl={user.avatarUrl} size="md" />
                    <span className="desk-person-copy">
                      <span className="desk-person-name">{user.name}</span>
                      <span className="kicker desk-person-role">{user.roleLabel}</span>
                      {user.bio.trim() ? (
                        <span className="desk-person-bio">{user.bio}</span>
                      ) : null}
                      <span className="desk-person-meta">
                        <span>
                          {count.total} {count.total === 1 ? "matéria" : "matérias"}
                        </span>
                        {count.pending > 0 ? (
                          <span className="desk-badge" data-status="pending">
                            {count.pending} na fila
                          </span>
                        ) : null}
                        {!user.approved ? (
                          <span className="desk-badge" data-status="draft">
                            Conta não liberada
                          </span>
                        ) : null}
                        {incomplete ? (
                          <span className="desk-badge" data-status="draft">
                            Perfil incompleto
                          </span>
                        ) : null}
                      </span>
                    </span>
                  </Link>
                </li>
              );
            })}
          </ul>
        )}
      </section>
    </div>
  );
}
