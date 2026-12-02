import { NextResponse } from "next/server";
import { recordAudit } from "@/lib/audit";
import {
  assertCampaignDelivery,
  deliveryError,
  describeLastError,
  getCampaignStats,
  writableCampaignFields,
} from "@/lib/campaigns";
import { campaignWriteSchema } from "@/lib/campaign-schema";
import { prisma } from "@/lib/db";
import { clientIp } from "@/lib/rate-limit";
import { requireAdmin } from "@/lib/social/guard";

const PAGE = 40;
const STATUSES = new Set([
  "PENDING",
  "SENDING",
  "SENT",
  "SEND_FAILED",
  "OPENED",
  "CLICKED",
  "BOUNCED",
  "COMPLAINED",
  "OPTED_OUT",
  "SUPPRESSED",
]);

type Context = { params: Promise<{ id: string }> };

export async function GET(req: Request, context: Context) {
  const gate = await requireAdmin(req);
  if (!gate.ok) return gate.response;
  const { id } = await context.params;
  const campaign = await prisma.emailCampaign.findUnique({ where: { id } });
  if (!campaign) return NextResponse.json({ error: "Campanha não encontrada." }, { status: 404 });

  const url = new URL(req.url);
  const status = url.searchParams.get("status") || "";
  const q = url.searchParams.get("q")?.trim().toLowerCase().slice(0, 180) || "";
  const page = Math.max(1, Math.min(500, Number(url.searchParams.get("page")) || 1));
  const where = {
    campaignId: id,
    ...(STATUSES.has(status) ? { status } : {}),
    ...(q ? { email: { contains: q } } : {}),
  };
  const [stats, total, recipients] = await Promise.all([
    getCampaignStats(id),
    prisma.emailCampaignRecipient.count({ where }),
    prisma.emailCampaignRecipient.findMany({
      where,
      orderBy: { createdAt: "desc" },
      skip: (page - 1) * PAGE,
      take: PAGE,
      select: {
        id: true,
        email: true,
        name: true,
        status: true,
        sentAt: true,
        openedAt: true,
        clickedAt: true,
        errorMessage: true,
        subjectVariant: true,
        attemptCount: true,
      },
    }),
  ]);

  return NextResponse.json({
    campaign: { ...campaign, lastErrorLabel: describeLastError(campaign.lastError) },
    stats,
    recipients,
    page,
    pages: Math.max(1, Math.ceil(total / PAGE)),
    total,
  });
}

export async function PATCH(req: Request, context: Context) {
  const gate = await requireAdmin(req);
  if (!gate.ok) return gate.response;
  const { id } = await context.params;
  const current = await prisma.emailCampaign.findUnique({ where: { id } });
  if (!current) return NextResponse.json({ error: "Campanha não encontrada." }, { status: 404 });
  if (current.status === "SENDING" || current.status === "DONE") {
    return NextResponse.json({ error: "Pause a campanha antes de alterar o texto." }, { status: 409 });
  }

  const json = await req.json().catch(() => null);
  const parsed = campaignWriteSchema.partial().safeParse(json);
  if (!parsed.success) {
    return NextResponse.json({ error: "Revise os campos da campanha." }, { status: 400 });
  }

  const abSubject = parsed.data.abSubject === undefined ? current.abSubject : parsed.data.abSubject?.trim() || null;
  try {
    assertCampaignDelivery({
      sendWindowStart: parsed.data.sendWindowStart ?? current.sendWindowStart,
      sendWindowEnd: parsed.data.sendWindowEnd ?? current.sendWindowEnd,
      abSubject,
      abSampleSize: abSubject ? (parsed.data.abSampleSize ?? current.abSampleSize) : 0,
    });
    const campaign = await prisma.emailCampaign.update({
      where: { id },
      data: writableCampaignFields(parsed.data),
    });
    await recordAudit({
      action: "campaign.update",
      actorId: gate.session.user.id,
      actorEmail: gate.session.user.email,
      targetType: "campaign",
      targetId: id,
      detail: campaign.name,
      ip: clientIp(req),
    });
    return NextResponse.json({ ok: true });
  } catch (error) {
    if (error instanceof Error && ["INVALID_URL", "INVALID_WINDOW", "AB_SAMPLE_SMALL"].includes(error.message)) {
      return NextResponse.json({ error: deliveryError(error.message) }, { status: 400 });
    }
    throw error;
  }
}

export async function DELETE(req: Request, context: Context) {
  const gate = await requireAdmin(req);
  if (!gate.ok) return gate.response;
  const { id } = await context.params;
  const current = await prisma.emailCampaign.findUnique({ where: { id }, select: { status: true, name: true } });
  if (!current) return NextResponse.json({ error: "Campanha não encontrada." }, { status: 404 });
  if (current.status === "SENDING") {
    return NextResponse.json({ error: "Pause a campanha antes de apagar." }, { status: 409 });
  }
  await prisma.emailCampaign.delete({ where: { id } });
  await recordAudit({
    action: "campaign.delete",
    actorId: gate.session.user.id,
    actorEmail: gate.session.user.email,
    targetType: "campaign",
    targetId: id,
    detail: current.name,
    ip: clientIp(req),
  });
  return NextResponse.json({ ok: true });
}
