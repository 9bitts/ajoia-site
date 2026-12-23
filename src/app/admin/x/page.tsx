import { redirect } from "next/navigation";
import { auth } from "@/auth";
import { XDesk } from "@/components/admin/XDesk";
import { publicConnections } from "@/lib/social/accounts";
import { listXDeskArticles } from "@/lib/x-desk";

export const dynamic = "force-dynamic";

export default async function XAdminPage() {
  const session = await auth();
  if (!session?.user) return null;
  if (session.user.role !== "ADMIN") redirect("/admin");

  const [items, connections] = await Promise.all([listXDeskArticles(), publicConnections()]);

  return (
    <div>
      <p className="text-[11px] uppercase tracking-[0.22em] text-mist-dim">Acervo</p>
      <h1 className="mt-2 font-display text-4xl text-white">X</h1>
      <p className="mt-3 max-w-2xl text-sm leading-relaxed text-mist-muted">
        Matérias publicadas a partir de 22 de dezembro de 2026. Cada uma sai com a arte 16:9, o
        título e o colunista na foto. A chamada leva o link para ler a matéria na íntegra.
      </p>
      <p className="mt-3 max-w-2xl text-sm leading-relaxed text-mist-muted">
        Para postar com a imagem, o X precisa estar conectado em Redes com a permissão de mídia. Se
        a conta já estava ligada antes desta sessão, desconecte e conecte de novo.
      </p>
      <XDesk
        items={items}
        connected={Boolean(connections.X)}
        accountName={connections.X?.name || null}
      />
    </div>
  );
}
