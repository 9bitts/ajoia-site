import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { fetchMercadoPagoOrder, mercadoPagoSignatureValid, mercadoPagoToken } from "@/lib/mercadopago";
import { sellerAccessToken } from "@/lib/mercadopago-oauth";
import { restoreCancelledOrder, settlePaidOrder } from "@/lib/store-orders";
import { notifyPaidOrder } from "@/lib/store-notify";

function paymentIdFrom(req: Request, body: { data?: { id?: string | number }; id?: string | number } | null) {
  const url = new URL(req.url);
  const fromQuery = url.searchParams.get("data.id") || url.searchParams.get("id") || "";
  const fromBody = body?.data?.id ?? body?.id ?? "";
  return String(fromQuery || fromBody).trim();
}

async function handle(req: Request) {
  if (!process.env.MERCADO_PAGO_WEBHOOK_SECRET?.trim()) {
    return NextResponse.json({ error: "Pagamento ainda não integrado." }, { status: 503 });
  }

  const body = req.method === "POST" ? ((await req.json().catch(() => null)) as { data?: { id?: string | number }; id?: string | number; type?: string; topic?: string } | null) : null;
  const id = paymentIdFrom(req, body);
  if (!/^[A-Za-z0-9_-]{6,80}$/.test(id)) return NextResponse.json({ ok: true });

  if (!mercadoPagoSignatureValid(req, id.toLowerCase())) {
    return NextResponse.json({ error: "Assinatura inválida." }, { status: 401 });
  }

  const stored = await prisma.storeOrder.findFirst({
    where: { mpPreferenceId: id },
    select: { lines: { select: { authorId: true }, take: 1 } },
  });
  let token = mercadoPagoToken();
  const authorId = stored?.lines[0]?.authorId;
  if (authorId) {
    const seller = await sellerAccessToken(authorId);
    if ("token" in seller) token = seller.token;
  }
  const payment = await fetchMercadoPagoOrder(id, token);
  if (!payment?.external_reference) return NextResponse.json({ ok: true });

  const order = await prisma.storeOrder.findUnique({ where: { code: payment.external_reference } });
  if (!order) return NextResponse.json({ ok: true });

  const paidCents = Math.round(Number(String(payment.total_paid_amount || payment.total_amount || "0").replace(",", ".")) * 100);
  if (payment.status === "processed") {
    if (Math.abs(paidCents - order.totalCents) > 1) {
      return NextResponse.json({ error: "Valor divergente." }, { status: 409 });
    }
    try {
      const settled = await settlePaidOrder(order.id, String(payment.id || id));
      if (settled?.justPaid) await notifyPaidOrder(order.id);
    } catch (error) {
      if (error instanceof Error && error.message === "estoque") {
        return NextResponse.json({ error: "Estoque insuficiente." }, { status: 409 });
      }
      throw error;
    }
  }

  if (payment.status === "refunded" || payment.status === "canceled" || payment.status === "cancelled") {
    await restoreCancelledOrder(order.id);
  }

  return NextResponse.json({ ok: true });
}

export async function POST(req: Request) {
  return handle(req);
}

export async function GET(req: Request) {
  return handle(req);
}
