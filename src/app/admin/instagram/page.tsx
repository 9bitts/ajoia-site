import { redirect } from "next/navigation";
import { auth } from "@/auth";
import { InstagramDesk } from "@/components/admin/InstagramDesk";
import { listInstagramDeskArticles } from "@/lib/instagram-desk";
import { publicConnections } from "@/lib/social/accounts";

export const dynamic = "force-dynamic";

export default async function InstagramAdminPage() {
  const session = await auth();
  if (!session?.user) return null;
  if (session.user.role !== "ADMIN") redirect("/admin");

  const [items, connections] = await Promise.all([
    listInstagramDeskArticles(),
    publicConnections(),
  ]);

  return (
    <div>
      <p className="text-[11px] uppercase tracking-[0.22em] text-mist-dim">Acervo</p>
      <h1 className="mt-2 font-display text-4xl text-white">Instagram</h1>
      <p className="mt-3 max-w-2xl text-sm leading-relaxed text-mist-muted">
        Matérias publicadas a partir de 22 de dezembro de 2026. Cada uma sai com a arte 4:5, o título
        e o colunista na foto. A chamada pede para abrir o site no bio, em @ajoiabr, e ler a matéria
        na íntegra.
      </p>
      <InstagramDesk
        items={items}
        connected={Boolean(connections.INSTAGRAM)}
        accountName={connections.INSTAGRAM?.name || null}
      />
    </div>
  );
}
