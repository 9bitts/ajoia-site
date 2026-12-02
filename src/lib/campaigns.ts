import { after } from "next/server";
import type { Prisma } from "@prisma/client";
import { Resend } from "resend";
import {
  batchMinutes,
  brtStartOfToday,
  campaignReplyTo,
  escapeHtml,
  normalizeDestinationUrl,
  renderCampaignEmail,
  secondsUntilSendWindow,
  secondsUntilTomorrowWindow,
  type CampaignRow,
} from "@/lib/campaign-mail";
import { prisma } from "@/lib/db";
import { removeNewsletterSubscriber, resendConfigured } from "@/lib/newsletter-list";
import { reportError } from "@/lib/report-error";
import { siteUrl } from "@/lib/site-url";

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const CIRCUIT_BREAKER_MIN = 8;
const CIRCUIT_BREAKER_RATE = 0.3;
const BATCH_LOCK_STALE_MS = 15 * 60 * 1000;
const CLAIM_STALE_MS = 2 * 60 * 1000;
const IMPORT_CHUNK = 400;
const MAX_LIST = 20000;

let resendClient: Resend | null = null;

function resend() {
  const key = process.env.RESEND_API_KEY?.trim();
  if (!key) return null;
  if (!resendClient) resendClient = new Resend(key);
  return resendClient;
}

function sleep(ms: number) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

export type CampaignStats = {
  total: number;
  pending: number;
  sent: number;
  sendFailed: number;
  optedOut: number;
  bounced: number;
  complained: number;
  opened: number;
  clicked: number;
  suppressed: number;
  clickRate: number;
  openRate: number;
  byStatus: Record<string, number>;
  ab: { sentA: number; sentB: number; openedA: number; openedB: number };
};

export function deliveryError(code: string) {
  if (code === "INVALID_URL") return "O link de destino precisa começar com http ou https.";
  if (code === "INVALID_WINDOW") return "O fim da janela de envio precisa ser depois do início.";
  if (code === "AB_SAMPLE_SMALL") return "O teste de assunto precisa de uma amostra de pelo menos 2 pessoas.";
  return "Não foi possível salvar a campanha.";
}

export function assertCampaignDelivery(opts: {
  sendWindowStart: number;
  sendWindowEnd: number;
  abSubject: string | null;
  abSampleSize: number;
}) {
  if (opts.sendWindowEnd <= opts.sendWindowStart) throw new Error("INVALID_WINDOW");
  if (opts.abSubject && opts.abSampleSize < 2) throw new Error("AB_SAMPLE_SMALL");
}

export function writableCampaignFields(input: {
  name?: string;
  subject?: string;
  bodyHtml?: string;
  preheader?: string | null;
  destinationUrl?: string | null;
  legalBasis?: string;
  listSource?: string | null;
  audienceMode?: string;
  batchSize?: number;
  dailyCap?: number;
  sendWindowStart?: number;
  sendWindowEnd?: number;
  autoContinue?: boolean;
  abSubject?: string | null;
  abSampleSize?: number;
  fromName?: string | null;
  replyTo?: string | null;
}): Prisma.EmailCampaignUpdateInput {
  const data: Prisma.EmailCampaignUpdateInput = {};
  if (input.name !== undefined) data.name = input.name.trim();
  if (input.subject !== undefined) data.subject = input.subject.trim();
  if (input.bodyHtml !== undefined) data.bodyHtml = input.bodyHtml;
  if (input.preheader !== undefined) data.preheader = input.preheader?.trim() || null;
  if (input.destinationUrl !== undefined) data.destinationUrl = normalizeDestinationUrl(input.destinationUrl);
  if (input.legalBasis !== undefined) data.legalBasis = input.legalBasis;
  if (input.listSource !== undefined) data.listSource = input.listSource?.trim() || null;
  if (input.audienceMode !== undefined) data.audienceMode = input.audienceMode;
  if (input.batchSize !== undefined) data.batchSize = input.batchSize;
  if (input.dailyCap !== undefined) data.dailyCap = input.dailyCap;
  if (input.sendWindowStart !== undefined) data.sendWindowStart = input.sendWindowStart;
  if (input.sendWindowEnd !== undefined) data.sendWindowEnd = input.sendWindowEnd;
  if (input.autoContinue !== undefined) data.autoContinue = input.autoContinue;
  if (input.abSubject !== undefined) data.abSubject = input.abSubject?.trim() || null;
  if (input.abSampleSize !== undefined) {
    data.abSampleSize =
      input.abSubject === undefined ? input.abSampleSize : input.abSubject?.trim() ? input.abSampleSize : 0;
  }
  if (input.fromName !== undefined) data.fromName = input.fromName?.trim() || null;
  if (input.replyTo !== undefined) data.replyTo = input.replyTo?.trim() || null;
  return data;
}

