import { FreightDesk } from "@/components/admin/FreightDesk";
import { StoreAdminNav } from "@/components/admin/StoreAdminNav";
import { prisma } from "@/lib/db";
import { requireStorePage } from "@/lib/store-access";
import { ensureBookstore } from "@/lib/store-defaults";

export const dynamic = "force-dynamic";

export default async function FretePage() {
  await requireStorePage();
  await ensureBookstore();
  const [settings, bands] = await Promise.all([
    prisma.storeSettings.findUnique({ where: { id: "livraria" } }),
    prisma.storeFreightBand.findMany({ orderBy: [{ service: "asc" }, { maxGrams: "asc" }] }),
  ]);

  return (
    <div>
      <p className="text-[11px] uppercase tracking-[0.22em] text-mist-dim">Livraria</p>
      <h1 className="mt-2 font-display text-4xl text-white">Frete</h1>
      <p className="mt-3 max-w-2xl text-sm leading-relaxed text-mist-muted">
        O comprador paga o frete junto com a obra. Com usuário, código e cartão dos Correios nas credenciais, a cotação passa a vir do contrato. Sem isso, vale a tabela abaixo.
      </p>
      <StoreAdminNav />
      <FreightDesk
        originZip={settings?.originZip || ""}
        originState={settings?.originState || "MG"}
        discount={settings?.freightDiscountPercent || 0}
        bands={bands.map((band) => ({
          service: band.service,
          maxGrams: band.maxGrams,
          sameStateCents: band.sameStateCents,
          otherStateCents: band.otherStateCents,
        }))}
      />
    </div>
  );
}
