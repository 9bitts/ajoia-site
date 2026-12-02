import { NextResponse } from "next/server";
import { recordAudit } from "@/lib/audit";
import { chooseAbWinner } from "@/lib/campaigns";
import { clientIp } from "@/lib/rate-limit";
import { requireAdmin } from "@/lib/social/guard";
import { z } from "zod";

type Context = { params: Promise<{ id: string }> };

export async function POST(req: Request, context: Context) {
  const gate = await requireAdmin(req);
  if (!gate.ok) return gate.response;
  const { id } = await context.params;
  const json = await req.json().catch(() => null);
  const parsed = z.object({ winner: z.enum(["A", "B"]) }).safeParse(json);
  if (!parsed.success) return NextResponse.json({ error: "Escolha o assunto A ou B." }, { status: 400 });
  const result = await chooseAbWinner(id, parsed.data.winner);
  if (!result.ok) return NextResponse.json({ error: result.error }, { status: 409 });
  await recordAudit({
    action: "campaign.ab",
    actorId: gate.session.user.id,
    actorEmail: gate.session.user.email,
    targetType: "campaign",
    targetId: id,
    detail: parsed.data.winner,
    ip: clientIp(req),
  });
  return NextResponse.json({ ok: true });
}
