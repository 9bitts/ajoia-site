import { Resend } from "resend";
import { siteConfig } from "@/data/site";
import { sendPortalMail } from "@/lib/mail";
import { reportError } from "@/lib/report-error";
import { newsletterInviteHtml, newsletterInviteText } from "@/lib/newsletter-welcome";

const SEGMENT_NAME = "Newsletter Ajoia";

type ResendError = {
  message: string;
  statusCode: number | null;
  name: string;
};

let client: Resend | null = null;
let segmentIdMemo: string | null = null;

export function resendConfigured() {
  return Boolean(process.env.RESEND_API_KEY?.trim());
}

export function newsletterFailureMessage(message?: string) {
  if (message && /restricted to only send emails/i.test(message)) {
    return "A chave do Resend só envia e-mail. Crie uma chave com acesso completo.";
  }
  return "Não foi possível atualizar a lista no Resend.";
}

function resend() {
  const key = process.env.RESEND_API_KEY?.trim();
  if (!key) return null;
  if (!client) client = new Resend(key);
  return client;
}

function describe(error: ResendError) {
  return new Error(error.message);
}

function missing(error: ResendError) {
  return error.statusCode === 404 || error.name === "not_found";
}

function alreadyExists(error: ResendError) {
  return error.statusCode === 409 || /already exists/i.test(error.message);
}

export async function newsletterSegmentId() {
  const fromEnv = process.env.RESEND_SEGMENT_ID?.trim();
  if (fromEnv) return fromEnv;
  if (segmentIdMemo) return segmentIdMemo;

  const api = resend();
  if (!api) return null;

  const listed = await api.segments.list({ limit: 100 });
  if (listed.error || !listed.data) {
    reportError(listed.error ? describe(listed.error) : "lista vazia", "resend-segment");
    return null;
  }

  const found = listed.data.data.find((item) => item.name === SEGMENT_NAME);
  if (found) {
    segmentIdMemo = found.id;
    return found.id;
  }

  const created = await api.segments.create({ name: SEGMENT_NAME });
  if (created.error || !created.data) {
    reportError(created.error ? describe(created.error) : "sem id", "resend-segment");
    return null;
  }

  segmentIdMemo = created.data.id;
  return created.data.id;
}

export async function addConfirmedSubscriber(email: string) {
  const api = resend();
  if (!api) return { ok: false as const, reason: "unconfigured" as const };

  const segmentId = await newsletterSegmentId();
  const created = await api.contacts.create({
    email,
    unsubscribed: false,
    ...(segmentId ? { segments: [{ id: segmentId }] } : {}),
  });

  if (!created.error) return { ok: true as const };

  if (!alreadyExists(created.error)) {
    reportError(describe(created.error), "resend-contact-create");
    return { ok: false as const, reason: "failed" as const, message: created.error.message };
  }

  const updated = await api.contacts.update({ email, unsubscribed: false });
  if (updated.error) {
    reportError(describe(updated.error), "resend-contact-update");
    return { ok: false as const, reason: "failed" as const, message: updated.error.message };
  }

  if (segmentId) {
    const added = await api.contacts.segments.add({ email, segmentId });
    if (added.error && !alreadyExists(added.error) && !missing(added.error)) {
      reportError(describe(added.error), "resend-segment-add");
    }
  }

  return { ok: true as const };
}

export async function includeInNewsletter(email: string) {
  const api = resend();
  if (!api) return { ok: false as const, reason: "unconfigured" as const };

  const current = await api.contacts.get({ email });
  if (current.data?.unsubscribed) return { ok: true as const, skipped: true as const };
  if (current.error && !missing(current.error)) {
    reportError(describe(current.error), "resend-contact-get");
    return { ok: false as const, reason: "failed" as const, message: current.error.message };
  }

  const segmentId = await newsletterSegmentId();
  if (!current.data) {
    const created = await api.contacts.create({
      email,
      unsubscribed: false,
      ...(segmentId ? { segments: [{ id: segmentId }] } : {}),
    });
    if (created.error && !alreadyExists(created.error)) {
      reportError(describe(created.error), "resend-contact-create");
      return { ok: false as const, reason: "failed" as const, message: created.error.message };
    }
  }

  if (segmentId) {
    const added = await api.contacts.segments.add({ email, segmentId });
    if (added.error && !alreadyExists(added.error) && !missing(added.error)) {
      reportError(describe(added.error), "resend-segment-add");
      return { ok: false as const, reason: "failed" as const, message: added.error.message };
    }
  }

  return { ok: true as const, skipped: false as const };
}

