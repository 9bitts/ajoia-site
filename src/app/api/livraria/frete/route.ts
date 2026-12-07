import { NextResponse } from "next/server";
import { recordAudit } from "@/lib/audit";
import { prisma } from "@/lib/db";
import { clientIp, isRateLimited } from "@/lib/rate-limit";
import { rejectCrossOrigin } from "@/lib/same-origin";
import { requireStoreStaff } from "@/lib/store-access";
import { priceCart, type RequestedLine } from "@/lib/store-checkout";
import { ensureBookstore } from "@/lib/store-defaults";
import { zipDigits } from "@/lib/store-freight";

function text(value: unknown, max: number) {
  return String(value ?? "")
    .replace(/\u0000/g, "")
    .trim()
    .slice(0, max);
}

function cents(value: unknown) {
  const n = Math.round(Number(value));
  if (!Number.isInteger(n) || n < 0 || n > 1_000_000) return null;
  return n;
}

function linesOf(value: unknown): RequestedLine[] {
  if (!Array.isArray(value)) return [];
  const lines: RequestedLine[] = [];
  for (const entry of value) {
    if (!entry || typeof entry !== "object") continue;
    const slug = text((entry as { slug?: unknown }).slug, 80);
    const quantity = Math.floor(Number((entry as { quantity?: unknown }).quantity) || 0);
    const format = (entry as { format?: unknown }).format === "DIGITAL" ? "DIGITAL" : "IMPRESSO";
    if (slug && quantity > 0) lines.push({ slug, quantity, format });
  }
  return lines.slice(0, 30);
}

export async function POST(req: Request) {
  const ip = clientIp(req);
  if (await isRateLimited(`store-freight:${ip}`, 40, 10 * 60 * 1000)) {
    return NextResponse.json({ error: "Muitas cotações. Tente de novo em instantes." }, { status: 429 });
  }
  const body = (await req.json().catch(() => null)) as Record<string, unknown> | null;
  const lines = linesOf(body?.lines);
  const service = body?.service === "SEDEX" ? "SEDEX" : "PAC";
  if (!lines.length) return NextResponse.json({ error: "A sacola está vazia." }, { status: 400 });

  const zip = String(body?.zip || "");
  let state = String(body?.state || "");
  let address: { city: string; state: string; line: string } | null = null;
  const digits = zip.replace(/\D/g, "");
  if (digits.length === 8) {
    const via = await fetch(`https://viacep.com.br/ws/${digits}/json/`, { cache: "no-store" }).catch(() => null);
    const json = (await via?.json().catch(() => null)) as {
      erro?: boolean;
      localidade?: string;
      uf?: string;
      logradouro?: string;
      bairro?: string;
    } | null;
    if (json && !json.erro && json.uf) {
      address = {
        city: json.localidade || "",
        state: json.uf,
        line: [json.logradouro, json.bairro].filter(Boolean).join(", "),
      };
      if (state.trim().length !== 2) state = json.uf;
    }
  }

  const priced = await priceCart({
    lines,
    destinationZip: zip,
    destinationState: state,
    service,
  });
  if ("error" in priced) return NextResponse.json({ error: priced.error }, { status: 400 });
  return NextResponse.json({
    subtotalCents: priced.subtotalCents,
    freightCents: priced.freightCents,
    totalCents: priced.totalCents,
    source: priced.freightSource,
    service: priced.service,
    address,
    shipments: priced.shipments.map((shipment) => ({
      authorName: shipment.authorName,
      freightCents: shipment.freightCents,
      service: shipment.service,
    })),
  });
}

export async function GET() {
  const { error } = await requireStoreStaff();
  if (error) return error;
  await ensureBookstore();
  const [settings, bands] = await Promise.all([
    prisma.storeSettings.findUnique({ where: { id: "livraria" } }),
    prisma.storeFreightBand.findMany({ orderBy: [{ service: "asc" }, { maxGrams: "asc" }] }),
  ]);
  return NextResponse.json({ settings, bands });
}

export async function PATCH(req: Request) {
  const origin = rejectCrossOrigin(req);
  if (origin) return origin;
  const { session, error } = await requireStoreStaff();
  if (error || !session) return error;
  const body = (await req.json().catch(() => null)) as Record<string, unknown> | null;
  if (!body) return NextResponse.json({ error: "Dados inválidos." }, { status: 400 });

  const originZip = zipDigits(text(body.originZip, 12));
  if (originZip && originZip.length !== 8) {
    return NextResponse.json({ error: "O CEP de origem precisa ter 8 dígitos." }, { status: 400 });
  }
  const originState = text(body.originState, 2).toUpperCase();
  if (originState.length !== 2) return NextResponse.json({ error: "Informe a UF de origem." }, { status: 400 });
  const discount = Math.round(Number(body.freightDiscountPercent));
  if (!Number.isInteger(discount) || discount < 0 || discount > 40) {
    return NextResponse.json({ error: "O desconto dos Correios fica entre 0% e 40%." }, { status: 400 });
  }

  const bands: Array<{ service: "PAC" | "SEDEX"; maxGrams: number; sameStateCents: number; otherStateCents: number }> = [];
  if (Array.isArray(body.bands)) {
    for (const band of body.bands) {
      if (!band || typeof band !== "object") continue;
      const service = (band as { service?: unknown }).service === "SEDEX" ? "SEDEX" : "PAC";
      const maxGrams = cents((band as { maxGrams?: unknown }).maxGrams);
      const sameStateCents = cents((band as { sameStateCents?: unknown }).sameStateCents);
      const otherStateCents = cents((band as { otherStateCents?: unknown }).otherStateCents);
      if (maxGrams == null || sameStateCents == null || otherStateCents == null || maxGrams < 1) {
        return NextResponse.json({ error: "Faixa de frete inválida." }, { status: 400 });
      }
      bands.push({ service, maxGrams, sameStateCents, otherStateCents });
    }
  }
  if (!bands.length) return NextResponse.json({ error: "A tabela de frete precisa de ao menos uma faixa." }, { status: 400 });

  await prisma.$transaction([
    prisma.storeSettings.upsert({
      where: { id: "livraria" },
      update: { originZip, originState, freightDiscountPercent: discount },
      create: { id: "livraria", originZip, originState, freightDiscountPercent: discount },
    }),
    prisma.storeFreightBand.deleteMany(),
    prisma.storeFreightBand.createMany({ data: bands }),
  ]);

  await recordAudit({
    action: "store.freight.update",
    actorId: session.user.id,
    actorEmail: session.user.email,
    targetType: "storeSettings",
    targetId: "livraria",
    detail: `desconto ${discount}%`,
    ip: clientIp(req),
  });
  return NextResponse.json({ ok: true });
}
