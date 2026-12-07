import { NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/db";
import { ensurePushSubscriptions, newsAlertKeys } from "@/lib/news-alert";
import { clientIp, isRateLimited } from "@/lib/rate-limit";
import { rejectCrossOrigin } from "@/lib/same-origin";

const subscriptionSchema = z.object({
  endpoint: z.string().trim().url().max(2000),
  keys: z.object({
    p256dh: z.string().trim().min(1).max(255),
    auth: z.string().trim().min(1).max(255),
  }),
});

const dropSchema = z.object({
  endpoint: z.string().trim().url().max(2000),
});

function allowedEndpoint(endpoint: string) {
  try {
    const url = new URL(endpoint);
    if (url.protocol === "https:") return true;
    return (
      url.protocol === "http:" &&
      (url.hostname === "localhost" || url.hostname === "127.0.0.1")
    );
  } catch {
    return false;
  }
}

export async function GET() {
  const keys = newsAlertKeys();
  if (!keys) return NextResponse.json({ enabled: false, publicKey: null });
  return NextResponse.json({ enabled: true, publicKey: keys.publicKey });
}

export async function POST(req: Request) {
  const origin = rejectCrossOrigin(req);
  if (origin) return origin;
  if (!newsAlertKeys()) {
    return NextResponse.json({ error: "Aviso indisponível." }, { status: 503 });
  }

  const ip = clientIp(req);
  if (await isRateLimited(`aviso:${ip}`, 20)) {
    return NextResponse.json(
      { error: "Muitas tentativas. Tente de novo em alguns minutos." },
      { status: 429 },
    );
  }

  const json = await req.json().catch(() => null);
  const parsed = subscriptionSchema.safeParse(json);
  if (!parsed.success || !allowedEndpoint(parsed.data.endpoint)) {
    return NextResponse.json({ error: "Inscrição inválida." }, { status: 400 });
  }

  const { endpoint, keys } = parsed.data;
  await ensurePushSubscriptions();
  await prisma.pushSubscription.upsert({
    where: { endpoint },
    create: { endpoint, p256dh: keys.p256dh, auth: keys.auth },
    update: { p256dh: keys.p256dh, auth: keys.auth },
  });

  return NextResponse.json({ ok: true });
}

export async function DELETE(req: Request) {
  const origin = rejectCrossOrigin(req);
  if (origin) return origin;

  const ip = clientIp(req);
  if (await isRateLimited(`aviso-sair:${ip}`, 20)) {
    return NextResponse.json(
      { error: "Muitas tentativas. Tente de novo em alguns minutos." },
      { status: 429 },
    );
  }

  const json = await req.json().catch(() => null);
  const parsed = dropSchema.safeParse(json);
  if (!parsed.success) {
    return NextResponse.json({ error: "Inscrição inválida." }, { status: 400 });
  }

  await ensurePushSubscriptions();
  await prisma.pushSubscription.deleteMany({ where: { endpoint: parsed.data.endpoint } });
  return NextResponse.json({ ok: true });
}
