import { NextResponse } from "next/server";
import { auth } from "@/auth";
import { associateDeskOpen } from "@/lib/associate-gate";
import { recordAudit } from "@/lib/audit";
import { prisma } from "@/lib/db";
import { clientIp } from "@/lib/rate-limit";
import { rejectCrossOrigin } from "@/lib/same-origin";

export async function PATCH(req: Request, context: { params: Promise<{ id: string }> }) {
  const origin = rejectCrossOrigin(req);
  if (origin) return origin;
  const session = await auth();
  if (!session?.user || session.user.role !== "ADMIN") {
    return NextResponse.json({ error: "Sem permissão" }, { status: 403 });
  }
  if (!(await associateDeskOpen(session.user.id))) {
    return NextResponse.json({ error: "Digite a senha de associados." }, { status: 401 });
  }

  const json = await req.json().catch(() => null);
  if (typeof json?.enabled !== "boolean") {
    return NextResponse.json({ error: "Informe se o convite fica aberto." }, { status: 400 });
  }

  const { id } = await context.params;
  const existing = await prisma.associateInvite.findUnique({ where: { id } });
  if (!existing) return NextResponse.json({ error: "Convite não encontrado." }, { status: 404 });

  await prisma.associateInvite.update({
    where: { id },
    data: { enabled: json.enabled },
  });

  await recordAudit({
    action: json.enabled ? "associate.invite.open" : "associate.invite.close",
    actorId: session.user.id,
    actorEmail: session.user.email,
    targetType: "associateInvite",
    targetId: id,
    ip: clientIp(req),
  });

  return NextResponse.json({ ok: true });
}
