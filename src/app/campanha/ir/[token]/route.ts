import { recordCampaignClick } from "@/lib/campaign-events";
import { siteUrl } from "@/lib/site-url";

export const dynamic = "force-dynamic";

type Context = { params: Promise<{ token: string }> };

export async function GET(_req: Request, context: Context) {
  const { token } = await context.params;
  const target = await recordCampaignClick(decodeURIComponent(token)).catch(() => siteUrl());
  return Response.redirect(target, 302);
}
