import { NextResponse } from "next/server";
import { recordAudit } from "@/lib/audit";
import { parseCampaignCsv } from "@/lib/campaign-mail";
import { importCampaignRecipients } from "@/lib/campaigns";
import { prisma } from "@/lib/db";
import { clientIp } from "@/lib/rate-limit";
import { requireAdmin } from "@/lib/social/guard";
import { z } from "zod";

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

  const json = await req.json().catch(() => null);
  const parsed = z.object({ csv: z.string().min(3).max(1_500_000) }).safeParse(json);
  if (!parsed.success) return NextResponse.json({ error: "O arquivo precisa ter e-mails." }, { status: 400 });

  const { rows, invalid } = parseCampaignCsv(parsed.data.csv);
  if (rows.length === 0) {
    return NextResponse.json({ error: "Nenhum e-mail válido nesse arquivo." }, { status: 400 });
  }
  const result = await importCampaignRecipients(id, rows);
  await recordAudit({
    action: "campaign.import",
    actorId: gate.session.user.id,
    actorEmail: gate.session.user.email,
    targetType: "campaign",
    targetId: id,
    detail: `${result.imported}|${campaign.name}`,
    ip: clientIp(req),
  });
  return NextResponse.json({ ...result, invalid: result.invalid + invalid });
}