export async function getCampaignStats(campaignId: string): Promise<CampaignStats> {
  const where = { campaignId };
  const [groups, sent, opened, clicked, optedOut, bounced, complained, sentA, sentB, openedA, openedB] =
    await Promise.all([
      prisma.emailCampaignRecipient.groupBy({ by: ["status"], where, _count: { _all: true } }),
      prisma.emailCampaignRecipient.count({ where: { ...where, sentAt: { not: null } } }),
      prisma.emailCampaignRecipient.count({ where: { ...where, openedAt: { not: null } } }),
      prisma.emailCampaignRecipient.count({ where: { ...where, clickedAt: { not: null } } }),
      prisma.emailCampaignRecipient.count({
        where: { ...where, OR: [{ optedOutAt: { not: null } }, { status: "OPTED_OUT" }] },
      }),
      prisma.emailCampaignRecipient.count({
        where: { ...where, OR: [{ bouncedAt: { not: null } }, { status: "BOUNCED" }] },
      }),
      prisma.emailCampaignRecipient.count({
        where: { ...where, OR: [{ complainedAt: { not: null } }, { status: "COMPLAINED" }] },
      }),
      prisma.emailCampaignRecipient.count({ where: { ...where, subjectVariant: "A", sentAt: { not: null } } }),
      prisma.emailCampaignRecipient.count({ where: { ...where, subjectVariant: "B", sentAt: { not: null } } }),
      prisma.emailCampaignRecipient.count({ where: { ...where, subjectVariant: "A", openedAt: { not: null } } }),
      prisma.emailCampaignRecipient.count({ where: { ...where, subjectVariant: "B", openedAt: { not: null } } }),
    ]);

  const byStatus: Record<string, number> = {};
  let total = 0;
  for (const group of groups) {
    byStatus[group.status] = group._count._all;
    total += group._count._all;
  }
  const pending = (byStatus.PENDING ?? 0) + (byStatus.SENDING ?? 0);
  return {
    total,
    pending,
    sent,
    sendFailed: byStatus.SEND_FAILED ?? 0,
    optedOut,
    bounced,
    complained,
    opened,
    clicked,
    suppressed: byStatus.SUPPRESSED ?? 0,
    clickRate: sent > 0 ? Math.round((clicked / sent) * 1000) / 10 : 0,
    openRate: sent > 0 ? Math.round((opened / sent) * 1000) / 10 : 0,
    byStatus,
    ab: { sentA, sentB, openedA, openedB },
  };
}

export async function suppressEmail(
  email: string,
  reason: "UNSUBSCRIBE" | "BOUNCE" | "COMPLAINT",
  opts?: { detail?: string | null; campaignId?: string | null },
) {
  const normalized = email.trim().toLowerCase();
  if (!EMAIL_RE.test(normalized)) return;
  await prisma.emailSuppression.upsert({
    where: { email: normalized },
    create: {
      email: normalized,
      reason,
      detail: opts?.detail?.slice(0, 500) || null,
      campaignId: opts?.campaignId || null,
    },
    update: {
      reason,
      detail: opts?.detail?.slice(0, 500) || null,
      campaignId: opts?.campaignId || null,
    },
  });
}

export async function liftConsentSuppression(email: string) {
  const normalized = email.trim().toLowerCase();
  await prisma.emailSuppression.deleteMany({
    where: { email: normalized, reason: "UNSUBSCRIBE" },
  });
}

