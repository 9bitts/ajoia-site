import Link from "next/link";
import { redirect } from "next/navigation";
import { auth } from "@/auth";
import { AssociateDeskLock, AssociateGateForm } from "@/components/admin/AssociateGateForm";
import { AssociateInviteDesk } from "@/components/admin/AssociateInviteDesk";
import {
  associateChecklist,
  associateGapCount,
  associateStatusLabel,
  inviteIsOpen,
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

function dayLabel(date: Date | null) {
  if (!date) return "Sem prazo";
  return new Intl.DateTimeFormat("pt-BR", {
    dateStyle: "short",
    timeZone: "America/Sao_Paulo",
  }).format(date);
}

function listHref(categoria: string, status: string) {
  const query = new URLSearchParams();
  if (categoria) query.set("categoria", categoria);
  if (status) query.set("status", status);
  const text = query.toString();
  return text ? `/admin/associados?${text}` : "/admin/associados";
}

export default async function AssociatesAdminPage({
  searchParams,
}: {
  searchParams: Promise<{ status?: string; categoria?: string }>;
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

  const [invites, applications, waiting] = await Promise.all([
    prisma.associateInvite.findMany({
      orderBy: { createdAt: "desc" },
      include: { _count: { select: { applications: true } } },
    }),
    prisma.associateApplication.findMany({
      where: {
        ...(status ? { status } : {}),
        ...(categoria ? { category: categoria as "FUNDADOR" | "ATIVO" | "AFILIADO" | "HONORARIO" | "BENEMERITO" } : {}),
      },
      include: { _count: { select: { documents: true } } },
    }),
    prisma.associateApplication.count({ where: { status: "PENDING" } }),
  ]);

  const rows = applications
    .map((item) => {
      const gaps = associateGapCount(
        associateChecklist({
          ...item,
          documentCount: item._count.documents,
        }),
      );
      return { ...item, gaps };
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
        <AssociateDeskLock />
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
        <h2 className="font-display text-2xl text-white">Convites</h2>
        <div className="mt-4">
          <AssociateInviteDesk
            invites={invites.map((invite) => ({
              id: invite.id,
              label: invite.label,
              url: absoluteUrl(`/convite/${invite.token}`),
              enabled: invite.enabled,
              open: inviteIsOpen(invite),
              expiresLabel: invite.expiresAt ? `Até ${dayLabel(invite.expiresAt)}` : "Sem prazo",
              count: invite._count.applications,
            }))}
          />
        </div>
      </section>

      <section className="mt-12">
        <h2 className="font-display text-2xl text-white">Fichas</h2>
        <div className="mt-4 flex flex-wrap gap-2">
          {rosterFilters.map((item) => {
            const current = categoria === item.value;
            return (
              <Link
                key={item.value || "todos"}
                href={listHref(item.value, status)}
                className={
                  current
                    ? "border border-gold/70 px-3 py-2 text-[11px] uppercase tracking-[0.14em] text-white"
                    : "border border-white/15 px-3 py-2 text-[11px] uppercase tracking-[0.14em] text-mist-muted hover:text-white"
                }
              >
                {item.label}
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
                href={listHref(categoria, item.value)}
                className={
                  current
                    ? "border border-white/40 px-3 py-2 text-[11px] uppercase tracking-[0.14em] text-white"
                    : "border border-white/10 px-3 py-2 text-[11px] uppercase tracking-[0.14em] text-mist-dim hover:text-white"
                }
              >
                {item.label}
              </Link>
            );
          })}
        </div>
        {rows.length === 0 ? (
          <p className="mt-6 text-sm text-mist-muted">Nenhuma ficha com esse filtro.</p>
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
