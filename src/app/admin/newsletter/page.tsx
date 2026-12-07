import Link from "next/link";
import { redirect } from "next/navigation";
import type { Prisma } from "@prisma/client";
import { auth } from "@/auth";
import { AdminSearch } from "@/components/admin/AdminSearch";
import { NewsletterComposer, type NewsletterArticle } from "@/components/admin/NewsletterComposer";
import { NewsletterDesk, type SubscriberRow } from "@/components/admin/NewsletterDesk";
import { NewsletterRoster } from "@/components/admin/NewsletterRoster";
import { prisma } from "@/lib/db";
import { newsletterSegmentRoster, resendConfigured } from "@/lib/newsletter-list";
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

function readSend(detail: string | null) {
  const body = detail?.replace(/\nids:[a-z0-9,]+$/i, "") ?? null;
  const match = body?.match(/^(\d+)\|(\d+)\|(.*)$/);
  if (!match) return { subject: detail || "Edição", included: null as number | null, skipped: null as number | null };
  return { subject: match[3], included: Number(match[1]), skipped: Number(match[2]) };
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

  const [confirmedCount, pendingCount, total, subscribers, sends, confirmedEmails, published] = await Promise.all([
    prisma.newsletterSubscriber.count({ where: { confirmed: true } }),
    prisma.newsletterSubscriber.count({ where: { confirmed: false } }),
    prisma.newsletterSubscriber.count({ where }),
    prisma.newsletterSubscriber.findMany({
      where,
      orderBy: { createdAt: "desc" },
      skip: (requested - 1) * PAGE_SIZE,
      take: PAGE_SIZE,
    }),
    prisma.auditLog.findMany({
      where: { action: "newsletter.send" },
      orderBy: { createdAt: "desc" },
      take: 12,
      select: { id: true, detail: true, createdAt: true },
    }),
    prisma.newsletterSubscriber.findMany({
      where: { confirmed: true },
      select: { email: true },
    }),
    prisma.article.findMany({
      where: { status: "PUBLISHED" },
      orderBy: [{ publishedAt: "desc" }, { createdAt: "desc" }],
      take: 80,
      select: {
        id: true,
        title: true,
        dek: true,
        seoDescription: true,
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
      dek: item.seoDescription.trim() || item.dek,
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
  let onResend: number | null = null;
  let departed = 0;
  if (resendOn && confirmedEmails.length > 0) {
    const roster = await newsletterSegmentRoster();
    if (roster.ok) {
      onResend = confirmedEmails.filter((person) => roster.emails.has(person.email.toLowerCase())).length;
      departed = confirmedEmails.filter((person) => roster.unsubscribed.has(person.email.toLowerCase())).length;
    }
  }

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
          : "A cópia para o Resend ainda não sai: falta RESEND_API_KEY."}{" "}
        Para uma carta com lote, teste de assunto e o rastro de cada envio, use as{" "}
        <Link href="/admin/campanhas" className="text-white underline">
          campanhas
        </Link>
        .
      </p>

      <NewsletterRoster
        confirmedCount={confirmedCount}
        onResend={onResend}
        departed={departed}
        resendOn={resendOn}
      />

      <NewsletterComposer articles={articles} confirmedCount={confirmedCount} resendOn={resendOn} />

      <section className="mt-14">
        <h2 className="font-display text-2xl text-white">Edições enviadas</h2>
        {sends.length === 0 ? (
          <p className="mt-3 text-sm text-mist-muted">Nenhuma edição enviada ainda.</p>
        ) : (
          <ul className="mt-4 space-y-3">
            {sends.map((item) => {
              const send = readSend(item.detail);
              return (
                <li key={item.id} className="border border-white/10 px-4 py-3 text-sm">
                  <p className="text-white">{send.subject}</p>
                  <p className="mt-1 text-[11px] uppercase tracking-[0.14em] text-mist-dim">
                    {when(item.createdAt)}
                    {send.included === 1
                      ? " · 1 recebeu"
                      : send.included !== null
                        ? ` · ${send.included} receberam`
                        : ""}
                    {send.skipped ? ` · ${send.skipped} já tinham saído` : ""}
                  </p>
                </li>
              );
            })}
          </ul>
        )}
      </section>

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
