import { NextResponse } from "next/server";
import { siteConfig } from "@/data/site";
import { recordAudit } from "@/lib/audit";
import { prisma } from "@/lib/db";
import { sendPortalMail } from "@/lib/mail";
import { clientIp } from "@/lib/rate-limit";
import { absoluteUrl } from "@/lib/site-url";
import { requireAdmin } from "@/lib/social/guard";
import { randomToken } from "@/lib/tokens";

type Params = { params: Promise<{ id: string }> };

export async function POST(req: Request, { params }: Params) {
  const gate = await requireAdmin(req);
  if (!gate.ok) return gate.response;

  const { id } = await params;
  const subscriber = await prisma.newsletterSubscriber.findUnique({ where: { id } });
  if (!subscriber) {
    return NextResponse.json({ error: "Inscrição não encontrada." }, { status: 404 });
  }
  if (subscriber.confirmed) {
    return NextResponse.json({ error: "Esta inscrição já está confirmada." }, { status: 400 });
  }

  const confirmToken = subscriber.confirmToken || randomToken();
  if (!subscriber.confirmToken) {
    await prisma.newsletterSubscriber.update({
      where: { id },
      data: { confirmToken },
    });
  }

  const confirmUrl = absoluteUrl(`/newsletter/confirmar?token=${confirmToken}`);
  const sent = await sendPortalMail({
    to: subscriber.email,
    subject: `Confirme sua inscrição — ${siteConfig.name}`,
    text: [
      `Para entrar na newsletter da ${siteConfig.name}, abra este link:`,
      confirmUrl,
      "",
      "Se você não pediu esta inscrição, ignore o e-mail.",
    ].join("\n"),
  });

  if (!sent.sent) {
    return NextResponse.json(
      { error: "Não foi possível enviar o e-mail de confirmação agora." },
      { status: 503 }
    );
  }

  await recordAudit({
    action: "newsletter.confirm-mail",
    actorId: gate.session.user.id,
    actorEmail: gate.session.user.email,
    targetType: "newsletter",
    targetId: id,
    detail: subscriber.email,
    ip: clientIp(req),
  });

  return NextResponse.json({ ok: true });
}
