import { NextResponse } from "next/server";
import { clientIp, isRateLimited } from "@/lib/rate-limit";
import { createCheckoutPreference, mercadoPagoReady } from "@/lib/mercadopago";
import { createPendingOrder, priceCart, type RequestedLine } from "@/lib/store-checkout";
import { prisma } from "@/lib/db";

function text(value: unknown, max: number) {
  return String(value ?? "")
    .replace(/\u0000/g, "")
    .trim()
    .slice(0, max);
}

export async function POST(req: Request) {
  const ip = clientIp(req);
  if (await isRateLimited(`store-checkout:${ip}`, 12, 10 * 60 * 1000)) {
    return NextResponse.json({ error: "Muitas tentativas. Espere um pouco e tente de novo." }, { status: 429 });
  }
  if (!mercadoPagoReady()) {
    return NextResponse.json(
      {
        error:
          "A cobrança ainda espera a credencial de produção da conta Mercado Pago da Ajoia Brasil. Assim que o colaborador tiver o token, o pagamento abre.",
      },
      { status: 503 },
    );
  }

  const body = (await req.json().catch(() => null)) as Record<string, unknown> | null;
  if (!body) return NextResponse.json({ error: "Dados inválidos." }, { status: 400 });

  const name = text(body.name, 120);
  const email = text(body.email, 180).toLowerCase();
  const phone = text(body.phone, 30);
  const zip = text(body.zip, 12);
  const line = text(body.line, 180);
  const city = text(body.city, 80);
  const state = text(body.state, 2).toUpperCase();
  const service = body.service === "SEDEX" ? "SEDEX" : "PAC";
  if (name.length < 3) return NextResponse.json({ error: "Informe o nome de quem recebe." }, { status: 400 });
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    return NextResponse.json({ error: "Informe um e-mail válido." }, { status: 400 });
  }
  if (line.length < 5 || city.length < 2 || state.length !== 2) {
    return NextResponse.json({ error: "Complete o endereço de entrega." }, { status: 400 });
  }

  const lines: RequestedLine[] = [];
  if (Array.isArray(body.lines)) {
    for (const entry of body.lines) {
      if (!entry || typeof entry !== "object") continue;
      const slug = text((entry as { slug?: unknown }).slug, 80);
      const quantity = Math.floor(Number((entry as { quantity?: unknown }).quantity) || 0);
      const format = (entry as { format?: unknown }).format === "DIGITAL" ? "DIGITAL" : "IMPRESSO";
      if (slug && quantity > 0) lines.push({ slug, quantity, format });
    }
  }

  const cart = await priceCart({ lines, destinationZip: zip, destinationState: state, service });
  if ("error" in cart) return NextResponse.json({ error: cart.error }, { status: 400 });

  const created = await createPendingOrder({
    buyerName: name,
    buyerEmail: email,
    buyerPhone: phone,
    addressLine: line,
    addressCity: city,
    addressState: state,
    addressZip: zip,
    cart,
  });
  if ("error" in created) return NextResponse.json({ error: created.error }, { status: 400 });

  const preference = await createCheckoutPreference({
    orderCode: created.order.code,
    payerName: name,
    payerEmail: email,
    freightCents: cart.freightCents,
    freightLabel: cart.freightCents ? `Frete ${service}` : "Frete",
    items: cart.lines.map((item) => ({
      id: item.item.id,
      title: `${item.item.name} (${item.format === "DIGITAL" ? "digital" : "impresso"})`,
      quantity: item.quantity,
      unitPriceCents: item.unitCents,
    })),
  });
  if ("error" in preference) {
    await prisma.storeOrder.delete({ where: { id: created.order.id } });
    return NextResponse.json({ error: preference.error }, { status: 502 });
  }

  await prisma.storeOrder.update({
    where: { id: created.order.id },
    data: { mpPreferenceId: preference.id, paymentRef: preference.id },
  });

  return NextResponse.json({ url: preference.url, code: created.order.code });
}
