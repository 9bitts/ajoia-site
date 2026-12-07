import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { siteConfig } from "@/data/site";
import { prisma } from "@/lib/db";
import { formatCents } from "@/lib/store-format";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Recibo",
  robots: { index: false, follow: false },
};

type Props = { params: Promise<{ codigo: string }> };

export default async function ReciboPage({ params }: Props) {
  const { codigo } = await params;
  const order = await prisma.storeOrder.findUnique({
    where: { code: codigo },
    include: { lines: true },
  });
  if (!order) notFound();
  const ajoiaBase = order.ajoiaShareCents + order.tiShareCents + order.mktShareCents + order.freightCents;

  return (
    <div className="mx-auto max-w-content px-4 py-10 sm:px-5 md:py-14">
      <p className="kicker">Livraria</p>
      <h1 className="mt-2 font-display text-4xl text-[var(--text)]">Recibo {order.code}</h1>
      <p className="mt-4 max-w-2xl text-sm leading-relaxed text-mist-muted">
        O comprador pagou na conta Mercado Pago da {siteConfig.name}. Este demonstrativo não substitui a nota fiscal. A Ajoia emite a nota de 40% da obra mais o frete. O associado emite o recibo da venda.
      </p>

      <section className="mt-10 max-w-xl border border-[var(--line)] p-6">
        <h2 className="text-[11px] uppercase tracking-[0.16em] text-mist-dim">Venda</h2>
        <p className="mt-3 text-sm">
          {order.buyerName}
          <br />
          {order.buyerEmail}
          <br />
          {order.addressLine} — {order.addressZip} {order.addressCity}/{order.addressState}
        </p>
        <ul className="mt-4 space-y-2 text-sm">
          {order.lines.map((line) => (
            <li key={line.id} className="flex justify-between gap-4">
              <span>
                {line.quantity}× {line.name} ({line.format === "DIGITAL" ? "digital" : "impresso"})
                <span className="block text-xs text-mist-dim">{line.authorName}</span>
              </span>
              <span>{formatCents(line.unitCents * line.quantity)}</span>
            </li>
          ))}
        </ul>
        <p className="mt-4 text-sm">Frete {formatCents(order.freightCents)}</p>
        <p className="mt-1 text-sm text-[var(--text)]">Total {formatCents(order.totalCents)}</p>
      </section>

      <section className="mt-6 max-w-xl border border-[var(--line)] p-6">
        <h2 className="text-[11px] uppercase tracking-[0.16em] text-mist-dim">Repasse</h2>
        <ul className="mt-4 space-y-2 text-sm">
          <li className="flex justify-between gap-4">
            <span>Associados (60% da obra)</span>
            <span>{formatCents(order.authorShareCents)}</span>
          </li>
          <li className="flex justify-between gap-4">
            <span>Ajoia (20%)</span>
            <span>{formatCents(order.ajoiaShareCents)}</span>
          </li>
          <li className="flex justify-between gap-4">
            <span>TI (15%)</span>
            <span>{formatCents(order.tiShareCents)}</span>
          </li>
          <li className="flex justify-between gap-4">
            <span>Marketing (5%)</span>
            <span>{formatCents(order.mktShareCents)}</span>
          </li>
          <li className="flex justify-between gap-4">
            <span>Base da nota da Ajoia (40% da obra + frete)</span>
            <span>{formatCents(ajoiaBase)}</span>
          </li>
        </ul>
      </section>

      <Link href={`/livraria/pedido/${order.code}`} className="mt-8 inline-flex text-sm text-[var(--text)]">
        Voltar ao pedido
      </Link>
    </div>
  );
}