export async function importCampaignRecipients(campaignId: string, rows: CampaignRow[]) {
  let imported = 0;
  let skippedDuplicate = 0;
  let skippedSuppressed = 0;
  let invalid = 0;

  const seen = new Set<string>();
  const unique: CampaignRow[] = [];
  for (const row of rows) {
    const email = row.email.toLowerCase().trim();
    if (!EMAIL_RE.test(email)) {
      invalid += 1;
      continue;
    }
    if (seen.has(email)) continue;
    seen.add(email);
    unique.push({ ...row, email });
  }

  for (let i = 0; i < unique.length; i += IMPORT_CHUNK) {
    const chunk = unique.slice(i, i + IMPORT_CHUNK);
    const emails = chunk.map((row) => row.email);
    const [suppressed, existing] = await Promise.all([
      prisma.emailSuppression.findMany({ where: { email: { in: emails } }, select: { email: true } }),
      prisma.emailCampaignRecipient.findMany({
        where: { campaignId, email: { in: emails } },
        select: { id: true, email: true },
      }),
    ]);
    const suppressedSet = new Set(suppressed.map((row) => row.email.toLowerCase()));
    const existingByEmail = new Map(existing.map((row) => [row.email.toLowerCase(), row.id]));
    const toCreate: Prisma.EmailCampaignRecipientCreateManyInput[] = [];
    const nameUpdates: Array<{ id: string; name: string }> = [];

    for (const row of chunk) {
      if (suppressedSet.has(row.email)) {
        skippedSuppressed += 1;
        continue;
      }
      const existingId = existingByEmail.get(row.email);
      if (existingId) {
        skippedDuplicate += 1;
        if (row.name?.trim()) nameUpdates.push({ id: existingId, name: row.name.trim().slice(0, 160) });
        continue;
      }
      toCreate.push({
        campaignId,
        email: row.email,
        name: row.name?.trim().slice(0, 160) || null,
      });
    }

    if (toCreate.length > 0) {
      const created = await prisma.emailCampaignRecipient.createMany({ data: toCreate, skipDuplicates: true });
      imported += created.count;
    }
    for (const update of nameUpdates) {
      await prisma.emailCampaignRecipient.update({ where: { id: update.id }, data: { name: update.name } });
    }
  }

  return { imported, skippedDuplicate, skippedSuppressed, invalid };
}

export async function importNewsletterList(campaignId: string) {
  const subscribers = await prisma.newsletterSubscriber.findMany({
    where: { confirmed: true },
    select: { email: true },
    take: MAX_LIST,
  });
  const result = await importCampaignRecipients(
    campaignId,
    subscribers.map((person) => ({ email: person.email })),
  );
  return { ...result, matched: subscribers.length, truncated: subscribers.length >= MAX_LIST };
}

export async function countNewsletterAudience() {
  const [confirmed, suppressed] = await Promise.all([
    prisma.newsletterSubscriber.findMany({
      where: { confirmed: true },
      select: { email: true },
      take: MAX_LIST,
    }),
    prisma.emailSuppression.findMany({ select: { email: true } }),
  ]);
  const blocked = new Set(suppressed.map((row) => row.email.toLowerCase()));
  const reachable = confirmed.filter((person) => !blocked.has(person.email.toLowerCase())).length;
  return { confirmed: confirmed.length, reachable, suppressed: confirmed.length - reachable };
}

async function remainingDailyCap(campaign: { id: string; dailyCap: number }) {
  const sentToday = await prisma.emailCampaignRecipient.count({
    where: { campaignId: campaign.id, sentAt: { gte: brtStartOfToday() } },
  });
  return Math.max(0, campaign.dailyCap - sentToday);
}

async function isCampaignPaused(campaignId: string) {
  const campaign = await prisma.emailCampaign.findUnique({
    where: { id: campaignId },
    select: { status: true },
  });
  return campaign?.status === "PAUSED";
}

export async function isCampaignBatchLocked(campaignId: string) {
  const campaign = await prisma.emailCampaign.findUnique({
    where: { id: campaignId },
    select: { batchLockAt: true },
  });
  if (!campaign?.batchLockAt) return false;
  return campaign.batchLockAt >= new Date(Date.now() - BATCH_LOCK_STALE_MS);
}

