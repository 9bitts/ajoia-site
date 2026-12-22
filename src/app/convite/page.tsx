import type { Metadata } from "next";
import { AssociateInviteForm } from "@/components/AssociateInviteForm";

export const metadata: Metadata = {
  title: "Cadastro de associado",
  robots: { index: false, follow: false },
};

export default function AssociateSignupPage() {
  return (
    <div className="associate-invite mx-auto px-5 py-12 md:py-16">
      <p className="text-[11px] uppercase tracking-[0.22em] text-mist-dim">AJOIA Brasil</p>
      <h1 className="mt-2 font-display text-4xl text-white md:text-5xl">Cadastro de associado</h1>
      <p className="mt-5 max-w-2xl text-base leading-relaxed text-mist-muted">
        Este formulário registra o associado na associação: ficha interna e carteira. A página de
        colunista, quando existir, é um cadastro à parte.
      </p>
      <div className="mt-8">
        <AssociateInviteForm />
      </div>
    </div>
  );
}
