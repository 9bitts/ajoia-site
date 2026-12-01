import { NextResponse } from "next/server";
import { recordAudit } from "@/lib/audit";
import { prisma } from "@/lib/db";
import { newsletterFailureMessage, removeNewsletterSubscriber } from "@/lib/newsletter-list";
import { clientIp } from "@/lib/rate-limit";
import { requireAdmin } from "@/lib/social/guard";

type Params = { params: Promise<{ id: string }> };

export async function DELETE(req: Request, { params }: Params) {
  const gate = await requireAdmin(req);
  if (!gate.ok) return gate.response;

  const { id } = await params;
  const subscriber = await prisma.newsletterSubscriber.findUnique({ where: { id } });
  if (!subscriber) {
    return NextResponse.json({ error: "Inscrição não encontrada." }, { status: 404 });
  }

  const removed = await removeNewsletterSubscriber(subscriber.email);
  if (!removed.ok && removed.reason !== "unconfigured") {
    return NextResponse.json(
      { error: newsletterFailureMessage(removed.message) },
      { status: 502 }
    );
  }

  await prisma.newsletterSubscriber.delete({ where: { id } });
  await recordAudit({
    action: "newsletter.remove",
    actorId: gate.session.user.id,
    actorEmail: gate.session.user.email,
    targetType: "newsletter",
    targetId: id,
    detail: subscriber.email,
    ip: clientIp(req),
  });

  return NextResponse.json({ ok: true });
}