async function claimCampaignBatchLock(campaignId: string) {
  const staleBefore = new Date(Date.now() - BATCH_LOCK_STALE_MS);
  const result = await prisma.emailCampaign.updateMany({
    where: {
      id: campaignId,
      status: { not: "PAUSED" },
      OR: [{ batchLockAt: null }, { batchLockAt: { lt: staleBefore } }],
    },
    data: { batchLockAt: new Date(), status: "SENDING", lastError: null, scheduledBatchAt: null },
  });
  return result.count > 0;
}

async function releaseCampaignBatchLock(campaignId: string) {
  await prisma.emailCampaign.update({ where: { id: campaignId }, data: { batchLockAt: null } });
}

async function finalizeCampaignStatus(campaignId: string) {
  const campaign = await prisma.emailCampaign.findUnique({
    where: { id: campaignId },
    select: { status: true },
  });
  if (!campaign || campaign.status === "PAUSED") return;
  const remaining = await prisma.emailCampaignRecipient.count({
    where: { campaignId, status: { in: ["PENDING", "SEND_FAILED", "SENDING"] } },
  });
  await prisma.emailCampaign.update({
    where: { id: campaignId },
    data: { status: remaining === 0 ? "DONE" : "SENDING", batchLockAt: null },
  });
}

async function maybeAutoContinue(campaignId: string) {
  const campaign = await prisma.emailCampaign.findUnique({ where: { id: campaignId } });
  if (!campaign?.autoContinue) return;
  if (campaign.status === "PAUSED" || campaign.status === "DONE") return;

  const pending = await prisma.emailCampaignRecipient.count({
    where: { campaignId, status: { in: ["PENDING", "SEND_FAILED", "SENDING"] } },
  });
  if (pending === 0) return;

  if (campaign.abSubject && !campaign.abWinner && campaign.abSampleSize > 0) {
    const sampled = await prisma.emailCampaignRecipient.count({
      where: { campaignId, sentAt: { not: null }, subjectVariant: { not: null } },
    });
    if (sampled >= campaign.abSampleSize) return;
  }

  const room = await remainingDailyCap(campaign);
  const delay =
    room <= 0
      ? secondsUntilTomorrowWindow(campaign.sendWindowStart)
      : secondsUntilSendWindow(campaign.sendWindowStart, campaign.sendWindowEnd);
  if (delay > 0) {
    await prisma.emailCampaign.update({
      where: { id: campaignId },
      data: { scheduledBatchAt: new Date(Date.now() + delay * 1000) },
    });
    return;
  }

  after(() => {
    void (async () => {
      await sleep(800);
      await processCampaignBatch(campaignId, "auto");
    })().catch((error) => reportError(error, "campaign-continue"));
  });
}

export type BatchOutcome = {
  ok: boolean;
  reason?: "NOT_FOUND" | "PAUSED" | "LOCKED" | "EMPTY" | "WINDOW" | "CAP" | "AB_SAMPLE" | "UNCONFIGURED" | "CIRCUIT";
  message?: string;
  processed?: number;
  failed?: number;
  status?: string;
  seconds?: number;
};

