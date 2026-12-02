import { NextResponse } from "next/server";
import { Resend } from "resend";
import { handleResendCampaignWebhook } from "@/lib/campaign-events";

export async function POST(req: Request) {
  const secret = process.env.RESEND_WEBHOOK_SECRET?.trim();
  const raw = await req.text();
  let payload: { type?: string; data?: { email_id?: string; to?: string[]; tags?: unknown; bounce?: { message?: string } } };

  if (secret) {
    try {
      const resend = new Resend(process.env.RESEND_API_KEY?.trim() || "re_webhook_verify");
      payload = resend.webhooks.verify({
        payload: raw,
        headers: {
          id: req.headers.get("svix-id") || "",
          timestamp: req.headers.get("svix-timestamp") || "",
          signature: req.headers.get("svix-signature") || "",
        },
        webhookSecret: secret,
      }) as typeof payload;
    } catch {
      return NextResponse.json({ error: "Assinatura inválida." }, { status: 401 });
    }
  } else if (process.env.NODE_ENV === "production") {
    return NextResponse.json({ error: "Webhook sem segredo." }, { status: 503 });
  } else {
    try {
      payload = JSON.parse(raw) as typeof payload;
    } catch {
      return NextResponse.json({ error: "JSON inválido." }, { status: 400 });
    }
  }

  const result = await handleResendCampaignWebhook(payload);
  return NextResponse.json({ ok: true, ...result });
}
