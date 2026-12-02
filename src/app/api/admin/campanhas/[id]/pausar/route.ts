import { NextResponse } from "next/server";
import { recordAudit } from "@/lib/audit";
import { prisma } from "@/lib/db";
import { clientIp } from "@/lib/rate-limit";
import { requireAdmin } from "@/lib/social/guard";

type Context = { params: Promise<{ id: string }> };

export async function POST(req: Request, context: Context) {
  const gate = await requireAdmin(req);
  if (!gate.ok) return gate.response;
  const { id } = await context.params;
  const campaign = await prisma.emailCampaign.findUnique({ where: { id } });
  if (!campaign) return NextResponse.json({ error: "Campanha não encontrada." }, { status: 404 });
  if (campaign.status !== "SENDING" && campaign.status !== "DRAFT") {
    return NextResponse.json({ error: "A campanha já está pausada ou concluída." }, { status: 409 });
  }
  await prisma.emailCampaign.update({
    where: { id },
    data: { status: "PAUSED", batchLockAt: null, scheduledBatchAt: null },
  });
  await recordAudit({
    action: "campaign.pause",
    actorId: gate.session.user.id,
    actorEmail: gate.session.user.email,
    targetType: "campaign",
    targetId: id,
    detail: campaign.name,
    ip: clientIp(req),
  });
  return NextResponse.json({ ok: true });
}
