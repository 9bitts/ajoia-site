import { NextResponse } from "next/server";
import { auth } from "@/auth";
import { recordAudit } from "@/lib/audit";
import { prisma } from "@/lib/db";
import { clientIp } from "@/lib/rate-limit";
import { rejectCrossOrigin } from "@/lib/same-origin";
import { restoreCancelledOrder } from "@/lib/store-orders";

type Params = { params: Promise<{ id: string }> };

export async function POST(req: Request, { params }: Params) {
  const origin = rejectCrossOrigin(req);
  if (origin) return origin;
  const session = await auth();
  if (!session?.user || session.user.role !== "ADMIN") {
    return NextResponse.json({ error: "Só um administrador cancela pedido." }, { status: 403 });
  }
  const { id } = await params;
  const existing = await prisma.storeOrder.findUnique({ where: { id }, select: { id: true, code: true, status: true } });
  if (!existing) return NextResponse.json({ error: "Pedido não encontrado." }, { status: 404 });
  const order = await restoreCancelledOrder(id);
  if (order?.status !== "CANCELADO") {
    return NextResponse.json({ error: "Pedido enviado ou entregue não é cancelado por aqui." }, { status: 409 });
  }
  await recordAudit({
    action: "store.order.cancel",
    actorId: session.user.id,
    actorEmail: session.user.email,
    targetType: "storeOrder",
    targetId: id,
    detail: existing.code,
    ip: clientIp(req),
  });
  return NextResponse.json({ ok: true });
}
