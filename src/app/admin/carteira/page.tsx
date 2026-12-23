import { redirect } from "next/navigation";
import { auth } from "@/auth";
import { AssociateCardList } from "@/components/admin/AssociateOpenLists";

export const dynamic = "force-dynamic";

export default async function AssociateCardPage() {
  const session = await auth();
  if (!session?.user) return null;
  if (session.user.role !== "ADMIN") redirect("/admin");

  return (
    <div>
      <p className="text-[11px] uppercase tracking-[0.22em] text-mist-dim">Associação</p>
      <h1 className="mt-2 font-display text-4xl text-white">Para Carteira</h1>
      <p className="mt-3 max-w-2xl text-sm leading-relaxed text-mist-muted">
        Dados da carteira de cada associado recebido. Qualquer admin vê esta lista, sem a senha das fichas.
        Quando a ficha está completa, a carteirinha pode ser baixada para a gráfica, com frente, verso e marcas de corte.
        O que falta aparece em vermelho e pode ser preenchido aqui.
      </p>
      <div className="mt-8">
        <AssociateCardList />
      </div>
    </div>
  );
}
