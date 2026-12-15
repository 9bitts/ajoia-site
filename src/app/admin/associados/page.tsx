import Link from "next/link";
import { redirect } from "next/navigation";
import { auth } from "@/auth";
import { AssociateInviteDesk } from "@/components/admin/AssociateInviteDesk";
import { associateStatusLabel, inviteIsOpen } from "@/lib/associate";
import { prisma } from "@/lib/db";
import { absoluteUrl } from "@/lib/site-url";

export const dynamic = "force-dynamic";

const filters = [
  { value: "", label: "Todos" },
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

export default async function AssociatesAdminPage({
  searchParams,
}: {
  searchParams: Promise<{ status?: string }>;
}) {
  const session = await auth();
  if (!session?.user) return null;
  if (session.user.role !== "ADMIN") redirect("/admin");

  const query = await searchParams;
  const status = filters.some((item) => item.value === query.status && item.value)
    ? (query.status as "PENDING" | "RECEIVED" | "REFUSED")
    : undefined;

  const [invites, applications, waiting] = await Promise.all([
    prisma.associateInvite.findMany({
      orderBy: { createdAt: "desc" },
      include: { _count: { select: { applications: true } } },
    }),
    prisma.associateApplication.findMany({
      where: status ? { status } : undefined,
      orderBy: [{ status: "asc" }, { createdAt: "desc" }],
      select: {
        id: true,
        professionalName: true,
        email: true,
        status: true,
        createdAt: true,
      },
    }),
    prisma.associateApplication.count({ where: { status: "PENDING" } }),
  ]);

  return (
    <div>
      <p className="text-[11px] uppercase tracking-[0.22em] text-mist-dim">Associação</p>
      <h1 className="mt-2 font-display text-4xl text-white">Associados</h1>
      <p className="mt-3 max-w-2xl text-sm leading-relaxed text-mist-muted">
        Ficha interna de filiação. Quem preenche o convite aparece aqui para ser aprovado. O
        cadastro não cria colunista nem entra na livraria.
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
          {filters.map((item) => {
            const current = (status || "") === item.value;
            const href = item.value ? `/admin/associados?status=${item.value}` : "/admin/associados";
            return (
              <Link
                key={item.value || "todos"}
                href={href}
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
        {applications.length === 0 ? (
          <p className="mt-6 text-sm text-mist-muted">Nenhuma ficha com esse filtro.</p>
        ) : (
          <ul className="mt-6 space-y-3">
            {applications.map((item) => (
              <li key={item.id} className="border border-white/10 px-4 py-3">
                <Link href={`/admin/associados/${item.id}`} className="block">
                  <p className="font-display text-lg text-white">{item.professionalName}</p>
                  <p className="text-sm text-mist-muted">{item.email}</p>
                  <p className="mt-1 text-[11px] uppercase tracking-[0.14em] text-mist-dim">
                    {associateStatusLabel(item.status)} · {dayLabel(item.createdAt)}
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
