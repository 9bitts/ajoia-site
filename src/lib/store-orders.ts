import type { Prisma } from "@prisma/client";
import { prisma } from "@/lib/db";
import { refreshOrderFulfillment } from "@/lib/store-fulfillment";

async function takePhysicalStock(tx: Prisma.TransactionClient, itemId: string, quantity: number, restore: boolean) {
  const item = await tx.storeItem.findUnique({
    where: { id: itemId },
    include: { comboParts: true },
  });
  if (!item) return;
  const targets = item.isCombo
    ? item.comboParts.map((part) => ({ id: part.itemId, quantity: part.quantity * quantity }))
    : [{ id: item.id, quantity }];
  for (const target of targets) {
    const updated = await tx.storeItem.update({
      where: { id: target.id },
      data: { stock: restore ? { increment: target.quantity } : { decrement: target.quantity } },
    });
    if (!restore && updated.stock < 0) throw new Error("estoque");
  }
}

/**
 * Única rotina que marca um pedido como pago e baixa o estoque.
 * A fase de pagamento chama isto depois de conferir a assinatura do Mercado Pago.
 * A volta do navegador não passa por aqui.
 */
export async function settlePaidOrder(orderId: string, paymentId?: string) {
  const settled = await prisma.$transaction(async (tx) => {
    const order = await tx.storeOrder.findUnique({
      where: { id: orderId },
      include: { lines: true },
    });
    if (!order) return null;
    if (order.status === "PAGO" || order.status === "ENVIADO" || order.status === "ENTREGUE") {
      if (paymentId && !order.mpPaymentId) {
        await tx.storeOrder.update({ where: { id: order.id }, data: { mpPaymentId: paymentId } });
      }
      return { order, justPaid: false };
    }
    if (order.status !== "AGUARDANDO_PAGAMENTO") return { order, justPaid: false };

    for (const line of order.lines) {
      if (!line.itemId || line.format !== "IMPRESSO") continue;
      await takePhysicalStock(tx, line.itemId, line.quantity, false);
    }

    const updated = await tx.storeOrder.update({
      where: { id: order.id },
      data: {
        status: "PAGO",
        paidAt: new Date(),
        ...(paymentId ? { mpPaymentId: paymentId } : {}),
      },
    });
    return { order: updated, justPaid: true };
  });

  if (settled?.justPaid) {
    const order = await refreshOrderFulfillment(settled.order.id);
    return { order: order || settled.order, justPaid: true };
  }
  return settled;
}

/** Devolução de estoque quando um pedido já pago é cancelado. */
export async function restoreCancelledOrder(orderId: string) {
  return prisma.$transaction(async (tx) => {
    const order = await tx.storeOrder.findUnique({
      where: { id: orderId },
      include: { lines: true },
    });
    if (!order || order.status === "CANCELADO") return order;
    if (order.status === "ENVIADO" || order.status === "ENTREGUE") return order;
    if (order.status === "PAGO") {
      for (const line of order.lines) {
        if (!line.itemId || line.format !== "IMPRESSO") continue;
        await takePhysicalStock(tx, line.itemId, line.quantity, true);
      }
    }
    return tx.storeOrder.update({
      where: { id: order.id },
      data: { status: "CANCELADO" },
    });
  });
}
