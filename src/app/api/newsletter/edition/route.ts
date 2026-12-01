import { NextResponse } from "next/server";
import { z } from "zod";
import { recordAudit } from "@/lib/audit";
import { prisma } from "@/lib/db";
import { editionHtml, editionText } from "@/lib/newsletter-edition";
import {
  includeInNewsletter,
  newsletterFailureMessage,
  sendNewsletterEdition,
} from "@/lib/newsletter-list";
import { clientIp } from "@/lib/rate-limit";
import { absoluteUrl } from "@/lib/site-url";
import { requireAdmin } from "@/lib/social/guard";

const editionSchema = z.object({
  articleId: z.string().trim().min(8).max(40),
  subject: z.string().trim().min(3).max(180),
  previewText: z.string().trim().max(180),
  kicker: z.string().trim().max(80),
  headline: z.string().trim().min(3).max(220),
  lead: z.string().trim().max(800),
  note: z.string().trim().max(800),
});

function oneLine(value: string) {
  return value.replace(/[\r\n]+/g, " ").replace(/\s+/g, " ").trim();
}

function sendError(message?: string) {
  if (message && /contacts quota/i.test(message)) {
    return "A lista passou de 1.000 contatos no plano gratuito do Resend.";
  }
  if (message && /domain is not verified/i.test(message)) {
    return "O domínio de envio ainda não está verificado no Resend.";
  }
  return newsletterFailureMessage(message);
}

export async function POST(req: Request) {
  const gate = await requireAdmin(req);
  if (!gate.ok) return gate.response;

  const json = await req.json().catch(() => null);
  const parsed = editionSchema.safeParse(json);
  if (!parsed.success) {
    return NextResponse.json({ error: "Revise o assunto e o título da edição." }, { status: 400 });
  }

  const article = await prisma.article.findUnique({
    where: { id: parsed.data.articleId },
    select: {
      id: true,
      title: true,
      slug: true,
      status: true,
      imageUrl: true,
      imageAlt: true,
      publishedAt: true,
      author: { select: { name: true } },
    },
  });
  if (!article || article.status !== "PUBLISHED") {
    return NextResponse.json({ error: "Escolha uma matéria publicada." }, { status: 400 });
  }

  const confirmed = await prisma.newsletterSubscriber.findMany({
    where: { confirmed: true },
    select: { email: true },
  });
  if (confirmed.length === 0) {
    return NextResponse.json({ error: "A lista ainda não tem ninguém confirmado." }, { status: 400 });
  }

  let included = 0;
  let skipped = 0;
  for (const person of confirmed) {
    const result = await includeInNewsletter(person.email);
    if (!result.ok) {
      return NextResponse.json(
        {
          error:
            result.reason === "unconfigured" ? "Falta RESEND_API_KEY." : sendError(result.message),
          included,
        },
        { status: result.reason === "unconfigured" ? 503 : 502 }
      );
    }
    if (result.skipped) skipped += 1;
    else included += 1;
  }

  if (included === 0) {
    return NextResponse.json(
      { error: "Ninguém desta lista pode receber: todos já saíram no Resend." },
      { status: 400 }
    );
  }

  const imageUrl = article.imageUrl ? absoluteUrl(article.imageUrl) : "";
  const draft = {
    subject: oneLine(parsed.data.subject),
    previewText: oneLine(parsed.data.previewText),
    kicker: oneLine(parsed.data.kicker),
    headline: parsed.data.headline.trim(),
    lead: parsed.data.lead.trim(),
    note: parsed.data.note.trim(),
    author: article.author.name,
    dateLabel: article.publishedAt
      ? article.publishedAt.toLocaleDateString("pt-BR", {
          day: "numeric",
          month: "long",
          year: "numeric",
        })
      : "",
    imageUrl: /^https?:\/\//i.test(imageUrl) ? imageUrl : "",
    imageAlt: article.imageAlt || article.title,
    articleUrl: absoluteUrl(`/artigo/${article.slug}`),
  };
  const sent = await sendNewsletterEdition({
    name: draft.subject.slice(0, 80),
    subject: draft.subject,
    previewText: draft.previewText,
    html: editionHtml(draft, "send"),
    text: editionText(draft, "send"),
  });
  if (!sent.ok) {
    return NextResponse.json(
      { error: sent.reason === "unconfigured" ? "Falta RESEND_API_KEY." : sendError(sent.message) },
      { status: sent.reason === "unconfigured" ? 503 : 502 }
    );
  }

  await recordAudit({
    action: "newsletter.send",
    actorId: gate.session.user.id,
    actorEmail: gate.session.user.email,
    targetType: "article",
    targetId: article.id,
    detail: draft.subject,
    ip: clientIp(req),
  });

  return NextResponse.json({ ok: true, id: sent.id, included, skipped });
}
