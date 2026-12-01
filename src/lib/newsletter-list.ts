import { Resend } from "resend";
import { reportError } from "@/lib/report-error";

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
