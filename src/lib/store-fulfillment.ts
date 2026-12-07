import { prisma } from "@/lib/db";

export async function refreshOrderFulfillment(orderId: string) {
  const order = await prisma.storeOrder.findUnique({
    where: { id: orderId },
    include: { shipments: true },
  });
  if (!order || order.status === "AGUARDANDO_PAGAMENTO" || order.status === "CANCELADO") return order;
  if (order.shipments.length === 0) {
    return prisma.storeOrder.update({
      where: { id: order.id },
      data: { status: "ENTREGUE" },
    });
  }
  const delivered = order.shipments.every((shipment) => shipment.status === "ENTREGUE");
  const shipped = order.shipments.every(
    (shipment) => shipment.status === "ENVIADO" || shipment.status === "ENTREGUE",
  );
  return prisma.storeOrder.update({
    where: { id: order.id },
    data: { status: delivered ? "ENTREGUE" : shipped ? "ENVIADO" : "PAGO" },
  });
}