export async function processCampaignBatch(campaignId: string, source: "manual" | "auto" = "manual"): Promise<BatchOutcome> {
  const preview = await prisma.emailCampaign.findUnique({ where: { id: campaignId } });
  if (!preview) return { ok: false, reason: "NOT_FOUND", message: "Campanha não encontrada." };
  if (preview.status === "PAUSED") return { ok: false, reason: "PAUSED", message: "A campanha está pausada." };
  if (!resendConfigured()) {
    return { ok: false, reason: "UNCONFIGURED", message: "Falta RESEND_API_KEY." };
  }

  const room = await remainingDailyCap(preview);
  const windowDelay = secondsUntilSendWindow(preview.sendWindowStart, preview.sendWindowEnd);
  if (source === "auto" && (room <= 0 || windowDelay > 0)) {
    const delay = room <= 0 ? secondsUntilTomorrowWindow(preview.sendWindowStart) : windowDelay;
    await prisma.emailCampaign.update({
      where: { id: campaignId },
      data: { scheduledBatchAt: new Date(Date.now() + delay * 1000) },
    });
    return {
      ok: false,
      reason: room <= 0 ? "CAP" : "WINDOW",
      seconds: delay,
      message: room <= 0 ? "O teto de envios de hoje já foi atingido." : "Fora da janela de envio.",
    };
  }
  if (room <= 0) {
    const sent = await prisma.emailCampaignRecipient.count({ where: { campaignId, sentAt: { not: null } } });
    await prisma.emailCampaign.update({
      where: { id: campaignId },
      data: {
        lastError: "DAILY_CAP",
        status: sent > 0 ? "PAUSED" : "DRAFT",
        batchLockAt: null,
        scheduledBatchAt: new Date(Date.now() + secondsUntilTomorrowWindow(preview.sendWindowStart) * 1000),
      },
    });
    return { ok: false, reason: "CAP", message: "O teto de envios de hoje já foi atingido. A campanha ficou pausada." };
  }
  if (windowDelay > 0) {
    await prisma.emailCampaign.update({
      where: { id: campaignId },
      data: { scheduledBatchAt: new Date(Date.now() + windowDelay * 1000) },
    });
    return {
      ok: false,
      reason: "WINDOW",
      seconds: windowDelay,
      message: `A janela de envio é das ${preview.sendWindowStart}h às ${preview.sendWindowEnd}h, horário de Brasília.`,
    };
  }

  const pending = await prisma.emailCampaignRecipient.count({
    where: { campaignId, status: { in: ["PENDING", "SEND_FAILED", "SENDING"] } },
  });
  if (pending === 0) {
    await prisma.emailCampaign.update({
      where: { id: campaignId },
      data: { status: "DONE", batchLockAt: null, lastError: null },
    });
    return { ok: false, reason: "EMPTY", message: "Não há destinatários pendentes." };
  }

  if (!(await claimCampaignBatchLock(campaignId))) {
    return { ok: false, reason: "LOCKED", message: "Um lote já está saindo." };
  }

  const api = resend();
  if (!api) {
    await releaseCampaignBatchLock(campaignId);
    return { ok: false, reason: "UNCONFIGURED", message: "Falta RESEND_API_KEY." };
  }

  let processed = 0;
  let failed = 0;
  let circuitTripped = false;
  let abPaused = false;

  try {
    const campaign = await prisma.emailCampaign.findUnique({ where: { id: campaignId } });
    if (!campaign || campaign.status === "PAUSED") {
      return { ok: false, reason: "PAUSED", message: "A campanha está pausada." };
    }

    const take = Math.min(campaign.batchSize, room);
    const claimStale = new Date(Date.now() - CLAIM_STALE_MS);
    const recipients = await prisma.emailCampaignRecipient.findMany({
      where: {
        campaignId,
        OR: [
          { status: { in: ["PENDING", "SEND_FAILED"] } },
          { status: "SENDING", claimedAt: { lt: claimStale } },
        ],
      },
      orderBy: { createdAt: "asc" },
      take,
    });

    if (recipients.length === 0) {
      await prisma.emailCampaign.update({
        where: { id: campaignId },
        data: { status: "DONE", batchLockAt: null },
      });
      return { ok: true, processed: 0, failed: 0, status: "DONE" };
    }

    const maxBatch = await prisma.emailCampaignRecipient.aggregate({
      where: { campaignId, batchNumber: { not: null } },
      _max: { batchNumber: true },
    });
    const batchNumber = (maxBatch._max.batchNumber ?? 0) + 1;
    let sampled = campaign.abSubject
      ? await prisma.emailCampaignRecipient.count({
          where: { campaignId, sentAt: { not: null }, subjectVariant: { not: null } },
        })
      : 0;

    for (const recipient of recipients) {
      if (await isCampaignPaused(campaignId)) break;

      const suppressed = await prisma.emailSuppression.findUnique({
        where: { email: recipient.email.toLowerCase() },
        select: { reason: true },
      });
      if (suppressed) {
        await prisma.emailCampaignRecipient.update({
          where: { id: recipient.id },
          data: { status: "SUPPRESSED", errorMessage: suppressed.reason, claimedAt: null },
        });
        continue;
      }

      let variant: "A" | "B" | null = null;
      if (campaign.abSubject && campaign.abSampleSize > 0) {
        if (!campaign.abWinner) {
          if (sampled >= campaign.abSampleSize) {
            await prisma.emailCampaign.update({
              where: { id: campaignId },
              data: { status: "PAUSED", lastError: "AB_SAMPLE", batchLockAt: null },
            });
            abPaused = true;
            break;
          }
          variant = sampled % 2 === 0 ? "A" : "B";
        } else {
          variant = campaign.abWinner === "B" ? "B" : "A";
        }
      }

      const claim = await prisma.emailCampaignRecipient.updateMany({
        where: {
          id: recipient.id,
          OR: [
            { status: { in: ["PENDING", "SEND_FAILED"] } },
            { status: "SENDING", claimedAt: { lt: claimStale } },
          ],
        },
        data: { status: "SENDING", claimedAt: new Date() },
      });
      if (claim.count === 0) continue;

      const subjectSource = variant === "B" && campaign.abSubject ? campaign.abSubject : campaign.subject;
      processed += 1;
      try {
        const rendered = renderCampaignEmail({
          subject: subjectSource,
          bodyHtml: campaign.bodyHtml,
          preheader: campaign.preheader,
          name: recipient.name,
          email: recipient.email,
          destinationUrl: campaign.destinationUrl,
          fromName: campaign.fromName,
          token: recipient.token,
        });
        const unsubscribeUrl = `${siteUrl()}/campanha/sair?token=${encodeURIComponent(recipient.token)}`;
        const sent = await api.emails.send(
          {
            from: rendered.from,
            to: [recipient.email],
            replyTo: campaignReplyTo(campaign.replyTo),
            subject: rendered.subject,
            html: rendered.html,
            text: rendered.text,
            headers: {
              "List-Unsubscribe": `<${unsubscribeUrl}>`,
              "List-Unsubscribe-Post": "List-Unsubscribe=One-Click",
            },
            tags: [{ name: "campaign", value: campaignId }],
          },
          { idempotencyKey: `campaign/${recipient.id}/${recipient.attemptCount}` },
        );
        if (sent.error || !sent.data?.id) throw new Error(sent.error?.message || "Falha no envio");

        await prisma.emailCampaignRecipient.update({
          where: { id: recipient.id },
          data: {
            status: "SENT",
            sentAt: new Date(),
            batchNumber,
            errorMessage: null,
            resendEmailId: sent.data.id,
            subjectVariant: variant,
            claimedAt: null,
          },
        });
        if (variant && !campaign.abWinner) sampled += 1;
      } catch (error) {
        failed += 1;
        const message = error instanceof Error ? error.message : "Falha no envio";
        reportError(error, "campaign-send");
        await prisma.emailCampaignRecipient.update({
          where: { id: recipient.id },
          data: {
            status: "SEND_FAILED",
            errorMessage: message.slice(0, 500),
            batchNumber,
            attemptCount: { increment: 1 },
            claimedAt: null,
          },
        });
      }

      if (processed >= CIRCUIT_BREAKER_MIN && failed / processed > CIRCUIT_BREAKER_RATE) {
        const rate = Math.round((failed / processed) * 100);
        await prisma.emailCampaign.update({
          where: { id: campaignId },
          data: {
            status: "PAUSED",
            lastError: `Lote pausado: ${rate}% dos envios falharam. Confira o Resend antes de retomar.`,
            batchLockAt: null,
          },
        });
        circuitTripped = true;
        break;
      }

      await sleep(400 + Math.random() * 250);
    }

    if (!circuitTripped && !abPaused) await finalizeCampaignStatus(campaignId);
  } finally {
    if (!circuitTripped && !abPaused) {
      await releaseCampaignBatchLock(campaignId).catch(() => undefined);
    }
  }

  if (!circuitTripped && !abPaused) await maybeAutoContinue(campaignId);

  const status = await prisma.emailCampaign.findUnique({ where: { id: campaignId }, select: { status: true, lastError: true } });
  if (abPaused) {
    return {
      ok: true,
      reason: "AB_SAMPLE",
      processed,
      failed,
      status: "PAUSED",
      message: "A amostra do teste de assunto foi enviada. Escolha o assunto vencedor para continuar.",
    };
  }
  if (circuitTripped) {
    return {
      ok: false,
      reason: "CIRCUIT",
      processed,
      failed,
      status: "PAUSED",
      message: status?.lastError || "O lote foi pausado por excesso de falhas.",
    };
  }
  return { ok: true, processed, failed, status: status?.status || "SENDING" };
}

