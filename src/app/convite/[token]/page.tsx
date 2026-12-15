import type { Metadata } from "next";
import { AssociateInviteForm } from "@/components/AssociateInviteForm";
import { ASSOCIATE_CLOSED_MESSAGE, inviteIsOpen } from "@/lib/associate";
import { prisma } from "@/lib/db";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Cadastro de associado",
  robots: { index: false, follow: false },
};

export default async function AssociateInvitePage({
  params,
}: {
  params: Promise<{ token: string }>;
}) {
  const { token } = await params;
  const invite = await prisma.associateInvite.findUnique({ where: { token } });
  const open = Boolean(invite && inviteIsOpen(invite));

  return (
    <div className="mx-auto max-w-3xl px-5 py-12 md:py-16">
      <p className="text-[11px] uppercase tracking-[0.22em] text-mist-dim">AJOIA Brasil</p>
      <h1 className="mt-2 font-display text-4xl text-white md:text-5xl">Cadastro de associado</h1>
      <p className="mt-5 max-w-2xl text-base leading-relaxed text-mist-muted">
        Este formulário registra o associado na associação: ficha interna e carteira. A página de
        colunista, quando existir, é um cadastro à parte.
      </p>
      <div className="mt-8">
        {open ? (
          <AssociateInviteForm token={token} />
        ) : (
          <p className="border border-white/10 bg-ink-elevated/40 p-6 text-sm leading-relaxed text-mist-muted">
            {ASSOCIATE_CLOSED_MESSAGE}
          </p>
        )}
      </div>
    </div>
  );
}
