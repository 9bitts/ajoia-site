import { AuthorDesk } from "@/components/admin/AuthorDesk";
import { StoreAdminNav } from "@/components/admin/StoreAdminNav";
import { prisma } from "@/lib/db";
import { requireStorePage } from "@/lib/store-access";
import { ensureBookstore } from "@/lib/store-defaults";

export const dynamic = "force-dynamic";

export default async function AutoresPage() {
  await requireStorePage();
  await ensureBookstore();
  const authors = await prisma.storeAuthor.findMany({ orderBy: { name: "asc" } });

  return (
    <div>
      <p className="text-[11px] uppercase tracking-[0.22em] text-mist-dim">Livraria</p>
      <h1 className="mt-2 font-display text-4xl text-white">Associados</h1>
      <p className="mt-3 max-w-2xl text-sm leading-relaxed text-mist-muted">
        A lista da minuta de 3 de dezembro de 2026 já está aqui. A obra só vai à vitrine depois que o associado entregar título, ficha, capa, contracapa, sinopse e preço. O e-mail recebe o aviso quando uma venda é paga.
      </p>
      <StoreAdminNav />
      <AuthorDesk authors={authors} />
    </div>
  );
}