export function newsletterFrom() {
  return process.env.NEWSLETTER_FROM?.trim() || "Ajoia Brasil <newsletter@news.ajoiabrasil.com.br>";
}

export async function sendNewsletterConfirmation(opts: { to: string; confirmUrl: string; token: string }) {
  const subject = `Confirme sua inscrição — ${siteConfig.name}`;
  const text = newsletterInviteText(opts.confirmUrl);
  const html = newsletterInviteHtml(opts.confirmUrl);

  const api = resend();
  if (!api) {
    const sent = await sendPortalMail({ to: opts.to, subject, text });
    return sent.sent ? { sent: true as const } : { sent: false as const };
  }

  const { error } = await api.emails.send(
    {
      from: newsletterFrom(),
      to: [opts.to],
      replyTo: siteConfig.email,
      subject,
      text,
      html,
    },
    { idempotencyKey: `newsletter-invite/${opts.token}` }
  );
  if (error) {
    reportError(describe(error), "resend-confirm");
    return { sent: false as const };
  }
  return { sent: true as const };
}

export async function sendNewsletterTest(input: {
  to: string;
  subject: string;
  html: string;
  text: string;
}) {
  const api = resend();
  if (!api) return { ok: false as const, reason: "unconfigured" as const };

  const { error } = await api.emails.send({
    from: newsletterFrom(),
    to: [input.to],
    replyTo: siteConfig.email,
    subject: input.subject,
    text: input.text,
    html: input.html,
  });
  if (error) {
    reportError(describe(error), "resend-test");
    return { ok: false as const, reason: "failed" as const, message: error.message };
  }
  return { ok: true as const };
}

export async function newsletterSegmentRoster() {
  const api = resend();
  if (!api) return { ok: false as const, reason: "unconfigured" as const };

  const segmentId = await newsletterSegmentId();
  if (!segmentId) return { ok: false as const, reason: "failed" as const };

  const emails = new Set<string>();
  const unsubscribed = new Set<string>();
  let after: string | undefined;
  for (let page = 0; page < 20; page += 1) {
    const listed = await api.contacts.list({
      segmentId,
      limit: 100,
      ...(after ? { after } : {}),
    });
    if (listed.error || !listed.data) {
      if (listed.error) reportError(describe(listed.error), "resend-roster");
      return { ok: false as const, reason: "failed" as const };
    }
    for (const contact of listed.data.data) {
      if (!contact.email) continue;
      const email = contact.email.toLowerCase();
      if (contact.unsubscribed) unsubscribed.add(email);
      else emails.add(email);
    }
    if (!listed.data.has_more || listed.data.data.length === 0) break;
    const next = listed.data.data[listed.data.data.length - 1]?.id;
    if (!next || next === after) break;
    after = next;
  }

  return { ok: true as const, emails, unsubscribed };
}

export async function sendNewsletterEdition(input: {
  name: string;
  subject: string;
  previewText: string;
  html: string;
  text: string;
}) {
  const api = resend();
  if (!api) return { ok: false as const, reason: "unconfigured" as const };

  const segmentId = await newsletterSegmentId();
  if (!segmentId) {
    return { ok: false as const, reason: "failed" as const, message: "sem segmento" };
  }

  const created = await api.broadcasts.create({
    name: input.name,
    from: newsletterFrom(),
    replyTo: siteConfig.email,
    subject: input.subject,
    previewText: input.previewText || undefined,
    html: input.html,
    text: input.text,
    segmentId,
    send: true,
  });

  if (created.error || !created.data) {
    if (created.error) reportError(describe(created.error), "resend-broadcast");
    return {
      ok: false as const,
      reason: "failed" as const,
      message: created.error?.message || "sem id",
    };
  }

  return { ok: true as const, id: created.data.id };
}

export async function removeNewsletterSubscriber(email: string) {
  const api = resend();
  if (!api) return { ok: false as const, reason: "unconfigured" as const };

  const removed = await api.contacts.remove({ email });
  if (removed.error && !missing(removed.error)) {
    reportError(describe(removed.error), "resend-contact-remove");
    return { ok: false as const, reason: "failed" as const, message: removed.error.message };
  }

  return { ok: true as const };
}
