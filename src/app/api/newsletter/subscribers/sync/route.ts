import { NextResponse } from "next/server";
import { z } from "zod";
import { recordAudit } from "@/lib/audit";
import { prisma } from "@/lib/db";
import {
  addConfirmedSubscriber,
  includeInNewsletter,
  newsletterFailureMessage,
  newsletterSegmentRoster,
} from "@/lib/newsletter-list";
import { clientIp } from "@/lib/rate-limit";
import { requireAdmin } from "@/lib/social/guard";

const syncSchema = z.union([
  z.object({ all: z.literal(true) }),
  z.object({ ids: z.array(z.string().min(8).max(40)).max(40) }),
]);

const BATCH = 40;

export async function POST(req: Request) {
  const gate = await requireAdmin(req);
  if (!gate.ok) return gate.response;

  const json = await req.json().catch(() => null);
  const parsed = syncSchema.safeParse(json);
  if (!parsed.success) {
    return NextResponse.json({ error: "Informe as inscrições a copiar." }, { status: 400 });
  }

  if ("all" in parsed.data) {
    const [people, roster] = await Promise.all([
      prisma.newsletterSubscriber.findMany({
        where: { confirmed: true },
        select: { email: true },
        orderBy: { confirmedAt: "asc" },
      }),
      newsletterSegmentRoster(),
    ]);
    const pending = roster.ok
      ? people.filter((person) => {
          const email = person.email.toLowerCase();
          return !roster.emails.has(email) && !roster.unsubscribed.has(email);
        })
      : people;
    const batch = pending.slice(0, BATCH);

    let copied = 0;
    let skipped = 0;
    for (const person of batch) {
      const result = await includeInNewsletter(person.email);
      if (!result.ok) {
        return NextResponse.json(
          {
            error:
              result.reason === "unconfigured"
                ? "Falta RESEND_API_KEY."
                : newsletterFailureMessage(result.message),
            copied,
            skipped,
            remaining: pending.length - copied - skipped,
          },
          { status: result.reason === "unconfigured" ? 503 : 502 }
        );
      }
      if (result.skipped) skipped += 1;
      else copied += 1;
    }

    await recordAudit({
      action: "newsletter.sync",
      actorId: gate.session.user.id,
      actorEmail: gate.session.user.email,
      targetType: "newsletter",
      detail: `${copied} confirmados`,
      ip: clientIp(req),
    });

    return NextResponse.json({
      ok: true,
      copied,
      skipped,
      remaining: pending.length - batch.length,
    });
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

  return NextResponse.json({ ok: true, copied, skipped: 0, remaining: 0 });
}
