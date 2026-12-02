import { NextResponse } from "next/server";
import { sendCampaignTest } from "@/lib/campaigns";
import { prisma } from "@/lib/db";
import { requireAdmin } from "@/lib/social/guard";
import { z } from "zod";

type Context = { params: Promise<{ id: string }> };

export async function POST(req: Request, context: Context) {
  const gate = await requireAdmin(req);
  if (!gate.ok) return gate.response;
  const { id } = await context.params;
  const campaign = await prisma.emailCampaign.findUnique({ where: { id } });
  if (!campaign) return NextResponse.json({ error: "Campanha não encontrada." }, { status: 404 });
  const json = await req.json().catch(() => null);
  const parsed = z.object({ email: z.string().trim().email().max(180) }).safeParse(json);
  if (!parsed.success) return NextResponse.json({ error: "Informe o e-mail que vai receber o teste." }, { status: 400 });

  const sent = await sendCampaignTest({
    to: parsed.data.email.toLowerCase(),
    subject: campaign.subject,
    bodyHtml: campaign.bodyHtml,
    preheader: campaign.preheader,
    destinationUrl: campaign.destinationUrl,
    fromName: campaign.fromName,
    replyTo: campaign.replyTo,
  });
  if (!sent.ok) {
    return NextResponse.json(
      { error: sent.reason === "unconfigured" ? "Falta RESEND_API_KEY." : "Não foi possível enviar o teste." },
      { status: sent.reason === "unconfigured" ? 503 : 502 },
    );
  }
  return NextResponse.json({ ok: true, to: parsed.data.email.toLowerCase() });
}
