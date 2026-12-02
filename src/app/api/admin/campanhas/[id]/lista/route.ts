import { recordAudit } from "@/lib/audit";
import { importNewsletterList } from "@/lib/campaigns";
import { prisma } from "@/lib/db";
import { clientIp } from "@/lib/rate-limit";
import { requireAdmin } from "@/lib/social/guard";
import { NextResponse } from "next/server";

type Context = { params: Promise<{ id: string }> };

export async function POST(req: Request, context: Context) {
  const gate = await requireAdmin(req);
  if (!gate.ok) return gate.response;
  const { id } = await context.params;
  const campaign = await prisma.emailCampaign.findUnique({ where: { id }, select: { status: true, name: true } });
  if (!campaign) return NextResponse.json({ error: "Campanha não encontrada." }, { status: 404 });
  if (campaign.status === "SENDING" || campaign.status === "DONE") {
    return NextResponse.json({ error: "Não dá para incluir gente com a campanha em envio ou concluída." }, { status: 409 });
  }

  const result = await importNewsletterList(id);
  await prisma.emailCampaign.update({
    where: { id },
    data: { audienceMode: "LISTA", listSource: "Newsletter confirmada", legalBasis: "CONSENT" },
  });
  await recordAudit({
    action: "campaign.list",
    actorId: gate.session.user.id,
    actorEmail: gate.session.user.email,
    targetType: "campaign",
    targetId: id,
    detail: `${result.imported}|${campaign.name}`,
    ip: clientIp(req),
  });
  return NextResponse.json(result);
}
