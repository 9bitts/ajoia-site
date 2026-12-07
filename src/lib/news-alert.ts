import { after } from "next/server";
import { sendNotification, setVapidDetails } from "web-push";
import { siteConfig } from "@/data/site";
import { prisma } from "@/lib/db";
import { reportError } from "@/lib/report-error";

function subject() {
  return process.env.VAPID_SUBJECT?.trim() || `mailto:${siteConfig.email}`;
}

let tableReady: Promise<void> | null = null;

/** Cria a tabela se o banco ainda não passou pelo prisma db push. */
export function ensurePushSubscriptions() {
  tableReady ??= prisma
    .$executeRawUnsafe(`
      CREATE TABLE IF NOT EXISTS "PushSubscription" (
        "id" TEXT NOT NULL,
        "endpoint" TEXT NOT NULL,
        "p256dh" TEXT NOT NULL,
        "auth" TEXT NOT NULL,
        "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
        "updatedAt" TIMESTAMP(3) NOT NULL,
        CONSTRAINT "PushSubscription_pkey" PRIMARY KEY ("id")
      )
    `)
    .then(() =>
      prisma.$executeRawUnsafe(`
        CREATE UNIQUE INDEX IF NOT EXISTS "PushSubscription_endpoint_key"
        ON "PushSubscription"("endpoint")
      `),
    )
    .then(() => undefined);
  return tableReady;
}

export function newsAlertKeys() {
  const publicKey = process.env.VAPID_PUBLIC_KEY?.trim() || "";
  const privateKey = process.env.VAPID_PRIVATE_KEY?.trim() || "";
  if (!publicKey || !privateKey) return null;
  return { publicKey, privateKey };
}

export function announcePublishedArticle(article: { title: string; slug: string }) {
  const title = article.title.trim();
  const slug = article.slug.trim();
  if (!title || !slug || !newsAlertKeys()) return;
  after(() => deliverNewsAlert({ title, slug }));
}

function statusCode(error: unknown) {
  if (error && typeof error === "object" && "statusCode" in error) {
    const code = (error as { statusCode?: unknown }).statusCode;
    return typeof code === "number" ? code : 0;
  }
  return 0;
}

export async function deliverNewsAlert(article: { title: string; slug: string }) {
  const keys = newsAlertKeys();
  if (!keys) return;

  setVapidDetails(subject(), keys.publicKey, keys.privateKey);

  await ensurePushSubscriptions();
  const rows = await prisma.pushSubscription.findMany({
    select: { id: true, endpoint: true, p256dh: true, auth: true },
  });
  if (!rows.length) return;

  const payload = JSON.stringify({
    title: siteConfig.name,
    body: article.title.slice(0, 140),
    url: `/artigo/${article.slug}`,
  });

  const gone: string[] = [];
  let authFailed = false;

  for (let index = 0; index < rows.length; index += 25) {
    const slice = rows.slice(index, index + 25);
    await Promise.all(
      slice.map(async (row) => {
        try {
          await sendNotification(
            {
              endpoint: row.endpoint,
              keys: { p256dh: row.p256dh, auth: row.auth },
            },
            payload,
            { TTL: 60 * 60 * 12 },
          );
        } catch (error) {
          const status = statusCode(error);
          if (status === 404 || status === 410) {
            gone.push(row.id);
            return;
          }
          if ((status === 401 || status === 403) && !authFailed) {
            authFailed = true;
            reportError(error, "avisos");
          }
        }
      }),
    );
  }

  if (gone.length) {
    await prisma.pushSubscription.deleteMany({ where: { id: { in: gone } } });
  }
}
