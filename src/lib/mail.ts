import nodemailer from "nodemailer";
import { Resend } from "resend";
import { siteConfig } from "@/data/site";
import { reportError } from "@/lib/report-error";

let resendClient: Resend | null = null;

function portalFrom() {
  return process.env.PORTAL_FROM?.trim() || "Ajoia Brasil <contato@news.ajoiabrasil.com.br>";
}

function resend() {
  const key = process.env.RESEND_API_KEY?.trim();
  if (!key) return null;
  if (!resendClient) resendClient = new Resend(key);
  return resendClient;
}

export function portalInbox() {
  return (process.env.GMAIL_USER || siteConfig.email).trim();
}

export function mailConfigured() {
  return Boolean(process.env.GMAIL_USER?.trim() && process.env.GMAIL_APP_PASSWORD?.trim());
}

export async function sendPortalMail(opts: {
  to?: string;
  replyTo?: string;
  subject: string;
  text: string;
}) {
  const subject = opts.subject.replace(/[\r\n]+/g, " ").slice(0, 180);
  const to = (opts.to || portalInbox()).trim();
  const api = resend();
  if (api && to) {
    const { error } = await api.emails.send({
      from: portalFrom(),
      to: [to],
      replyTo: opts.replyTo || siteConfig.email,
      subject,
      text: opts.text,
    });
    if (!error) return { sent: true as const };
    reportError(new Error(error.message), "resend-portal");
  }

  if (!mailConfigured()) return { sent: false as const, reason: "unconfigured" as const };

  const user = process.env.GMAIL_USER!.trim();
  const pass = process.env.GMAIL_APP_PASSWORD!.replace(/\s/g, "");

  try {
    const transporter = nodemailer.createTransport({
      host: "smtp.gmail.com",
      port: 465,
      secure: true,
      auth: { user, pass },
    });

    await transporter.sendMail({
      from: `${siteConfig.name} <${user}>`,
      to: opts.to || user,
      replyTo: opts.replyTo,
      subject,
      text: opts.text,
    });

    return { sent: true as const };
  } catch (error) {
    reportError(error, "gmail");
    return { sent: false as const, reason: "failed" as const };
  }
}
