import { campaignIdFromTags, normalizeDestinationUrl } from "@/lib/campaign-mail";
import { suppressEmail } from "@/lib/campaigns";
import { prisma } from "@/lib/db";
import { siteUrl } from "@/lib/site-url";

const TERMINAL = new Set(["OPTED_OUT", "BOUNCED", "COMPLAINED", "SUPPRESSED"]);

type EventData = {
  email_id?: string;
  to?: string[];
  tags?: unknown;
  bounce?: { message?: string };
  suppressed?: { message?: string };
};

export async function recordCampaignOpen(token: string) {
  const recipient = await prisma.emailCampaignRecipient.findUnique({ where: { token } });
  if (!recipient || recipient.status === "BOUNCED" || recipient.status === "COMPLAINED") return;
  await prisma.emailCampaignRecipient.update({
    where: { id: recipient.id },
    data: {
      openedAt: recipient.openedAt ?? new Date(),
      status: recipient.status === "SENT" || recipient.status === "SENDING" ? "OPENED" : recipient.status,
    },
  });
}

export async function recordCampaignClick(token: string) {
  const recipient = await prisma.emailCampaignRecipient.findUnique({
    where: { token },
    include: { campaign: { select: { destinationUrl: true } } },
  });
  let target = siteUrl();
  if (!recipient) return target;
  try {
    target = normalizeDestinationUrl(recipient.campaign.destinationUrl) || siteUrl();
  } catch {
    target = siteUrl();
  }
  if (!TERMINAL.has(recipient.status)) {
    const status =
      recipient.status === "SENT" || recipient.status === "SENDING" || recipient.status === "OPENED"
        ? "CLICKED"
        : recipient.status;
    await prisma.emailCampaignRecipient.update({
      where: { id: recipient.id },
      data: {
        clickedAt: recipient.clickedAt ?? new Date(),
        openedAt: recipient.openedAt ?? new Date(),
        status,
      },
    });
  }
  return target;
}

async function findRecipient(data: EventData | undefined) {
  const campaignId = campaignIdFromTags(data?.tags);
  const emailId = data?.email_id;
  const email = data?.to?.[0]?.trim().toLowerCase();
  if (emailId) {
    const byId = await prisma.emailCampaignRecipient.findFirst({
      where: { resendEmailId: emailId, ...(campaignId ? { campaignId } : {}) },
    });
    if (byId) return byId;
  }
  if (campaignId && email) {
    return prisma.emailCampaignRecipient.findUnique({
      where: { campaignId_email: { campaignId, email } },
    });
  }
  return null;
}

export async function handleResendCampaignWebhook(payload: { type?: string; data?: EventData }) {
  const recipient = await findRecipient(payload.data);
  if (!recipient) return { handled: false as const, reason: "not_campaign" };
  const now = new Date();
  const type = payload.type;

  if (type === "email.bounced" || type === "email.suppressed") {
    const detail = (
      payload.data?.bounce?.message ||
      payload.data?.suppressed?.message ||
      "Endereço recusado"
    ).slice(0, 500);
    await suppressEmail(recipient.email, "BOUNCE", { detail, campaignId: recipient.campaignId });
    await prisma.emailCampaignRecipient.update({
      where: { id: recipient.id },
      data: { status: "BOUNCED", bouncedAt: recipient.bouncedAt ?? now, errorMessage: detail },
    });
    return { handled: true as const };
  }

  if (type === "email.complained") {
    await suppressEmail(recipient.email, "COMPLAINT", {
      detail: "Marcado como spam",
      campaignId: recipient.campaignId,
    });
    await prisma.emailCampaignRecipient.update({
      where: { id: recipient.id },
      data: {
        status: "COMPLAINED",
        complainedAt: recipient.complainedAt ?? now,
        errorMessage: "Marcado como spam",
      },
    });
    return { handled: true as const };
  }

  if (type === "email.opened") {
    if (recipient.status === "BOUNCED" || recipient.status === "COMPLAINED") {
      return { handled: true as const };
    }
    await prisma.emailCampaignRecipient.update({
      where: { id: recipient.id },
      data: {
        openedAt: recipient.openedAt ?? now,
        status: recipient.status === "SENT" || recipient.status === "SENDING" ? "OPENED" : recipient.status,
      },
    });
    return { handled: true as const };
  }

  if (type === "email.clicked") {
    if (TERMINAL.has(recipient.status)) return { handled: true as const };
    const status =
      recipient.status === "SENT" || recipient.status === "SENDING" || recipient.status === "OPENED"
        ? "CLICKED"
        : recipient.status;
    await prisma.emailCampaignRecipient.update({
      where: { id: recipient.id },
      data: { clickedAt: recipient.clickedAt ?? now, openedAt: recipient.openedAt ?? now, status },
    });
    return { handled: true as const };
  }

  return { handled: false as const, reason: "event_ignored" };
}
