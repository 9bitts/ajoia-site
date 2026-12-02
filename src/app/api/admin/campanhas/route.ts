import { NextResponse } from "next/server";
import { recordAudit } from "@/lib/audit";
import {
  assertCampaignDelivery,
  deliveryError,
  getCampaignStats,
  importNewsletterList,
  writableCampaignFields,
} from "@/lib/campaigns";
import { campaignWriteSchema } from "@/lib/campaign-schema";
import { prisma } from "@/lib/db";
import { clientIp } from "@/lib/rate-limit";
import { requireAdmin } from "@/lib/social/guard";

export async function GET(req: Request) {
  const gate = await requireAdmin(req);
  if (!gate.ok) return gate.response;

  const q = new URL(req.url).searchParams.get("q")?.trim().slice(0, 120) || "";
  const campaigns = await prisma.emailCampaign.findMany({
    where: q ? { name: { contains: q, mode: "insensitive" } } : undefined,
    orderBy: { createdAt: "desc" },
    take: 80,
    select: { id: true, name: true, status: true, lastError: true, createdAt: true },
  });
  const items = await Promise.all(
    campaigns.map(async (campaign) => ({ ...campaign, stats: await getCampaignStats(campaign.id) })),
  );
  return NextResponse.json({ campaigns: items });
}

export async function POST(req: Request) {
  const gate = await requireAdmin(req);
  if (!gate.ok) return gate.response;

  const json = await req.json().catch(() => null);
  const parsed = campaignWriteSchema.safeParse(json);
  if (!parsed.success) {
    return NextResponse.json({ error: "Revise o nome, o assunto e o texto da campanha." }, { status: 400 });
  }

  const abSubject = parsed.data.abSubject?.trim() || null;
  try {
    assertCampaignDelivery({
      sendWindowStart: parsed.data.sendWindowStart ?? 8,
      sendWindowEnd: parsed.data.sendWindowEnd ?? 19,
      abSubject,
      abSampleSize: abSubject ? (parsed.data.abSampleSize ?? 0) : 0,
    });
    const audienceMode = parsed.data.audienceMode ?? "LISTA";
    const campaign = await prisma.emailCampaign.create({
      data: {
        ...(writableCampaignFields({
          ...parsed.data,
          abSubject,
          legalBasis: audienceMode === "LISTA" ? "CONSENT" : parsed.data.legalBasis,
          listSource: parsed.data.listSource?.trim() || (audienceMode === "LISTA" ? "Newsletter confirmada" : null),
        }) as object),
        name: parsed.data.name,
        subject: parsed.data.subject,
        bodyHtml: parsed.data.bodyHtml,
        createdBy: gate.session.user.id,
      },
    });
    await recordAudit({
      action: "campaign.create",
      actorId: gate.session.user.id,
      actorEmail: gate.session.user.email,
      targetType: "campaign",
      targetId: campaign.id,
      detail: campaign.name,
      ip: clientIp(req),
    });
    const imported =
      audienceMode === "LISTA" ? await importNewsletterList(campaign.id) : null;
    return NextResponse.json({ id: campaign.id, imported }, { status: 201 });
  } catch (error) {
    if (error instanceof Error && ["INVALID_URL", "INVALID_WINDOW", "AB_SAMPLE_SMALL"].includes(error.message)) {
      return NextResponse.json({ error: deliveryError(error.message) }, { status: 400 });
    }
    throw error;
  }
}
