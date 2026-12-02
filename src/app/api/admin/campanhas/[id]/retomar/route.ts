import { NextResponse } from "next/server";
import { recordAudit } from "@/lib/audit";
import { resumeCampaign } from "@/lib/campaigns";
import { clientIp } from "@/lib/rate-limit";
import { requireAdmin } from "@/lib/social/guard";

type Context = { params: Promise<{ id: string }> };

export async function POST(req: Request, context: Context) {
  const gate = await requireAdmin(req);
  if (!gate.ok) return gate.response;
  const { id } = await context.params;
  const result = await resumeCampaign(id);
  if (!result.ok) return NextResponse.json({ error: result.error }, { status: 409 });
  await recordAudit({
    action: "campaign.resume",
    actorId: gate.session.user.id,
    actorEmail: gate.session.user.email,
    targetType: "campaign",
    targetId: id,
    ip: clientIp(req),
  });
  return NextResponse.json(result);
}
