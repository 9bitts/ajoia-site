import Link from "next/link";
import { redirect } from "next/navigation";
import { auth } from "@/auth";
import { AssociateDeskLock, AssociateGateForm } from "@/components/admin/AssociateGateForm";
import {
  AssociateCardList,
  AssociateColumnList,
  AssociateQrList,
} from "@/components/admin/AssociateOpenLists";
import { AssociateInviteDesk } from "@/components/admin/AssociateInviteDesk";
import {
  associateChecklist,
  associateGapCount,
  associateStatusLabel,
  rosterFilters,
} from "@/lib/associate";
import { associateDeskOpen } from "@/lib/associate-gate";
import { prisma } from "@/lib/db";
import { absoluteUrl } from "@/lib/site-url";

export const dynamic = "force-dynamic";

const statusFilters = [
  { value: "", label: "Situação" },
  { value: "PENDING", label: "Aguardando" },
  { value: "RECEIVED", label: "Recebidos" },
  { value: "REFUSED", label: "Recusados" },
] as const;

function listHref(categoria: string, status: string, extra: Record<string, string> = {}) {
  const query = new URLSearchParams();
  if (categoria) query.set("categoria", categoria);
  if (status) query.set("status", status);
  for (const [key, value] of Object.entries(extra)) {
    if (value) query.set(key, value);
  }
  const text = query.toString();
  return text ? `/admin/associados?${text}` : "/admin/associados";
}

function chipClass(current: boolean) {
  return current
    ? "border border-gold bg-gold/20 px-3 py-2 text-[11px] uppercase tracking-[0.14em] text-[var(--text)]"
    : "border border-[var(--line-strong)] px-3 py-2 text-[11px] uppercase tracking-[0.14em] text-mist-muted hover:border-gold/60 hover:text-[var(--text)]";
}