export async function resumeCampaign(campaignId: string) {
  const campaign = await prisma.emailCampaign.findUnique({ where: { id: campaignId } });
  if (!campaign) return { ok: false as const, error: "Campanha não encontrada." };
  if (campaign.status !== "PAUSED") return { ok: false as const, error: "A campanha não está pausada." };
  if (campaign.lastError === "AB_SAMPLE" && !campaign.abWinner) {
    return { ok: false as const, error: "Escolha o assunto vencedor antes de retomar." };
  }
  const [sentCount, pendingCount] = await Promise.all([
    prisma.emailCampaignRecipient.count({ where: { campaignId, sentAt: { not: null } } }),
    prisma.emailCampaignRecipient.count({
      where: { campaignId, status: { in: ["PENDING", "SEND_FAILED", "SENDING"] } },
    }),
  ]);
  const newStatus = sentCount === 0 ? "DRAFT" : pendingCount > 0 ? "SENDING" : "DONE";
  await prisma.emailCampaign.update({
    where: { id: campaignId },
    data: { status: newStatus, lastError: null, batchLockAt: null },
  });
  return { ok: true as const, newStatus };
}

export async function chooseAbWinner(campaignId: string, winner: "A" | "B") {
  const campaign = await prisma.emailCampaign.findUnique({ where: { id: campaignId } });
  if (!campaign) return { ok: false as const, error: "Campanha não encontrada." };
  if (!campaign.abSubject) return { ok: false as const, error: "Esta campanha não tem teste de assunto." };
  const pending = await prisma.emailCampaignRecipient.count({
    where: { campaignId, status: { in: ["PENDING", "SEND_FAILED", "SENDING"] } },
  });
  const sent = await prisma.emailCampaignRecipient.count({ where: { campaignId, sentAt: { not: null } } });
  await prisma.emailCampaign.update({
    where: { id: campaignId },
    data: {
      abWinner: winner,
      lastError: null,
      status: pending === 0 ? "DONE" : sent > 0 ? "SENDING" : "DRAFT",
      batchLockAt: null,
    },
  });
  return { ok: true as const };
}

