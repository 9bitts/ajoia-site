import Link from "next/link";
import { redirect } from "next/navigation";
import type { Prisma } from "@prisma/client";
import { auth } from "@/auth";
import { AdminSearch } from "@/components/admin/AdminSearch";
import { NewsletterComposer, type NewsletterArticle } from "@/components/admin/NewsletterComposer";
import { NewsletterDesk, type SubscriberRow } from "@/components/admin/NewsletterDesk";
import { prisma } from "@/lib/db";
import { resendConfigured } from "@/lib/newsletter-list";
import { isSectionSlug, sectionMeta } from "@/lib/sections";
import { absoluteUrl } from "@/lib/site-url";

export const dynamic = "force-dynamic";

const PAGE_SIZE = 40;
const filters = [
  { id: "", label: "Todas" },
  { id: "confirmed", label: "Na lista" },
  { id: "pending", label: "Aguardando" },
] as const;

type FilterId = (typeof filters)[number]["id"];

type Props = { searchParams: Promise<{ q?: string; status?: string; page?: string }> };

function asFilter(value: string | undefined): FilterId {
  return filters.some((item) => item.id === value) ? (value as FilterId) : "";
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
  return qs ? `/admin/newsletter?${qs}` : "/admin/newsletter";
}

function when(date: Date) {
  return date.toLocaleString("pt-BR", { dateStyle: "short", timeStyle: "short" });
}

export default async function NewsletterAdminPage({ searchParams }: Props) {
  const session = await auth();
  if (!session?.user) return null;
  if (session.user.role !== "ADMIN") redirect("/admin");

  const query = await searchParams;
  const q = (query.q || "").trim().toLowerCase().slice(0, 180);
  const status = asFilter(query.status);
  const requested = pageNumber(query.page);

  const where: Prisma.NewsletterSubscriberWhereInput = {
    ...(status === "confirmed" ? { confirmed: true } : {}),
    ...(status === "pending" ? { confirmed: false } : {}),
    ...(q ? { email: { contains: q, mode: "insensitive" } } : {}),
  };

  const [confirmedCount, pendingCount, total, subscribers, published] = await Promise.all([
    prisma.newsletterSubscriber.count({ where: { confirmed: true } }),
    prisma.newsletterSubscriber.count({ where: { confirmed: false } }),
    prisma.newsletterSubscriber.count({ where }),
    prisma.newsletterSubscriber.findMany({
      where,
      orderBy: { createdAt: "desc" },
      skip: (requested - 1) * PAGE_SIZE,
      take: PAGE_SIZE,
    }),
    prisma.article.findMany({
      where: { status: "PUBLISHED" },
      orderBy: [{ publishedAt: "desc" }, { createdAt: "desc" }],
      take: 80,
      select: {
        id: true,
        title: true,
        dek: true,
        slug: true,
        section: true,
        imageUrl: true,
        imageAlt: true,
        publishedAt: true,
        author: { select: { name: true } },
      },
    }),
  ]);

  const pages = Math.max(1, Math.ceil(total / PAGE_SIZE));
  if (requested > pages) redirect(listHref(q, status, pages));

  const rows: SubscriberRow[] = subscribers.map((item) => ({
    id: item.id,
    email: item.email,
    confirmed: item.confirmed,
    createdLabel: when(item.createdAt),
    confirmedLabel: item.confirmedAt ? when(item.confirmedAt) : null,
  }));

  const articles: NewsletterArticle[] = published.map((item) => {
    const imageUrl = item.imageUrl ? absoluteUrl(item.imageUrl) : "";
    return {
      id: item.id,
      title: item.title,
      dek: item.dek,
      kicker: isSectionSlug(item.section) ? sectionMeta[item.section].label : item.section,
      author: item.author.name,
      dateLabel: item.publishedAt
        ? item.publishedAt.toLocaleDateString("pt-BR", {
            day: "numeric",
            month: "long",
            year: "numeric",
          })
        : "",
      imageUrl: /^https?:\/\//i.test(imageUrl) ? imageUrl : "",
      imageAlt: item.imageAlt || item.title,
      articleUrl: absoluteUrl(`/artigo/${item.slug}`),
    };
  });

  const resendOn = resendConfigured();

  return (
    <div>
      <p className="text-[11px] uppercase tracking-[0.22em] text-mist-dim">Administração</p>
      <h1 className="mt-2 font-display text-4xl text-white">Newsletter</h1>
      <p className="mt-3 max-w-2xl text-sm leading-relaxed text-mist-muted">
        {confirmedCount === 1 ? "1 pessoa na lista." : `${confirmedCount} pessoas na lista.`}{" "}
        {pendingCount === 1
          ? "1 ainda não confirmou o e-mail."
          : `${pendingCount} ainda não confirmaram o e-mail.`}{" "}
        {resendOn
          ? "Quem confirma também pode ser copiado para a lista Newsletter Ajoia, no Resend."
          : "A cópia para o Resend ainda não sai: falta RESEND_API_KEY."}
      </p>

      <NewsletterComposer articles={articles} confirmedCount={confirmedCount} resendOn={resendOn} />

      <h2 className="mt-14 font-display text-2xl text-white">Inscrições</h2>
      <div className="mt-6 space-y-4">
        <AdminSearch
          action="/admin/newsletter"
          defaultValue={q}
          placeholder="Buscar por e-mail"
          preserve={status ? { status } : undefined}
        />
        <div className="desk-filters">
          {filters.map((item) => {
            const href = listHref(q, item.id, 1);
            const active = status === item.id;
            return (
              <a
                key={item.id || "all"}
                href={href}
                className={active ? "desk-filter is-active" : "desk-filter"}
                aria-current={active ? "page" : undefined}
              >
                {item.label}
              </a>
            );
          })}
        </div>
      </div>

      <div className="mt-6">
        {rows.length === 0 ? (
          <p className="text-sm text-mist-muted">
            {q || status ? "Nenhuma inscrição com esse filtro." : "Nenhuma inscrição ainda."}
          </p>
        ) : (
          <NewsletterDesk rows={rows} resendOn={resendOn} />
        )}
      </div>

      {pages > 1 && (
        <nav aria-label="Páginas" className="desk-pager mt-6">
          {requested > 1 && <Link href={listHref(q, status, requested - 1)}>Anterior</Link>}
          <span className="px-1 text-mist-dim">
            Página {requested} de {pages}
          </span>
          {requested < pages && <Link href={listHref(q, status, requested + 1)}>Próxima</Link>}
        </nav>
      )}
    </div>
  );
}
