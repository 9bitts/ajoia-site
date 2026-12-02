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
  const source = await prisma.emailCampaign.findUnique({ where: { id } });
  if (!source) return NextResponse.json({ error: "Campanha não encontrada." }, { status: 404 });
  const copy = await prisma.emailCampaign.create({
    data: {
      name: `${source.name} (cópia)`.slice(0, 200),
      subject: source.subject,
      preheader: source.preheader,
      bodyHtml: source.bodyHtml,
      destinationUrl: source.destinationUrl,
      legalBasis: source.legalBasis,
      listSource: source.listSource,
      audienceMode: source.audienceMode,
      batchSize: source.batchSize,
      dailyCap: source.dailyCap,
      sendWindowStart: source.sendWindowStart,
      sendWindowEnd: source.sendWindowEnd,
      autoContinue: source.autoContinue,
      abSubject: source.abSubject,
      abSampleSize: source.abSampleSize,
      fromName: source.fromName,
      replyTo: source.replyTo,
      createdBy: gate.session.user.id,
    },
  });
  await recordAudit({
    action: "campaign.duplicate",
    actorId: gate.session.user.id,
    actorEmail: gate.session.user.email,
    targetType: "campaign",
    targetId: copy.id,
    detail: source.name,
    ip: clientIp(req),
  });
  return NextResponse.json({ id: copy.id }, { status: 201 });
}
