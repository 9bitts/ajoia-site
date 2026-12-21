import { prisma } from "@/lib/db";

const authors = [
  { slug: "adriana-garcia", name: "Adriana Garcia", state: "AP" },
  {
    slug: "alexandre-siqueira",
    name: "Alexandre Siqueira",
    state: "MG",
    email: "alexandre.siqueira@ajoiabrasil.com.br",
  },
  { slug: "ana-paula-rocha", name: "Ana Paula Rocha", state: "SP" },
  { slug: "antonio-fernando-pinheiro-pedro", name: "Antônio Fernando Pinheiro Pedro", state: "SP" },
  { slug: "dan-berg", name: "Dan Berg", state: "SP", email: "dan.berg@ajoiabrasil.com.br" },
  { slug: "jorge-bessa", name: "Jorge Bessa", state: "DF" },
  { slug: "lena-brandao", name: "Lena Brandão", state: "MG" },
  { slug: "luis-goes", name: "Luis Góes", state: "MG" },
  { slug: "professor-borto", name: "Professor Borto", state: "RS" },
  { slug: "ray-cunha", name: "Ray Cunha", state: "DF" },
] as const;

const bands: Array<{ service: "PAC" | "SEDEX"; maxGrams: number; sameStateCents: number; otherStateCents: number }> = [
  { service: "PAC", maxGrams: 300, sameStateCents: 2490, otherStateCents: 3290 },
  { service: "PAC", maxGrams: 500, sameStateCents: 2790, otherStateCents: 3690 },
  { service: "PAC", maxGrams: 1000, sameStateCents: 3290, otherStateCents: 4490 },
  { service: "PAC", maxGrams: 2000, sameStateCents: 3990, otherStateCents: 5490 },
  { service: "PAC", maxGrams: 3000, sameStateCents: 4790, otherStateCents: 6490 },
  { service: "PAC", maxGrams: 5000, sameStateCents: 5990, otherStateCents: 7990 },
  { service: "PAC", maxGrams: 10000, sameStateCents: 8990, otherStateCents: 11990 },
  { service: "SEDEX", maxGrams: 300, sameStateCents: 3990, otherStateCents: 5290 },
  { service: "SEDEX", maxGrams: 500, sameStateCents: 4490, otherStateCents: 5990 },
  { service: "SEDEX", maxGrams: 1000, sameStateCents: 5290, otherStateCents: 7290 },
  { service: "SEDEX", maxGrams: 2000, sameStateCents: 6490, otherStateCents: 8990 },
  { service: "SEDEX", maxGrams: 3000, sameStateCents: 7790, otherStateCents: 10490 },
  { service: "SEDEX", maxGrams: 5000, sameStateCents: 9690, otherStateCents: 12990 },
  { service: "SEDEX", maxGrams: 10000, sameStateCents: 14490, otherStateCents: 18990 },
];

let pending: Promise<void> | null = null;

export function ensureBookstore() {
  if (!pending) {
    pending = fillBookstore().catch((error) => {
      pending = null;
      throw error;
    });
  }
  return pending;
}

async function fillBookstore() {
  await prisma.storeSettings.upsert({
    where: { id: "livraria" },
    update: {},
    create: { id: "livraria", originState: "MG" },
  });

  const bandCount = await prisma.storeFreightBand.count();
  if (bandCount === 0) {
    await prisma.storeFreightBand.createMany({ data: bands });
  }

  for (const author of authors) {
    const existing = await prisma.storeAuthor.findUnique({ where: { slug: author.slug }, select: { id: true } });
    if (existing) continue;
    await prisma.storeAuthor.create({
      data: {
        slug: author.slug,
        name: author.name,
        state: author.state,
        email: "email" in author ? author.email : "",
        notes: "Associado da minuta de 3 de dezembro de 2026. A obra só vai à vitrine depois dos dados pedidos.",
      },
    });
  }
}
