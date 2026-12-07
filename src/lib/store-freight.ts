import { prisma } from "@/lib/db";
import { ensureBookstore } from "@/lib/store-defaults";

export type FreightServiceName = "PAC" | "SEDEX";

const productCode: Record<FreightServiceName, string> = {
  PAC: process.env.CORREIOS_PAC || "03298",
  SEDEX: process.env.CORREIOS_SEDEX || "03220",
};

export function zipDigits(value: string) {
  return value.replace(/\D/g, "").slice(0, 8);
}

export function sameBrazilianState(origin: string, destination: string) {
  return origin.trim().toUpperCase() === destination.trim().toUpperCase() && origin.trim().length === 2;
}

function applyDiscount(cents: number, percent: number) {
  const discount = Math.min(40, Math.max(0, percent));
  return Math.round((cents * (100 - discount)) / 100);
}

export function packageWeightGrams(parts: Array<{ grams: number; widthCm: number; heightCm: number; depthCm: number; quantity: number }>) {
  let grams = 0;
  let width = 0;
  let height = 0;
  let depth = 0;
  for (const part of parts) {
    const qty = Math.max(1, part.quantity);
    grams += Math.max(0, part.grams) * qty;
    width = Math.max(width, part.widthCm);
    height = Math.max(height, part.heightCm);
    depth += Math.max(0, part.depthCm) * qty;
  }
  const volumetric = Math.round(((width * height * depth) / 6000) * 1000);
  return {
    grams: Math.max(grams, volumetric, 1),
    widthCm: Math.max(width, 11),
    heightCm: Math.max(height, 16),
    depthCm: Math.max(depth, 2),
  };
}

async function correiosToken() {
  const user = process.env.CORREIOS_USUARIO?.trim();
  const pass = (process.env.CORREIOS_CODIGO_ACESSO || process.env.CORREIOS_SENHA || "").trim();
  const card = process.env.CORREIOS_CARTAO?.trim();
  if (!user || !pass || !card) return null;
  const res = await fetch("https://api.correios.com.br/token/v1/autentica/cartaopostagem", {
    method: "POST",
    headers: {
      Authorization: `Basic ${Buffer.from(`${user}:${pass}`).toString("base64")}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({ numero: card }),
    cache: "no-store",
  });
  if (!res.ok) return null;
  const json = (await res.json()) as { token?: string };
  return json.token || null;
}

function parseBrazilianAmount(value: unknown) {
  const raw = String(value ?? "").trim();
  if (!raw) return null;
  const amount = Number(raw.replace(/\./g, "").replace(",", "."));
  if (!Number.isFinite(amount) || amount <= 0) return null;
  return Math.round(amount * 100);
}

async function correiosPrice(input: {
  service: FreightServiceName;
  originZip: string;
  destinationZip: string;
  grams: number;
  widthCm: number;
  heightCm: number;
  depthCm: number;
}) {
  const token = await correiosToken();
  if (!token) return null;
  const params = new URLSearchParams({
    cepOrigem: input.originZip,
    cepDestino: input.destinationZip,
    psObjeto: String(Math.min(30000, Math.max(1, input.grams))),
    tpObjeto: "2",
    comprimento: String(Math.min(100, input.depthCm)),
    largura: String(Math.min(100, input.widthCm)),
    altura: String(Math.min(100, input.heightCm)),
  });
  const res = await fetch(
    `https://api.correios.com.br/preco/v1/nacional/${productCode[input.service]}?${params}`,
    { headers: { Authorization: `Bearer ${token}` }, cache: "no-store" },
  );
  if (!res.ok) return null;
  const json = (await res.json()) as { pcFinal?: string; pcProduto?: string };
  return parseBrazilianAmount(json.pcFinal || json.pcProduto);
}

export async function quoteFreight(input: {
  service: FreightServiceName;
  originZip: string;
  originState: string;
  destinationZip: string;
  destinationState: string;
  grams: number;
  widthCm: number;
  heightCm: number;
  depthCm: number;
}) {
  await ensureBookstore();
  const settings = await prisma.storeSettings.findUnique({ where: { id: "livraria" } });
  const discount = settings?.freightDiscountPercent ?? 0;
  const official = await correiosPrice(input);
  if (official) {
    return { cents: official, source: "correios" as const, discountPercent: 0 };
  }

  const band = await prisma.storeFreightBand.findFirst({
    where: { service: input.service, maxGrams: { gte: input.grams } },
    orderBy: { maxGrams: "asc" },
  });
  const fallback = await prisma.storeFreightBand.findFirst({
    where: { service: input.service },
    orderBy: { maxGrams: "desc" },
  });
  const chosen = band || fallback;
  if (!chosen) return { cents: null as number | null, source: "tabela" as const, discountPercent: discount };

  const base = sameBrazilianState(input.originState, input.destinationState)
    ? chosen.sameStateCents
    : chosen.otherStateCents;
  return { cents: applyDiscount(base, discount), source: "tabela" as const, discountPercent: discount };
}
