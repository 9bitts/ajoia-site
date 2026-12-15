import { randomBytes } from "crypto";
import { NextResponse } from "next/server";
import { auth } from "@/auth";
import { associateDeskOpen } from "@/lib/associate-gate";
import { recordAudit } from "@/lib/audit";
import { prisma } from "@/lib/db";
import { clientIp } from "@/lib/rate-limit";
import { rejectCrossOrigin } from "@/lib/same-origin";

const dayChoices = new Set([0, 30, 90, 180]);

export async function POST(req: Request) {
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
  const label = String(json?.label || "").trim().slice(0, 80);
  const days = Number(json?.days);
  if (!dayChoices.has(days)) {
    return NextResponse.json({ error: "Escolha a validade do convite." }, { status: 400 });
  }

  const expiresAt = days === 0 ? null : new Date(Date.now() + days * 24 * 60 * 60 * 1000);
  const invite = await prisma.associateInvite.create({
    data: { token: randomBytes(24).toString("base64url"), label, expiresAt },
  });

  await recordAudit({
    action: "associate.invite.create",
    actorId: session.user.id,
    actorEmail: session.user.email,
    targetType: "associateInvite",
    targetId: invite.id,
    detail: label || "Convite",
    ip: clientIp(req),
  });

  return NextResponse.json({ id: invite.id, token: invite.token });
}