export async function sendCampaignTest(opts: {
  to: string;
  subject: string;
  bodyHtml: string;
  preheader?: string | null;
  destinationUrl?: string | null;
  fromName?: string | null;
  replyTo?: string | null;
}) {
  const api = resend();
  if (!api) return { ok: false as const, reason: "unconfigured" as const };
  const rendered = renderCampaignEmail({
    subject: opts.subject,
    bodyHtml: opts.bodyHtml,
    preheader: opts.preheader,
    name: "Ana Souza",
    email: opts.to,
    destinationUrl: opts.destinationUrl,
    fromName: opts.fromName,
    test: true,
  });
  const sent = await api.emails.send({
    from: rendered.from,
    to: [opts.to],
    replyTo: campaignReplyTo(opts.replyTo),
    subject: `[Teste] ${rendered.subject}`,
    html: rendered.html,
    text: rendered.text,
    tags: [{ name: "campaign", value: "test" }],
  });
  if (sent.error) {
    reportError(new Error(sent.error.message), "campaign-test");
    return { ok: false as const, reason: "failed" as const, message: sent.error.message };
  }
  return { ok: true as const };
}

export function unsubscribePage(message: string, status = 200) {
  const html = `<!DOCTYPE html>
<html lang="pt-BR">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<meta name="robots" content="noindex">
<title>Sair da lista — Ajoia Brasil</title>
</head>
<body style="margin:0;background:#111113;color:#f3efe6;font-family:Georgia,'Times New Roman',serif;">
<main style="max-width:32rem;margin:0 auto;padding:64px 24px;">
<p style="font-family:Arial,sans-serif;font-size:11px;letter-spacing:0.18em;text-transform:uppercase;color:#e8c56b;">Ajoia Brasil</p>
<h1 style="font-weight:normal;font-size:36px;line-height:1.15;">Lista</h1>
<p style="font-size:18px;line-height:1.55;color:#d9d3c7;">${message}</p>
</main>
</body>
</html>`;
  return new Response(html, { status, headers: { "Content-Type": "text/html; charset=utf-8" } });
}

