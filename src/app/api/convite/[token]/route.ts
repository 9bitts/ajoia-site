import { NextResponse } from "next/server";
import { receiveAssociateForm } from "@/lib/associate-intake";
import { inviteIsOpen } from "@/lib/associate";
import { prisma } from "@/lib/db";
import { clientIp, isRateLimited } from "@/lib/rate-limit";
import { rejectCrossOrigin } from "@/lib/same-origin";

export const runtime = "nodejs";

export async function POST(req: Request, context: { params: Promise<{ token: string }> }) {
  const origin = rejectCrossOrigin(req);
  if (origin) return origin;

  const ip = clientIp(req);
  if (await isRateLimited(`associate:${ip}`, 8, 60 * 60 * 1000)) {
    return NextResponse.json(
      { error: "Muitos envios. Tente de novo mais tarde." },
      { status: 429 },
    );
  }

  const { token } = await context.params;
  const invite = await prisma.associateInvite.findUnique({ where: { token } });
  if (!invite || !inviteIsOpen(invite)) {
    return NextResponse.json({ error: "Este convite não está aberto." }, { status: 404 });
  }

  const form = await req.formData().catch(() => null);
  if (!form) return NextResponse.json({ error: "Envie o formulário de novo." }, { status: 400 });
  return receiveAssociateForm(form, ip, invite.id);
}
