import { processCampaignUnsubscribe, renderUnsubscribePage } from "@/lib/campaigns";

export const dynamic = "force-dynamic";

export async function GET(req: Request) {
  const token = new URL(req.url).searchParams.get("token") || "";
  return renderUnsubscribePage(token);
}

export async function POST(req: Request) {
  const token = new URL(req.url).searchParams.get("token") || "";
  return processCampaignUnsubscribe(token);
}
