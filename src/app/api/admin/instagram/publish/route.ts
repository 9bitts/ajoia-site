import { NextResponse } from "next/server";
import { z } from "zod";
import { recordAudit } from "@/lib/audit";
import { prisma } from "@/lib/db";
import { INSTAGRAM_CAPTION } from "@/lib/instagram-copy";
import { instagramImagePath, instagramPublishedSince } from "@/lib/instagram-desk";
import { clientIp, isRateLimited } from "@/lib/rate-limit";
import { absoluteUrl } from "@/lib/site-url";
import { connectionToken } from "@/lib/social/accounts";
import { publicError, SocialError } from "@/lib/social/errors";
import { requireAdmin } from "@/lib/social/guard";
import { postToInstagram } from "@/lib/social/meta";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 60;

const schema = z.object({
  articleId: z.string().min(1).max(80),
  text: z.string().max(2200).optional(),
  confirm: z.boolean().optional(),
});

export async function POST(req: Request) {
  const gate = await requireAdmin(req);
  if (!gate.ok) return gate.response;

  if (await isRateLimited(`instagram-publish:${gate.session.user.id}`, 20, 60 * 60 * 1000)) {
    return NextResponse.json(
      { error: "Muitas publicações em pouco tempo. Tente de novo mais tarde." },
      { status: 429 },
    );
  }

  const parsed = schema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: "Dados inválidos" }, { status: 400 });

  const article = await prisma.article.findUnique({
    where: { id: parsed.data.articleId },
    select: {
      id: true,
      slug: true,
      status: true,
      imageUrl: true,
      publishedAt: true,
      createdAt: true,
    },
  });
  if (!article) return NextResponse.json({ error: "Não encontrado" }, { status: 404 });
  if (article.status !== "PUBLISHED") {
    return NextResponse.json(
      { error: "Publique a matéria no site antes de enviar ao Instagram." },
      { status: 400 },
    );
  }
  if (!instagramPublishedSince(article.publishedAt, article.createdAt)) {
    return NextResponse.json(
      { error: "Esta matéria é anterior à sessão Instagram." },
      { status: 400 },
    );
  }
  if (!article.imageUrl) {
    return NextResponse.json(
      { error: "Inclua a foto de capa da matéria antes de postar no Instagram." },
      { status: 400 },
    );
  }

  const previous = await prisma.socialPublication.findFirst({
    where: { articleId: article.id, network: "INSTAGRAM", ok: true },
    orderBy: { createdAt: "desc" },
  });
  if (previous && !parsed.data.confirm) {
    return NextResponse.json(
      { needsConfirm: true, previousUrl: previous.externalUrl },
      { status: 409 },
    );
  }

  const caption = (parsed.data.text || INSTAGRAM_CAPTION).replace(/\u0000/g, "").trim();
  if (!caption) {
    return NextResponse.json({ error: "Escreva o texto antes de publicar." }, { status: 400 });
  }

  try {
    const conn = await connectionToken("INSTAGRAM");
    if (!conn) {
      throw new SocialError(
        "O Instagram ainda não está conectado. A conta precisa ser profissional e estar vinculada à Página.",
      );
    }
    const image = absoluteUrl(instagramImagePath(article.slug));
    if (!image.startsWith("https://")) {
      throw new SocialError(
        "O Instagram só baixa a foto com o site em https. Publique a partir do portal no ar.",
      );
    }
    const posted = await postToInstagram(conn.accountId, conn.accessToken, image, caption);
    await prisma.socialPublication.create({
      data: {
        articleId: article.id,
        network: "INSTAGRAM",
        text: caption.slice(0, 5000),
        externalId: posted.id,
        externalUrl: posted.url,
        ok: true,
      },
    });
    await recordAudit({
      action: "social.publish",
      actorId: gate.session.user.id,
      actorEmail: gate.session.user.email,
      targetType: "article",
      targetId: article.id,
      detail: `INSTAGRAM ${posted.url || posted.id}`.slice(0, 200),
      ip: clientIp(req),
    });
    return NextResponse.json({ url: posted.url, id: posted.id, text: caption });
  } catch (error) {
    const message = publicError(error, "Não foi possível publicar.");
    await prisma.socialPublication
      .create({
        data: {
          articleId: article.id,
          network: "INSTAGRAM",
          text: caption.slice(0, 5000),
          ok: false,
          error: message,
        },
      })
      .catch(() => undefined);
    await recordAudit({
      action: "social.publish",
      actorId: gate.session.user.id,
      actorEmail: gate.session.user.email,
      targetType: "article",
      targetId: article.id,
      detail: "INSTAGRAM falhou",
      ip: clientIp(req),
    });
    return NextResponse.json({ error: message }, { status: 400 });
  }
}
