import { NextResponse } from "next/server";
import { auth } from "@/auth";
import { recordAudit } from "@/lib/audit";
import { prisma } from "@/lib/db";
import { clientIp } from "@/lib/rate-limit";
import { rejectCrossOrigin } from "@/lib/same-origin";
import { notifyPaidOrder } from "@/lib/store-notify";
import { settlePaidOrder } from "@/lib/store-orders";

type Params = { params: Promise<{ id: string }> };

export async function POST(req: Request, { params }: Params) {
  const origin = rejectCrossOrigin(req);
  if (origin) return origin;
  const session = await auth();
  if (!session?.user || session.user.role !== "ADMIN") {
    return NextResponse.json({ error: "Só um administrador registra pagamento manual." }, { status: 403 });
  }
  const { id } = await params;
  const order = await prisma.storeOrder.findUnique({ where: { id }, select: { id: true, code: true, status: true } });
  if (!order) return NextResponse.json({ error: "Pedido não encontrado." }, { status: 404 });
  try {
    const settled = await settlePaidOrder(order.id, "manual");
    if (settled?.justPaid) await notifyPaidOrder(order.id);
  } catch (error) {
    if (error instanceof Error && error.message === "estoque") {
      return NextResponse.json({ error: "Estoque insuficiente para confirmar este pedido." }, { status: 409 });
    }
    throw error;
  }
  await recordAudit({
    action: "store.order.paid",
    actorId: session.user.id,
    actorEmail: session.user.email,
    targetType: "storeOrder",
    targetId: order.id,
    detail: `${order.code} · pagamento manual`,
    ip: clientIp(req),
  });
  return NextResponse.json({ ok: true });
}
