import { NextResponse } from "next/server";
import { recordAudit } from "@/lib/audit";
import { isCampaignBatchLocked, processCampaignBatch } from "@/lib/campaigns";
import { prisma } from "@/lib/db";
import { clientIp } from "@/lib/rate-limit";
import { requireAdmin } from "@/lib/social/guard";

type Context = { params: Promise<{ id: string }> };

export const maxDuration = 60;

export async function POST(req: Request, context: Context) {
  const gate = await requireAdmin(req);
  if (!gate.ok) return gate.response;
  const { id } = await context.params;
  const campaign = await prisma.emailCampaign.findUnique({ where: { id }, select: { id: true, name: true } });
  if (!campaign) return NextResponse.json({ error: "Campanha não encontrada." }, { status: 404 });
  if (await isCampaignBatchLocked(id)) {
    return NextResponse.json({ error: "Um lote já está saindo." }, { status: 409 });
  }

  const result = await processCampaignBatch(id, "manual");
  await recordAudit({
    action: "campaign.batch",
    actorId: gate.session.user.id,
    actorEmail: gate.session.user.email,
    targetType: "campaign",
    targetId: id,
    detail: campaign.name,
    ip: clientIp(req),
  });
  return NextResponse.json(result, { status: result.ok ? 200 : result.reason === "LOCKED" ? 409 : 400 });
}
