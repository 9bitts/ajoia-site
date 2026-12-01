import { NextResponse } from "next/server";
import { z } from "zod";
import { recordAudit } from "@/lib/audit";
import { prisma } from "@/lib/db";
import { addConfirmedSubscriber, newsletterFailureMessage } from "@/lib/newsletter-list";
import { clientIp } from "@/lib/rate-limit";
import { requireAdmin } from "@/lib/social/guard";

const syncSchema = z.object({
  ids: z.array(z.string().min(8).max(40)).max(40),
});

export async function POST(req: Request) {
  const gate = await requireAdmin(req);
  if (!gate.ok) return gate.response;

  const json = await req.json().catch(() => null);
  const parsed = syncSchema.safeParse(json);
  if (!parsed.success) {
    return NextResponse.json({ error: "Informe as inscrições desta página." }, { status: 400 });
  }

  const people = await prisma.newsletterSubscriber.findMany({
    where: { id: { in: parsed.data.ids }, confirmed: true },
    select: { email: true },
  });

  let copied = 0;
  for (const person of people) {
    const result = await addConfirmedSubscriber(person.email);
    if (!result.ok) {
      return NextResponse.json(
        {
          error:
            result.reason === "unconfigured"
              ? "Falta RESEND_API_KEY."
              : newsletterFailureMessage(result.message),
          copied,
        },
        { status: result.reason === "unconfigured" ? 503 : 502 }
      );
    }
    copied += 1;
  }

  await recordAudit({
    action: "newsletter.sync",
    actorId: gate.session.user.id,
    actorEmail: gate.session.user.email,
    targetType: "newsletter",
    detail: `${copied} confirmados`,
    ip: clientIp(req),
  });

  return NextResponse.json({ ok: true, copied });
}
