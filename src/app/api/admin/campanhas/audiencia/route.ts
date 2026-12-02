import { NextResponse } from "next/server";
import { countNewsletterAudience } from "@/lib/campaigns";
import { requireAdmin } from "@/lib/social/guard";

export async function GET(req: Request) {
  const gate = await requireAdmin(req);
  if (!gate.ok) return gate.response;
  const audience = await countNewsletterAudience();
  return NextResponse.json(audience);
}
