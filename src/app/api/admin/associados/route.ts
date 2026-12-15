import { NextResponse } from "next/server";
import { auth } from "@/auth";
import { associateDeskOpen } from "@/lib/associate-gate";
import { parseAssociateDesk, registrationNumbersCollide } from "@/lib/associate";
import { recordAudit } from "@/lib/audit";
import { prisma } from "@/lib/db";
import { clientIp } from "@/lib/rate-limit";
import { rejectCrossOrigin } from "@/lib/same-origin";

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
  const parsed = parseAssociateDesk((json || {}) as Record<string, unknown>);
  if ("error" in parsed) return NextResponse.json({ error: parsed.error }, { status: 400 });
  if (parsed.data.registrationNumber) {
    const others = await prisma.associateApplication.findMany({
      where: { registrationNumber: { not: "" } },
      select: { registrationNumber: true, professionalName: true },
    });
    const taken = others.find((item) =>
      registrationNumbersCollide(item.registrationNumber, parsed.data.registrationNumber),
    );
    if (taken) {
      return NextResponse.json(
        { error: `O número ${parsed.data.registrationNumber} já é de ${taken.professionalName}.` },
        { status: 409 },
      );
    }
  }

  const userId = String(json?.userId || "");
  let linkId: string | null = null;
  if (userId) {
    const account = await prisma.user.findUnique({ where: { id: userId } });
    const taken = await prisma.associateApplication.findUnique({ where: { userId } });
    if (!account || account.role !== "COLUMNIST" || taken) {
      return NextResponse.json({ error: "Essa conta de colunista não pode ser ligada." }, { status: 400 });
    }
    linkId = account.id;
  }

  try {
    const created = await prisma.associateApplication.create({
      data: { ...parsed.data, status: "RECEIVED", userId: linkId },
      select: { id: true, professionalName: true },
    });
    await recordAudit({
      action: "associate.application.create",
      actorId: session.user.id,
      actorEmail: session.user.email,
      targetType: "associateApplication",
      targetId: created.id,
      detail: created.professionalName,
      ip: clientIp(req),
    });
    return NextResponse.json({ id: created.id }, { status: 201 });
  } catch {
    return NextResponse.json({ error: "E-mail ou CPF já está em outra ficha." }, { status: 409 });
  }
}
