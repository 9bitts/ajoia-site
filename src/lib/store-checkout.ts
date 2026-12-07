import { randomBytes } from "crypto";
import type { FreightService, StoreItem, StoreAuthor } from "@prisma/client";
import { prisma } from "@/lib/db";
import { ensureBookstore } from "@/lib/store-defaults";
import { packageWeightGrams, quoteFreight, zipDigits, type FreightServiceName } from "@/lib/store-freight";
import { formatsOf, lineUnitPrice } from "@/lib/store-price";
import { addSplits, splitWorkCents } from "@/lib/store-split";

const checkoutInclude = {
  author: true,
  comboParts: {
    include: {
      item: { include: { author: true } },
    },
  },
} as const;

type CheckoutItem = StoreItem & {
  author: StoreAuthor | null;
  comboParts: Array<{ quantity: number; item: StoreItem & { author: StoreAuthor | null } }>;
};

export type RequestedLine = {
  slug: string;
  quantity: number;
  format: "IMPRESSO" | "DIGITAL";
};

export type PricedLine = {
  item: CheckoutItem;
  format: "IMPRESSO" | "DIGITAL";
  quantity: number;
  unitCents: number;
  authorId: string | null;
  authorName: string;
  authorEmail: string;
  originZip: string;
  originState: string;
  split: { author: number; ajoia: number; ti: number; mkt: number };
};

export type PricedShipment = {
  authorId: string | null;
  authorName: string;
  authorEmail: string;
  freightCents: number;
  service: FreightServiceName;
  source: "correios" | "tabela";
};

function stateOf(value: string) {
  return value.trim().toUpperCase().slice(0, 2);
}

function lineWeight(item: CheckoutItem, quantity: number) {
  if (item.isCombo && item.weightGrams <= 0) {
    return packageWeightGrams(
      item.comboParts.map((part) => ({
        grams: part.item.weightGrams,
        widthCm: part.item.widthCm,
        heightCm: part.item.heightCm,
        depthCm: part.item.depthCm,
        quantity: part.quantity * quantity,
      })),
    );
  }
  return packageWeightGrams([
    {
      grams: item.weightGrams,
      widthCm: item.widthCm,
      heightCm: item.heightCm,
      depthCm: item.depthCm,
      quantity,
    },
  ]);
}

export function unitsAvailable(
  item: { stock: number; isCombo: boolean; comboParts?: Array<{ quantity: number; item: { stock: number } }> },
  format: "IMPRESSO" | "DIGITAL",
) {
  if (format === "DIGITAL") return 99;
  if (item.isCombo) {
    const parts = item.comboParts || [];
    if (!parts.length) return 0;
    return Math.min(...parts.map((part) => Math.floor(part.item.stock / part.quantity)));
  }
  return item.stock;
}

export async function priceCart(input: {
  lines: RequestedLine[];
  destinationZip: string;
  destinationState: string;
  service: FreightServiceName;
}) {
  await ensureBookstore();
  const settings = await prisma.storeSettings.findUnique({ where: { id: "livraria" } });
  const slugs = [...new Set(input.lines.map((line) => line.slug))];
  const items = await prisma.storeItem.findMany({
    where: { slug: { in: slugs }, status: "PUBLISHED" },
    include: checkoutInclude,
  });
  const bySlug = new Map(items.map((item) => [item.slug, item]));
  const priced: PricedLine[] = [];

  for (const line of input.lines) {
    const item = bySlug.get(line.slug);
    if (!item) return { error: "Um item da sacola não está mais publicado." };
    if (!formatsOf(item).includes(line.format)) {
      return { error: `${item.name} não está à venda nesse formato.` };
    }
    const quantity = Math.min(99, Math.max(1, Math.floor(line.quantity)));
    if (quantity > unitsAvailable(item, line.format)) {
      return { error: `${item.name} não tem estoque para essa quantidade.` };
    }
    if (line.format === "IMPRESSO") {
      const ownWeight = item.isCombo
        ? item.weightGrams + item.comboParts.reduce((sum, part) => sum + part.item.weightGrams * part.quantity, 0)
        : item.weightGrams;
      if (ownWeight <= 0) {
        return { error: `${item.name} está sem peso. O frete precisa dessa medida.` };
      }
    }
    const unitCents = lineUnitPrice(item, line.format);
    const split = splitWorkCents(unitCents * quantity);
    const author = item.author;
    priced.push({
      item,
      format: line.format,
      quantity,
      unitCents,
      authorId: author?.id || null,
      authorName: author?.name || item.authors || "Ajoia Brasil",
      authorEmail: author?.email || "",
      originZip: zipDigits(author?.originZip || settings?.originZip || ""),
      originState: stateOf(author?.state || settings?.originState || "MG"),
      split,
    });
  }

  if (!priced.length) return { error: "A sacola está vazia." };

  const groups = new Map<string, PricedLine[]>();
  for (const line of priced) {
    if (line.format !== "IMPRESSO") continue;
    const key = line.authorId || "ajoia";
    const list = groups.get(key) || [];
    list.push(line);
    groups.set(key, list);
  }

  const destinationZip = zipDigits(input.destinationZip);
  const destinationState = stateOf(input.destinationState);
  if (groups.size && destinationZip.length !== 8) return { error: "Informe o CEP com 8 dígitos." };
  if (groups.size && destinationState.length !== 2) return { error: "Informe a UF de entrega." };

  const shipments: PricedShipment[] = [];
  let freightSource: "correios" | "tabela" = "tabela";
  for (const group of groups.values()) {
    const first = group[0];
    if (!first.originState) return { error: `${first.authorName} está sem UF de postagem.` };
    let grams = 0;
    let widthCm = 11;
    let heightCm = 16;
    let depthCm = 2;
    for (const line of group) {
      const pack = lineWeight(line.item, line.quantity);
      grams += pack.grams;
      widthCm = Math.max(widthCm, pack.widthCm);
      heightCm = Math.max(heightCm, pack.heightCm);
      depthCm = Math.max(depthCm, pack.depthCm);
    }
    const quote = await quoteFreight({
      service: input.service,
      originZip: first.originZip,
      originState: first.originState,
      destinationZip,
      destinationState,
      grams,
      widthCm,
      heightCm,
      depthCm,
    });
    if (quote.cents == null) return { error: "A tabela de frete ainda não está cadastrada." };
    if (quote.source === "correios") freightSource = "correios";
    shipments.push({
      authorId: first.authorId,
      authorName: first.authorName,
      authorEmail: first.authorEmail,
      freightCents: quote.cents,
      service: input.service,
      source: quote.source,
    });
  }

  const shares = addSplits(priced.map((line) => line.split));
  const subtotalCents = priced.reduce((sum, line) => sum + line.unitCents * line.quantity, 0);
  const freightCents = shipments.reduce((sum, shipment) => sum + shipment.freightCents, 0);
  return {
    lines: priced,
    shipments,
    subtotalCents,
    freightCents,
    totalCents: subtotalCents + freightCents,
    shares,
    freightSource,
    service: input.service,
  };
}

