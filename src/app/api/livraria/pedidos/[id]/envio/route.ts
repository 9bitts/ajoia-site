import { NextResponse } from "next/server";
import { recordAudit } from "@/lib/audit";
import { prisma } from "@/lib/db";
import { clientIp } from "@/lib/rate-limit";
import { rejectCrossOrigin } from "@/lib/same-origin";
import { requireStoreStaff } from "@/lib/store-access";
import { refreshOrderFulfillment } from "@/lib/store-fulfillment";

type Params = { params: Promise<{ id: string }> };

export async function POST(req: Request, { params }: Params) {
  const origin = rejectCrossOrigin(req);
  if (origin) return origin;
  const { session, error } = await requireStoreStaff();
  if (error || !session) return error;
  const { id } = await params;
  const body = (await req.json().catch(() => null)) as { shipmentId?: string; status?: string; trackingCode?: string } | null;
  const status = body?.status === "ENTREGUE" ? "ENTREGUE" : body?.status === "ENVIADO" ? "ENVIADO" : "";
  if (!body?.shipmentId || !status) return NextResponse.json({ error: "Informe o envio e a situação." }, { status: 400 });

  const shipment = await prisma.storeShipment.findFirst({
    where: { id: body.shipmentId, orderId: id },
    include: { order: { select: { status: true, code: true } } },
  });
  if (!shipment) return NextResponse.json({ error: "Envio não encontrado." }, { status: 404 });
  if (shipment.order.status === "AGUARDANDO_PAGAMENTO" || shipment.order.status === "CANCELADO") {
    return NextResponse.json({ error: "Este pedido ainda não está pago." }, { status: 400 });
  }
  const trackingCode = String(body.trackingCode || shipment.trackingCode).trim().slice(0, 40);
  if (status === "ENVIADO" && trackingCode.length < 8) {
    return NextResponse.json({ error: "Informe o código de rastreio dos Correios." }, { status: 400 });
  }

  await prisma.storeShipment.update({
    where: { id: shipment.id },
    data: {
      status,
      trackingCode,
      shippedAt: status === "ENVIADO" ? shipment.shippedAt || new Date() : shipment.shippedAt,
      deliveredAt: status === "ENTREGUE" ? new Date() : shipment.deliveredAt,
    },
  });
  await refreshOrderFulfillment(id);
  await recordAudit({
    action: "store.shipment.update",
    actorId: session.user.id,
    actorEmail: session.user.email,
    targetType: "storeOrder",
    targetId: id,
    detail: `${shipment.order.code} · ${status} · ${trackingCode}`,
    ip: clientIp(req),
  });
  return NextResponse.json({ ok: true });
}
