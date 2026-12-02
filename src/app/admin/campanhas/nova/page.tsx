import { redirect } from "next/navigation";
import { CampaignComposer } from "@/components/admin/CampaignComposer";
import { auth } from "@/auth";

export const dynamic = "force-dynamic";

export default async function NewCampaignPage() {
  const session = await auth();
  if (!session?.user) return null;
  if (session.user.role !== "ADMIN") redirect("/admin");

  return (
    <div>
      <p className="text-[11px] uppercase tracking-[0.22em] text-mist-dim">Administração</p>
      <h1 className="mt-2 font-display text-4xl text-white">Nova campanha</h1>
      <p className="mt-3 max-w-2xl text-sm leading-relaxed text-mist-muted">
        Escreva a carta, mande um teste para a sua caixa e só então monte a lista. O envio sai em lotes, dentro do horário, e para se a taxa de falha subir.
      </p>
      <CampaignComposer />
    </div>
  );
}
