import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { prisma } from "@/lib/db";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Associado",
  robots: { index: false, follow: false },
};

export default async function AssociateQrPage({ params }: { params: Promise<{ chave: string }> }) {
  const { chave } = await params;
  const key = decodeURIComponent(chave).trim();
  if (!key) notFound();

  const person = await prisma.associateApplication.findFirst({
    where: {
      status: "RECEIVED",
      cancelled: false,
      OR: [{ registrationNumber: key }, { id: key }],
    },
    select: { fullName: true, professionalName: true, deceased: true },
  });
  if (!person) notFound();

  return (
    <div className="mx-auto max-w-xl px-5 py-16">
      <p className="text-[11px] uppercase tracking-[0.22em] text-mist-dim">AJOIA Brasil</p>
      <h1 className="mt-2 font-display text-4xl text-white">Associado</h1>
      <dl className="mt-8 space-y-4">
        <div>
          <dt className="text-[11px] uppercase tracking-[0.14em] text-mist-dim">Nome completo</dt>
          <dd className="mt-1 text-lg text-white">{person.fullName}</dd>
        </div>
        <div>
          <dt className="text-[11px] uppercase tracking-[0.14em] text-mist-dim">Nome de jornalista</dt>
          <dd className="mt-1 text-lg text-white">{person.professionalName}</dd>
        </div>
      </dl>
      {person.deceased ? <p className="mt-6 text-sm text-mist-muted">Falecido.</p> : null}
    </div>
  );
}