export async function renderUnsubscribePage(token: string) {
  if (!token.trim()) return unsubscribePage("O link não é válido. Nada foi alterado.", 400);
  const recipient = await prisma.emailCampaignRecipient.findUnique({
    where: { token: token.trim() },
    select: { status: true, optedOutAt: true },
  });
  if (!recipient) return unsubscribePage("O link não é válido ou já expirou. Nada foi alterado.", 404);
  if (recipient.status === "OPTED_OUT" || recipient.optedOutAt) {
    return unsubscribePage("Este endereço já estava fora da lista. Não enviaremos novas campanhas para ele.");
  }
  const action = `/campanha/sair?token=${encodeURIComponent(token.trim())}`;
  const html = `<!DOCTYPE html>
<html lang="pt-BR">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<meta name="robots" content="noindex">
<title>Sair da lista — Ajoia Brasil</title>
</head>
<body style="margin:0;background:#111113;color:#f3efe6;font-family:Georgia,'Times New Roman',serif;">
<main style="max-width:32rem;margin:0 auto;padding:64px 24px;">
<p style="font-family:Arial,sans-serif;font-size:11px;letter-spacing:0.18em;text-transform:uppercase;color:#e8c56b;">Ajoia Brasil</p>
<h1 style="font-weight:normal;font-size:36px;line-height:1.15;">Sair da lista</h1>
<p style="font-size:18px;line-height:1.55;color:#d9d3c7;">Confirme para deixar de receber campanhas da Ajoia Brasil neste endereço. Se ele também estiver na newsletter, sai das duas.</p>
<form method="POST" action="${escapeHtml(action)}">
<button type="submit" style="margin-top:24px;background:#e8c56b;color:#111113;border:0;padding:14px 18px;font-family:Arial,sans-serif;font-size:12px;font-weight:bold;letter-spacing:0.14em;text-transform:uppercase;cursor:pointer;">Confirmar saída</button>
</form>
</main>
</body>
</html>`;
  return new Response(html, { status: 200, headers: { "Content-Type": "text/html; charset=utf-8" } });
}

export async function processCampaignUnsubscribe(token: string) {
  if (!token.trim()) return unsubscribePage("O link não é válido. Nada foi alterado.", 400);
  const recipient = await prisma.emailCampaignRecipient.findUnique({
    where: { token: token.trim() },
    select: { id: true, email: true, status: true, campaignId: true, optedOutAt: true },
  });
  if (!recipient) return unsubscribePage("O link não é válido ou já expirou. Nada foi alterado.", 404);
  if (recipient.status !== "OPTED_OUT" && !recipient.optedOutAt) {
    await prisma.emailCampaignRecipient.update({
      where: { id: recipient.id },
      data: { status: "OPTED_OUT", optedOutAt: new Date(), claimedAt: null },
    });
    await suppressEmail(recipient.email, "UNSUBSCRIBE", { campaignId: recipient.campaignId });
    const subscriber = await prisma.newsletterSubscriber.findUnique({ where: { email: recipient.email } });
    if (subscriber) {
      const removed = await removeNewsletterSubscriber(subscriber.email);
      if (removed.ok || removed.reason === "unconfigured") {
        await prisma.newsletterSubscriber.delete({ where: { id: subscriber.id } }).catch(() => undefined);
      }
    }
  }
  return unsubscribePage("Você saiu da lista. Este endereço não recebe novas campanhas da Ajoia Brasil.");
}

export function describeLastError(code: string | null) {
  if (!code) return "";
  if (code === "DAILY_CAP") return "O teto de envios de hoje foi atingido.";
  if (code === "AB_SAMPLE") return "A amostra do teste de assunto terminou. Escolha o vencedor.";
  return code;
}

export { batchMinutes };
