import { createHmac, timingSafeEqual } from "crypto";
import { absoluteUrl } from "@/lib/site-url";

export function mercadoPagoToken() {
  return process.env.MERCADO_PAGO_ACCESS_TOKEN?.trim() || "";
}

export function mercadoPagoReady() {
  return Boolean(mercadoPagoToken());
}

type PreferenceItem = {
  id: string;
  title: string;
  quantity: number;
  unitPriceCents: number;
};

export async function createCheckoutPreference(input: {
  orderCode: string;
  payerName: string;
  payerEmail: string;
  items: PreferenceItem[];
  freightCents: number;
  freightLabel: string;
}) {
  const token = mercadoPagoToken();
  if (!token) return { error: "Falta MERCADO_PAGO_ACCESS_TOKEN." as const };

  const items = input.items.map((item) => ({
    id: item.id,
    title: item.title.slice(0, 256),
    quantity: item.quantity,
    currency_id: "BRL",
    unit_price: Number((item.unitPriceCents / 100).toFixed(2)),
  }));
  if (input.freightCents > 0) {
    items.push({
      id: "frete",
      title: input.freightLabel.slice(0, 256),
      quantity: 1,
      currency_id: "BRL",
      unit_price: Number((input.freightCents / 100).toFixed(2)),
    });
  }

  const back = (retorno: string) => absoluteUrl(`/livraria/pedido/${input.orderCode}?retorno=${retorno}`);
  const res = await fetch("https://api.mercadopago.com/checkout/preferences", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${token}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      items,
      payer: { name: input.payerName, email: input.payerEmail },
      external_reference: input.orderCode,
      notification_url: absoluteUrl("/api/livraria/pagamentos/webhook"),
      back_urls: { success: back("sucesso"), pending: back("pendente"), failure: back("recusado") },
      auto_return: "approved",
      statement_descriptor: "AJOIA LIVRARIA",
    }),
    cache: "no-store",
  });
  const json = (await res.json().catch(() => null)) as { id?: string; init_point?: string; message?: string } | null;
  if (!res.ok || !json?.init_point || !json.id) {
    return { error: json?.message || "O Mercado Pago não abriu a cobrança." };
  }
  return { id: json.id, url: json.init_point };
}

export type MercadoPagoPayment = {
  id: number | string;
  status?: string;
  external_reference?: string;
  transaction_amount?: number;
};

export async function fetchMercadoPagoPayment(id: string) {
  const token = mercadoPagoToken();
  if (!token) return null;
  const res = await fetch(`https://api.mercadopago.com/v1/payments/${encodeURIComponent(id)}`, {
    headers: { Authorization: `Bearer ${token}` },
    cache: "no-store",
  });
  if (!res.ok) return null;
  return (await res.json()) as MercadoPagoPayment;
}

export function mercadoPagoSignatureValid(req: Request, dataId: string) {
  const secret = process.env.MERCADO_PAGO_WEBHOOK_SECRET?.trim();
  if (!secret) return false;
  const signature = req.headers.get("x-signature") || "";
  const requestId = req.headers.get("x-request-id") || "";
  const parts = Object.fromEntries(
    signature
      .split(",")
      .map((part) => part.split("=", 2))
      .filter((pair) => pair.length === 2),
  );
  const ts = parts.ts || "";
  const v1 = parts.v1 || "";
  if (!ts || !v1 || !dataId) return false;
  const manifest = `id:${dataId};request-id:${requestId};ts:${ts};`;
  const expected = createHmac("sha256", secret).update(manifest).digest("hex");
  const left = Buffer.from(expected);
  const right = Buffer.from(v1);
  if (left.length !== right.length) return false;
  return timingSafeEqual(left, right);
}
