import { NextResponse } from "next/server";
import { sendCampaignTest } from "@/lib/campaigns";
import { normalizeDestinationUrl } from "@/lib/campaign-mail";
import { draftTestSchema } from "@/lib/campaign-schema";
import { requireAdmin } from "@/lib/social/guard";

export async function POST(req: Request) {
  const gate = await requireAdmin(req);
  if (!gate.ok) return gate.response;
  const json = await req.json().catch(() => null);
  const parsed = draftTestSchema.safeParse(json);
  if (!parsed.success) {
    return NextResponse.json({ error: "Informe o assunto, o texto e o e-mail do teste." }, { status: 400 });
  }
  let destinationUrl: string | null = null;
  try {
    destinationUrl = normalizeDestinationUrl(parsed.data.destinationUrl);
  } catch {
    return NextResponse.json({ error: "O link de destino precisa começar com http ou https." }, { status: 400 });
  }
  const sent = await sendCampaignTest({ ...parsed.data, to: parsed.data.email.toLowerCase(), destinationUrl });
  if (!sent.ok) {
    return NextResponse.json(
      { error: sent.reason === "unconfigured" ? "Falta RESEND_API_KEY." : "Não foi possível enviar o teste." },
      { status: sent.reason === "unconfigured" ? 503 : 502 },
    );
  }
  return NextResponse.json({ ok: true, to: parsed.data.email.toLowerCase() });
}
