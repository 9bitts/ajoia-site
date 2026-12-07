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

export function mercadoPagoApp() {
  const clientId = process.env.MERCADO_PAGO_CLIENT_ID?.trim() || "";
  const clientSecret = process.env.MERCADO_PAGO_CLIENT_SECRET?.trim() || "";
  return { clientId, clientSecret, ready: Boolean(clientId && clientSecret) };
}

export function mercadoPagoRedirectUri() {
  return absoluteUrl("/api/livraria/mercadopago/retorno");
}

export async function createCheckoutPreference(input: {
  orderCode: string;
  payerName: string;
  payerEmail: string;
  items: PreferenceItem[];
  freightCents: number;
  freightLabel: string;
  accessToken?: string;
}) {
  const token = input.accessToken?.trim() || mercadoPagoToken();
  if (!token) return { error: "Falta a conta Mercado Pago que recebe esta venda." as const };

  const money = (cents: number) => (cents / 100).toFixed(2);
  const items = input.items.map((item) => ({
    title: item.title.slice(0, 256),
    quantity: item.quantity,
    unit_price: money(item.unitPriceCents),
    external_code: item.id.slice(0, 40),
  }));
  if (input.freightCents > 0) {
    items.push({
      title: input.freightLabel.slice(0, 256),
      quantity: 1,
      unit_price: money(input.freightCents),
      external_code: "frete",
    });
  }
  const totalCents =
    input.items.reduce((sum, item) => sum + item.unitPriceCents * item.quantity, 0) + input.freightCents;
  const back = (retorno: string) => absoluteUrl(`/livraria/pedido/${input.orderCode}?retorno=${retorno}`);
  const res = await fetch("https://api.mercadopago.com/v1/orders", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${token}`,
      "Content-Type": "application/json",
      "X-Idempotency-Key": input.orderCode,
    },
    body: JSON.stringify({
      type: "online",
      processing_mode: "manual",
      total_amount: money(totalCents),
      external_reference: input.orderCode,
      description: `Livraria Ajoia — ${input.payerName}`.slice(0, 150),
      payer: { email: input.payerEmail },
      items,
      config: {
        online: {
          success_url: back("sucesso"),
          pending_url: back("pendente"),
          failure_url: back("recusado"),
          auto_return: "approved",
        },
      },
    }),
    cache: "no-store",
  });
  const json = (await res.json().catch(() => null)) as {
    id?: string;
    checkout_url?: string;
    message?: string;
    errors?: Array<{ message?: string }>;
  } | null;
  if (!res.ok || !json?.checkout_url || !json.id) {
    return { error: json?.errors?.[0]?.message || json?.message || "O Mercado Pago não abriu a cobrança." };
  }
  return { id: json.id, url: json.checkout_url };
}

export type MercadoPagoOrder = {
  id?: string;
  status?: string;
  status_detail?: string;
  external_reference?: string;
  total_amount?: string;
  total_paid_amount?: string;
};

export async function fetchMercadoPagoOrder(id: string, accessToken?: string) {
  const token = accessToken?.trim() || mercadoPagoToken();
  if (!token) return null;
  const res = await fetch(`https://api.mercadopago.com/v1/orders/${encodeURIComponent(id)}`, {
    headers: { Authorization: `Bearer ${token}` },
    cache: "no-store",
  });
  if (!res.ok) return null;
  return (await res.json()) as MercadoPagoOrder;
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
