import Link from "next/link";
import { redirect } from "next/navigation";
import { auth } from "@/auth";
import { describeLastError, getCampaignStats } from "@/lib/campaigns";
import { prisma } from "@/lib/db";

export const dynamic = "force-dynamic";

const STATUS: Record<string, string> = {
  DRAFT: "Rascunho",
  SENDING: "Enviando",
  PAUSED: "Pausada",
  DONE: "Concluída",
};

function when(date: Date) {
  return date.toLocaleString("pt-BR", { dateStyle: "short", timeStyle: "short" });
}

export default async function CampaignsPage() {
  const session = await auth();
  if (!session?.user) return null;
  if (session.user.role !== "ADMIN") redirect("/admin");

  const campaigns = await prisma.emailCampaign.findMany({
    orderBy: { createdAt: "desc" },
    take: 80,
  });
  const rows = await Promise.all(
    campaigns.map(async (campaign) => ({ campaign, stats: await getCampaignStats(campaign.id) })),
  );

  return (
    <div>
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="text-[11px] uppercase tracking-[0.22em] text-mist-dim">Administração</p>
          <h1 className="mt-2 font-display text-4xl text-white">Campanhas</h1>
        </div>
        <Link href="/admin/campanhas/nova" className="btn-primary text-xs uppercase tracking-[0.14em]">
          Nova campanha
        </Link>
      </div>
      <p className="mt-3 max-w-2xl text-sm leading-relaxed text-mist-muted">
        Carta com destinatário, lote, janela de horário e o que cada pessoa fez com o e-mail. A edição
        da newsletter continua no próprio lugar: ela sai de uma vez para a lista confirmada.
        Devolução e spam entram quando o webhook do Resend aponta para /api/webhooks/resend.
      </p>

      {rows.length === 0 ? (
        <p className="mt-10 text-sm text-mist-muted">Nenhuma campanha ainda.</p>
      ) : (
        <div className="desk-table desk-table-stack mt-8">
          <table>
            <thead>
              <tr>
                <th>Campanha</th>
                <th>Situação</th>
                <th>Data</th>
                <th>Lista</th>
                <th>Enviados</th>
                <th>Abertos</th>
                <th>Cliques</th>
                <th>Falhas</th>
              </tr>
            </thead>
            <tbody>
              {rows.map(({ campaign, stats }) => (
                <tr key={campaign.id}>
                  <td data-label="Campanha">
                    <Link href={`/admin/campanhas/${campaign.id}`}>{campaign.name}</Link>
                    {campaign.lastError ? (
                      <p className="mt-1 text-xs text-amber-200">{describeLastError(campaign.lastError)}</p>
                    ) : null}
                  </td>
                  <td data-label="Situação">{STATUS[campaign.status] || campaign.status}</td>
                  <td data-label="Data">{when(campaign.createdAt)}</td>
                  <td data-label="Lista">{stats.total}</td>
                  <td data-label="Enviados">{stats.sent}</td>
                  <td data-label="Abertos">
                    {stats.opened}
                    {stats.sent > 0 ? ` · ${stats.openRate}%` : ""}
                  </td>
                  <td data-label="Cliques">
                    {stats.clicked}
                    {stats.sent > 0 ? ` · ${stats.clickRate}%` : ""}
                  </td>
                  <td data-label="Falhas">{stats.sendFailed}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
