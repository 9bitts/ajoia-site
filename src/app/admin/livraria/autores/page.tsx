import { AuthorDesk } from "@/components/admin/AuthorDesk";
import { StoreAdminNav } from "@/components/admin/StoreAdminNav";
import { prisma } from "@/lib/db";
import { requireStorePage } from "@/lib/store-access";
import { ensureBookstore } from "@/lib/store-defaults";

export const dynamic = "force-dynamic";

const mpNotice: Record<string, string> = {
  ligado: "A conta Mercado Pago ficou ligada. A venda do livro desse associado entra nela.",
  recusado: "A autorização não foi concluída.",
  expirado: "O pedido de ligação expirou. Clique em Ligar de novo.",
  teste: "Essa foi a conta de teste. Entre com a conta de produção e ligue de novo.",
  "sem-chave": "Falta o Client ID e o Client Secret da aplicação Marketplace nas variáveis do site.",
  erro: "O Mercado Pago não concluiu a ligação.",
};

export default async function AutoresPage({ searchParams }: { searchParams: Promise<{ mp?: string }> }) {
  await requireStorePage();
  await ensureBookstore();
  const notice = mpNotice[(await searchParams).mp || ""] || "";
  const authors = await prisma.storeAuthor.findMany({
    orderBy: { name: "asc" },
    select: {
      id: true,
      name: true,
      state: true,
      email: true,
      phone: true,
      originZip: true,
      mercadoPagoCollectorId: true,
      notes: true,
      active: true,
      mpTokenExpiresAt: true,
    },
  });

  return (
    <div>
      <p className="text-[11px] uppercase tracking-[0.22em] text-mist-dim">Livraria</p>
      <h1 className="mt-2 font-display text-4xl text-white">Associados</h1>
      <p className="mt-3 max-w-2xl text-sm leading-relaxed text-mist-muted">
        A lista da minuta de 3 de dezembro de 2026 já está aqui. A obra só vai à vitrine depois que o associado entregar título, ficha, capa, contracapa, sinopse e preço. Para o valor do livro cair na conta dele, abra Ligar Mercado Pago com o associado: ele entra na própria conta e autoriza a livraria.
      </p>
      <StoreAdminNav />
      {notice && <p className="mt-6 text-sm text-white">{notice}</p>}
      <AuthorDesk
        authors={authors.map(({ mpTokenExpiresAt, ...author }) => ({
          ...author,
          mercadoPagoConnected: Boolean(mpTokenExpiresAt),
        }))}
      />
    </div>
  );
}
