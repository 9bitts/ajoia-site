import Link from "next/link";
import { notFound } from "next/navigation";
import { OrderDesk } from "@/components/admin/OrderDesk";
import { StoreAdminNav } from "@/components/admin/StoreAdminNav";
import { auth } from "@/auth";
import { prisma } from "@/lib/db";
import { requireStorePage } from "@/lib/store-access";
import { formatCents, formatLabel, orderStatusLabel } from "@/lib/store-format";
import { authorSettlement } from "@/lib/store-split";

export const dynamic = "force-dynamic";

type Props = { params: Promise<{ id: string }> };

export default async function PedidoAdminPage({ params }: Props) {
  const session = await requireStorePage();
  const { id } = await params;
  const order = await prisma.storeOrder.findUnique({
    where: { id },
    include: { lines: true, shipments: true },
  });
  if (!order) notFound();
  const settlement = authorSettlement({
    goodsCents: order.subtotalCents,
    authorKeepCents: order.authorShareCents,
    freightCents: order.freightCents,
  });
  const current = await auth();
  const isAdmin = current?.user?.role === "ADMIN" || session.user.role === "ADMIN";

  return (
    <div>
      <p className="text-[11px] uppercase tracking-[0.22em] text-mist-dim">Livraria</p>
      <h1 className="mt-2 font-display text-4xl text-white">{order.code}</h1>
      <p className="mt-3 text-sm text-mist-muted">{orderStatusLabel[order.status]}</p>
      <StoreAdminNav />

      <div className="mt-8 grid gap-8 lg:grid-cols-2">
        <section>
          <h2 className="text-[11px] uppercase tracking-[0.16em] text-mist-dim">Comprador</h2>
          <p className="mt-2 text-white">{order.buyerName}</p>
          <p className="text-sm text-mist-muted">{order.buyerEmail}</p>
          {order.buyerPhone && <p className="text-sm text-mist-muted">{order.buyerPhone}</p>}
          <p className="mt-3 text-sm text-mist-muted">
            {order.addressLine}
            <br />
            {order.addressZip} {order.addressCity}/{order.addressState}
          </p>
        </section>
        <section>
          <h2 className="text-[11px] uppercase tracking-[0.16em] text-mist-dim">Repasse</h2>
          <ul className="mt-2 space-y-1 text-sm text-mist-muted">
            <li className="text-white">Entrou na conta do associado: {formatCents(settlement.receivedCents)}</li>
            <li>Pedir que enviem à Ajoia: {formatCents(settlement.dueCents)}</li>
            <li>Permanecem com eles, 60% da obra: {formatCents(settlement.keepCents)}</li>
            <li>Desse envio, Ajoia 20%: {formatCents(order.ajoiaShareCents)}</li>
            <li>TI, 15%: {formatCents(order.tiShareCents)}</li>
            <li>Marketing, 5%: {formatCents(order.mktShareCents)}</li>
            <li>Frete dos Correios: {formatCents(order.freightCents)}</li>
            <li>Total pago pelo comprador: {formatCents(order.totalCents)}</li>
          </ul>
          <Link href={`/livraria/pedido/${order.code}/recibo`} className="mt-4 inline-flex text-sm text-white">
            Abrir recibo
          </Link>
        </section>
      </div>

      <ul className="mt-8 divide-y divide-white/10 border-y border-white/10 text-sm">
        {order.lines.map((line) => (
          <li key={line.id} className="flex justify-between gap-4 py-3">
            <span>
              {line.quantity}× {line.name}
              <span className="block text-xs text-mist-dim">
                {formatLabel[line.format]} · {line.authorName} · recebe {formatCents(line.unitCents * line.quantity)} · fica com {formatCents(line.authorShareCents)}
              </span>
            </span>
            <span>{formatCents(line.unitCents * line.quantity)}</span>
          </li>
        ))}
      </ul>

      <OrderDesk
        orderId={order.id}
        isAdmin={isAdmin}
        status={order.status}
        shipments={order.shipments.map((shipment) => ({
          id: shipment.id,
          authorName: shipment.authorName,
          freightCents: shipment.freightCents,
          service: shipment.service,
          status: shipment.status,
          trackingCode: shipment.trackingCode,
        }))}
      />
    </div>
  );
}
