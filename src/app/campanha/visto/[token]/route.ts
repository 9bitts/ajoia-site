import { recordCampaignOpen } from "@/lib/campaign-events";

export const dynamic = "force-dynamic";

const PIXEL = Buffer.from("R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7", "base64");

type Context = { params: Promise<{ token: string }> };

export async function GET(_req: Request, context: Context) {
  const { token } = await context.params;
  await recordCampaignOpen(decodeURIComponent(token)).catch(() => undefined);
  return new Response(new Uint8Array(PIXEL), {
    headers: {
      "Content-Type": "image/gif",
      "Cache-Control": "no-store, max-age=0",
    },
  });
}