function orderCode() {
  return `LB${randomBytes(4).toString("hex").toUpperCase()}`;
}

export type PricedCart = {
  lines: PricedLine[];
  shipments: PricedShipment[];
  subtotalCents: number;
  freightCents: number;
  totalCents: number;
  shares: { author: number; ajoia: number; ti: number; mkt: number };
  freightSource: "correios" | "tabela";
  service: FreightServiceName;
};

export function cartsByAuthor(cart: PricedCart) {
  const groups = new Map<string, PricedLine[]>();
  for (const line of cart.lines) {
    const key = line.authorId || "";
    const list = groups.get(key) || [];
    list.push(line);
    groups.set(key, list);
  }
  return [...groups.values()].map((lines) => {
    const authorId = lines[0].authorId || "";
    const shipments = cart.shipments.filter((shipment) => (shipment.authorId || "") === authorId);
    const shares = addSplits(lines.map((line) => line.split));
    const subtotalCents = lines.reduce((sum, line) => sum + line.unitCents * line.quantity, 0);
    const freightCents = shipments.reduce((sum, shipment) => sum + shipment.freightCents, 0);
    return {
      lines,
      shipments,
      subtotalCents,
      freightCents,
      totalCents: subtotalCents + freightCents,
      shares,
      freightSource: cart.freightSource,
      service: cart.service,
    } satisfies PricedCart;
  });
}

export async function createPendingOrder(input: {
  buyerName: string;
  buyerEmail: string;
  buyerPhone: string;
  addressLine: string;
  addressCity: string;
  addressState: string;
  addressZip: string;
  checkoutGroup?: string;
  cart: PricedCart;
}) {
  const cart = input.cart;
  for (let attempt = 0; attempt < 5; attempt += 1) {
    try {
      const order = await prisma.storeOrder.create({
        data: {
          code: orderCode(),
          buyerName: input.buyerName,
          buyerEmail: input.buyerEmail,
          buyerPhone: input.buyerPhone,
          addressLine: input.addressLine,
          addressCity: input.addressCity,
          addressState: input.addressState,
          addressZip: zipDigits(input.addressZip),
          subtotalCents: cart.subtotalCents,
          freightCents: cart.freightCents,
          freightService: cart.service as FreightService,
          totalCents: cart.totalCents,
          authorShareCents: cart.shares.author,
          ajoiaShareCents: cart.shares.ajoia,
          tiShareCents: cart.shares.ti,
          mktShareCents: cart.shares.mkt,
          checkoutGroup: input.checkoutGroup || "",
          lines: {
            create: cart.lines.map((line) => ({
              itemId: line.item.id,
              name: line.item.name,
              unitCents: line.unitCents,
              quantity: line.quantity,
              format: line.format,
              authorId: line.authorId,
              authorName: line.authorName,
              authorShareCents: line.split.author,
              ajoiaShareCents: line.split.ajoia,
              tiShareCents: line.split.ti,
              mktShareCents: line.split.mkt,
              downloadToken: line.format === "DIGITAL" ? randomBytes(18).toString("hex") : null,
            })),
          },
          shipments: {
            create: cart.shipments.map((shipment) => ({
              authorId: shipment.authorId,
              authorName: shipment.authorName,
              authorEmail: shipment.authorEmail,
              freightCents: shipment.freightCents,
              service: shipment.service,
            })),
          },
        },
      });
      return { order };
    } catch (error) {
      const code = typeof error === "object" && error && "code" in error ? String(error.code) : "";
      if (code !== "P2002") throw error;
    }
  }
  return { error: "Não foi possível abrir o pedido. Tente de novo." };
}
