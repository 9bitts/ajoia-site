import { NextResponse } from "next/server";
import { normalizeDestinationUrl } from "@/lib/campaign-mail";
import { templateWriteSchema } from "@/lib/campaign-schema";
import { prisma } from "@/lib/db";
import { requireAdmin } from "@/lib/social/guard";

export async function GET(req: Request) {
  const gate = await requireAdmin(req);
  if (!gate.ok) return gate.response;
  const templates = await prisma.emailCampaignTemplate.findMany({
    orderBy: { updatedAt: "desc" },
    take: 40,
  });
  return NextResponse.json({ templates });
}

export async function POST(req: Request) {
  const gate = await requireAdmin(req);
  if (!gate.ok) return gate.response;
  const json = await req.json().catch(() => null);
  const parsed = templateWriteSchema.safeParse(json);
  if (!parsed.success) return NextResponse.json({ error: "Dê um nome ao modelo e preencha o texto." }, { status: 400 });
  let destinationUrl: string | null = null;
  try {
    destinationUrl = normalizeDestinationUrl(parsed.data.destinationUrl);
  } catch {
    return NextResponse.json({ error: "O link de destino precisa começar com http ou https." }, { status: 400 });
  }
  const template = await prisma.emailCampaignTemplate.create({
    data: {
      name: parsed.data.name,
      subject: parsed.data.subject,
      preheader: parsed.data.preheader?.trim() || null,
      bodyHtml: parsed.data.bodyHtml,
      destinationUrl,
      createdBy: gate.session.user.id,
    },
  });
  return NextResponse.json({ id: template.id }, { status: 201 });
}
