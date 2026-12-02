import { prisma } from "@/lib/db";
import { requireAdmin } from "@/lib/social/guard";

type Context = { params: Promise<{ id: string }> };

const LABELS: Record<string, string> = {
  PENDING: "pendente",
  SENDING: "enviando",
  SENT: "enviado",
  SEND_FAILED: "falhou",
  OPENED: "aberto",
  CLICKED: "clicou",
  BOUNCED: "devolvido",
  COMPLAINED: "spam",
  OPTED_OUT: "saiu",
  SUPPRESSED: "bloqueado",
};

function cell(value: string) {
  return `"${value.replace(/"/g, '""')}"`;
}

export async function GET(req: Request, context: Context) {
  const gate = await requireAdmin(req);
  if (!gate.ok) return gate.response;
  const { id } = await context.params;
  const campaign = await prisma.emailCampaign.findUnique({ where: { id }, select: { name: true } });
  if (!campaign) return new Response("Campanha não encontrada.", { status: 404 });

  const recipients = await prisma.emailCampaignRecipient.findMany({
    where: { campaignId: id },
    orderBy: { createdAt: "asc" },
    select: {
      email: true,
      name: true,
      status: true,
      sentAt: true,
      openedAt: true,
      clickedAt: true,
      subjectVariant: true,
      errorMessage: true,
    },
  });
  const lines = [
    "nome,email,situacao,enviado,aberto,clique,assunto,erro",
    ...recipients.map((row) =>
      [
        cell(row.name || ""),
        cell(row.email),
        cell(LABELS[row.status] || row.status),
        cell(row.sentAt?.toISOString() || ""),
        cell(row.openedAt?.toISOString() || ""),
        cell(row.clickedAt?.toISOString() || ""),
        cell(row.subjectVariant || ""),
        cell(row.errorMessage || ""),
      ].join(","),
    ),
  ];
  const filename = campaign.name.replace(/[^\w.-]+/g, "-").slice(0, 40) || "campanha";
  return new Response(lines.join("\n"), {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="${filename}.csv"`,
    },
  });
}
