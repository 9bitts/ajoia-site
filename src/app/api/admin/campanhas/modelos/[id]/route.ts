import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { requireAdmin } from "@/lib/social/guard";

type Context = { params: Promise<{ id: string }> };

export async function DELETE(req: Request, context: Context) {
  const gate = await requireAdmin(req);
  if (!gate.ok) return gate.response;
  const { id } = await context.params;
  await prisma.emailCampaignTemplate.delete({ where: { id } }).catch(() => null);
  return NextResponse.json({ ok: true });
}