export default async function AssociatesAdminPage({
  searchParams,
}: {
  searchParams: Promise<{ status?: string; categoria?: string; q?: string; lacuna?: string; coluna?: string; marca?: string }>;
}) {
  const session = await auth();
  if (!session?.user) return null;
  if (session.user.role !== "ADMIN") redirect("/admin");
  if (!(await associateDeskOpen(session.user.id))) {
    return (
      <div>
        <p className="text-[11px] uppercase tracking-[0.22em] text-mist-dim">Associação</p>
        <h1 className="mt-2 font-display text-4xl text-white">Associados</h1>
        <p className="mt-3 max-w-xl text-sm leading-relaxed text-mist-muted">
          As fichas, os documentos e os convites ficam atrás de uma senha extra. O login da
          redação não abre esta parte.
        </p>
        <AssociateGateForm />
        <p className="mt-10 max-w-2xl text-sm leading-relaxed text-mist-muted">
          Estas listas ficam abertas para qualquer admin, sem a senha das fichas.
        </p>
        <div className="mt-8 space-y-12">
          <section>
            <h2 className="font-display text-2xl text-white">Para Carteira</h2>
            <div className="mt-4">
              <AssociateCardList />
            </div>
          </section>
          <section>
            <h2 className="font-display text-2xl text-white">Para Coluna</h2>
            <div className="mt-4">
              <AssociateColumnList />
            </div>
          </section>
          <section>
            <h2 className="font-display text-2xl text-white">Para QR Code</h2>
            <div className="mt-4">
              <AssociateQrList />
            </div>
          </section>
        </div>
      </div>
    );
  }

  const query = await searchParams;
  const status = statusFilters.some((item) => item.value === query.status && item.value)
    ? (query.status as "PENDING" | "RECEIVED" | "REFUSED")
    : "";
  const categoria = rosterFilters.some((item) => item.value === query.categoria && item.value)
    ? query.categoria || ""
    : "";
  const q = (query.q || "").trim();
  const lacuna = query.lacuna === "1";
  const coluna = query.coluna === "sim" || query.coluna === "nao" ? query.coluna : "";
  const marca = ["falecido", "cancelado", "licenciado"].includes(query.marca || "") ? query.marca || "" : "";
  const extra = { q, lacuna: lacuna ? "1" : "", coluna, marca };

  const [applications, waiting, columnistsWithoutFile, grouped] = await Promise.all([
    prisma.associateApplication.findMany({
      where: {
        ...(status ? { status } : {}),
        ...(categoria ? { category: categoria as "FUNDADOR" | "ATIVO" | "AFILIADO" | "HONORARIO" | "BENEMERITO" } : {}),
      },
      include: {
        _count: { select: { documents: true } },
        user: { select: { id: true, active: true } },
      },
    }),
    prisma.associateApplication.count({ where: { status: "PENDING" } }),
    prisma.user.findMany({
      where: { role: "COLUMNIST", associateFile: null },
      orderBy: { name: "asc" },
      select: { id: true, name: true, slug: true, email: true },
    }),
    prisma.associateApplication.groupBy({
      by: ["category"],
      _count: { _all: true },
    }),
  ]);

  const categoryCounts = new Map<string, number>();
  let totalFichas = 0;
  for (const row of grouped) {
    totalFichas += row._count._all;
    if (row.category) categoryCounts.set(row.category, row._count._all);
  }
  const categoryLabel = rosterFilters.find((item) => item.value === categoria)?.label || "";
  const categoryTotal = categoria ? categoryCounts.get(categoria) || 0 : totalFichas;
  const narrowed = Boolean(status || lacuna || coluna || marca || q);
  const recorte = [
    categoryLabel,
    status ? statusFilters.find((item) => item.value === status)?.label || "" : "",
    lacuna ? "Incompletas" : "",
    coluna === "sim" ? "Colunistas" : "",
    coluna === "nao" ? "Sem coluna" : "",
    marca === "falecido" ? "Falecidos" : "",
    marca === "cancelado" ? "Cancelados" : "",
    marca === "licenciado" ? "Licenciados" : "",
    q ? `Busca “${q}”` : "",
  ].filter(Boolean);

  const rows = applications
    .map((item) => {
      const gaps = associateGapCount(
        associateChecklist({
          ...item,
          documentCount: item._count.documents,
          columnist: Boolean(item.user?.active),
        }),
      );
      return { ...item, gaps };
    })
    .filter((item) => {
      if (lacuna && item.gaps === 0) return false;
      if (coluna === "sim" && !item.user) return false;
      if (coluna === "nao" && item.user) return false;
      if (marca === "falecido" && !item.deceased) return false;
      if (marca === "cancelado" && !item.cancelled) return false;
      if (marca === "licenciado" && !item.licensed) return false;
      if (!q) return true;
      const haystack = `${item.registrationNumber} ${item.professionalName} ${item.fullName} ${item.email || ""} ${item.cpf || ""}`.toLowerCase();
      return haystack.includes(q.toLowerCase());
    })
    .sort((a, b) => {
      const an = Number(a.registrationNumber);
      const bn = Number(b.registrationNumber);
      if (an && bn && an !== bn) return an - bn;
      if (an && !bn) return -1;
      if (!an && bn) return 1;
      return a.professionalName.localeCompare(b.professionalName, "pt-BR");
    });

  return (
    <div>
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="text-[11px] uppercase tracking-[0.22em] text-mist-dim">Associação</p>
          <h1 className="mt-2 font-display text-4xl text-white">Associados</h1>
        </div>
        <div className="flex flex-wrap gap-2">
          <Link
            href="/admin/associados/nova"
            className="border border-gold/50 px-3 py-2 text-[11px] uppercase tracking-[0.14em] text-gold"
          >
            Nova ficha
          </Link>
          <AssociateDeskLock />
        </div>
      </div>
      <p className="mt-3 max-w-2xl text-sm leading-relaxed text-mist-muted">
        Ficha interna de filiação. O número na frente é o da associação. Quem preenche o convite
        entra em Aguardando até a diretoria receber. O cadastro não cria colunista nem entra na
        livraria.
        {waiting > 0 ? (
          <>
            {" "}
            <span className="text-amber-200">
              {waiting} {waiting === 1 ? "cadastro aguardando" : "cadastros aguardando"}.
            </span>
          </>
        ) : null}
      </p>

      <section className="mt-10">
        <h2 className="font-display text-2xl text-white">Link do cadastro</h2>
        <div className="mt-4">
          <AssociateInviteDesk url={absoluteUrl("/convite")} />
        </div>
      </section>

      <section className="mt-12">
        <h2 className="font-display text-2xl text-white">Fichas</h2>
        {columnistsWithoutFile.length > 0 ? (
          <div className="mt-4 border border-white/10 p-4">
            <p className="text-[11px] uppercase tracking-[0.16em] text-mist-dim">Colunistas sem ficha</p>
            <ul className="mt-3 space-y-2 text-sm">
              {columnistsWithoutFile.map((person) => (
                <li key={person.id}>
                  <Link href={`/admin/associados/nova?user=${person.id}`} className="text-gold hover:text-white">
                    {person.name}
                  </Link>
                  <span className="text-mist-muted"> · {person.email}</span>
                </li>
              ))}
            </ul>
          </div>
        ) : null}
        <form action="/admin/associados" className="mt-4 flex flex-wrap gap-2">
          <input type="hidden" name="categoria" value={categoria} />
          <input type="hidden" name="status" value={status} />
          {lacuna ? <input type="hidden" name="lacuna" value="1" /> : null}
          {coluna ? <input type="hidden" name="coluna" value={coluna} /> : null}
          {marca ? <input type="hidden" name="marca" value={marca} /> : null}
          <input
            name="q"
            defaultValue={q}
            placeholder="Nome, número, CPF ou e-mail"
            className="min-w-64 flex-1 border border-white/15 bg-black/40 px-3 py-2 text-sm text-white outline-none focus:border-gold/60"
          />
          <button type="submit" className="border border-white/20 px-3 py-2 text-[11px] uppercase tracking-[0.14em] text-white">
            Buscar
          </button>
        </form>
        <div className="mt-4 flex flex-wrap gap-2">
          {rosterFilters.map((item) => {
            const current = categoria === item.value;
            const count = item.value ? categoryCounts.get(item.value) || 0 : totalFichas;
            return (
              <Link
                key={item.value || "todos"}
                href={listHref(item.value, "", q ? { q } : {})}
                className={chipClass(current)}
              >
                {item.label} · {count}
              </Link>
            );
          })}
        </div>
        <div className="mt-3 flex flex-wrap gap-2">
          {statusFilters.map((item) => {
            const current = status === item.value;
            return (
              <Link
                key={item.value || "situacao"}
                href={listHref(categoria, item.value, extra)}
                className={chipClass(current)}
              >
                {item.label}
              </Link>
            );
          })}
        </div>
        <div className="mt-3 flex flex-wrap gap-2">
          {[
            ["lacuna", "1", "Incompletas"],
            ["coluna", "sim", "Colunistas"],
            ["coluna", "nao", "Sem coluna"],
            ["marca", "falecido", "Falecidos"],
            ["marca", "cancelado", "Cancelados"],
            ["marca", "licenciado", "Licenciados"],
          ].map(([key, value, label]) => {
            const current = extra[key as keyof typeof extra] === value;
            const next = { ...extra, [key]: current ? "" : value };
            return (
              <Link
                key={`${key}-${value}`}
                href={listHref(categoria, status, next)}
                className={chipClass(current)}
              >
                {label}
              </Link>
            );
          })}
        </div>
        {rows.length === 0 ? (
          <div className="mt-6 space-y-2">
            <p className="text-sm text-mist-muted">
              {categoria && categoryTotal > 0
                ? `${categoryLabel}: ${categoryTotal} fichas. Este recorte não mostra nenhuma${recorte.length > 1 ? ` (${recorte.filter((label) => label !== categoryLabel).join(" · ")})` : ""}.`
                : recorte.length
                  ? `Nenhuma ficha com ${recorte.join(" · ")}.`
                  : "Nenhuma ficha com esse filtro."}
            </p>
            {narrowed ? (
              <Link href={listHref(categoria, "", {})} className="inline-block text-sm text-gold">
                {categoria ? `Mostrar ${categoryLabel.toLowerCase()}` : "Limpar filtros"}
              </Link>
            ) : null}
          </div>
        ) : (
          <ul className="mt-6 space-y-3">
            {rows.map((item) => (
              <li key={item.id} className="border border-white/10 px-4 py-3">
                <Link href={`/admin/associados/${item.id}`} className="block">
                  <p className="font-display text-lg text-white">
                    {item.registrationNumber ? (
                      <span className="mr-2 text-gold">{item.registrationNumber}</span>
                    ) : null}
                    {item.professionalName}
                  </p>
                  {item.email ? <p className="text-sm text-mist-muted">{item.email}</p> : null}
                  <p className="mt-1 text-[11px] uppercase tracking-[0.14em] text-mist-dim">
                    {rosterFilters.find((filter) => filter.value === item.category)?.label || "Sem categoria"}
                    {" · "}
                    {associateStatusLabel(item.status)}
                    {item.deceased ? " · Falecido" : ""}
                    {item.cancelled ? " · Cancelado" : ""}
                    {item.licensed ? " · Licenciado" : ""}
                    {item.user ? " · Colunista" : ""}
                    {item.gaps > 0 ? ` · Faltam ${item.gaps}` : " · Ficha completa"}
                    {item._count.documents > 0
                      ? ` · ${item._count.documents} ${item._count.documents === 1 ? "documento" : "documentos"}`
                      : ""}
                  </p>
                </Link>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
