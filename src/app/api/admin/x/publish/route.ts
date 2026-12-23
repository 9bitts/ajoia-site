import { NextResponse } from "next/server";
import { z } from "zod";
import { getArticleBySlug } from "@/lib/articles";
import { recordAudit } from "@/lib/audit";
import { prisma } from "@/lib/db";
import { getSectionImage } from "@/lib/images";
import { clientIp, isRateLimited } from "@/lib/rate-limit";
import { absoluteUrl } from "@/lib/site-url";
import { connectionToken, updateXTokens } from "@/lib/social/accounts";
import { weightedLength } from "@/lib/social/copy";
import { publicError, SocialError, TokenExpired } from "@/lib/social/errors";
import { requireAdmin } from "@/lib/social/guard";
import { createXPost, refreshX, uploadXImage } from "@/lib/social/x";
import { renderXCard } from "@/lib/x-card";
import { xDeskCaption } from "@/lib/x-copy";
import { xPublishedSince } from "@/lib/x-desk";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 60;

const schema = z.object({
  articleId: z.string().min(1).max(80),
  text: z.string().max(500).optional(),
  confirm: z.boolean().optional(),
});

async function readyX() {
  const conn = await connectionToken("X");
  if (!conn) throw new SocialError("O X ainda não está conectado. Abra Redes e conecte.");
  if (!conn.expiresAt || conn.expiresAt.getTime() > Date.now() + 60_000) return conn;
  return renewX(conn);
}

async function renewX(conn: { accountName: string; refreshToken: string | null }) {
  if (!conn.refreshToken) {
    throw new SocialError("A sessão do X expirou. Conecte de novo em Redes.");
  }
  const next = await refreshX(conn.refreshToken);
  const expiresAt = next.expires_in ? new Date(Date.now() + next.expires_in * 1000) : null;
  const refreshToken = next.refresh_token || conn.refreshToken;
  await updateXTokens({
    accessToken: next.access_token,
    refreshToken,
    expiresAt,
  });
  return {
    accountName: conn.accountName,
    accessToken: next.access_token,
    refreshToken,
    expiresAt,
  };
}

export async function POST(req: Request) {
  const gate = await requireAdmin(req);
  if (!gate.ok) return gate.response;

  if (await isRateLimited(`x-publish:${gate.session.user.id}`, 20, 60 * 60 * 1000)) {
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
      { error: "Publique a matéria no site antes de enviar ao X." },
      { status: 400 },
    );
  }
  if (!xPublishedSince(article.publishedAt, article.createdAt)) {
    return NextResponse.json({ error: "Esta matéria é anterior à sessão X." }, { status: 400 });
  }
  if (!article.imageUrl) {
    return NextResponse.json(
      { error: "Inclua a foto de capa da matéria antes de postar no X." },
      { status: 400 },
    );
  }

  const previous = await prisma.socialPublication.findFirst({
    where: { articleId: article.id, network: "X", ok: true },
    orderBy: { createdAt: "desc" },
  });
  if (previous && !parsed.data.confirm) {
    return NextResponse.json(
      { needsConfirm: true, previousUrl: previous.externalUrl },
      { status: 409 },
    );
  }

  const fallback = xDeskCaption(absoluteUrl(`/artigo/${article.slug}`));
  const caption = (parsed.data.text || fallback).replace(/\u0000/g, "").trim();
  if (!caption) {
    return NextResponse.json({ error: "Escreva o texto antes de publicar." }, { status: 400 });
  }
  if (weightedLength(caption) > 280) {
    return NextResponse.json(
      { error: "O texto passa de 280 caracteres. O link conta 23." },
      { status: 400 },
    );
  }

  try {
    const publicArticle = await getArticleBySlug(article.slug);
    if (!publicArticle) throw new SocialError("A matéria não está no ar.");
    const jpeg = await renderXCard({
      title: publicArticle.title,
      authorName: publicArticle.authorName,
      imageSrc: publicArticle.image,
      fallbackSrc: getSectionImage(publicArticle.section),
    });

    let conn = await readyX();
    const post = async () => {
      const mediaId = await uploadXImage(conn.accessToken, jpeg);
      return createXPost(conn.accessToken, caption, conn.accountName, mediaId);
    };

    let posted;
    try {
      posted = await post();
    } catch (error) {
      if (!(error instanceof TokenExpired) || !conn.refreshToken) throw error;
      conn = await renewX(conn);
      posted = await post();
    }

    await prisma.socialPublication.create({
      data: {
        articleId: article.id,
        network: "X",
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
      detail: `X ${posted.url || posted.id}`.slice(0, 200),
      ip: clientIp(req),
    });
    return NextResponse.json({ url: posted.url, id: posted.id, text: caption });
  } catch (error) {
    const message = publicError(error, "Não foi possível publicar.");
    await prisma.socialPublication
      .create({
        data: {
          articleId: article.id,
          network: "X",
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
      detail: "X falhou",
      ip: clientIp(req),
    });
    return NextResponse.json({ error: message }, { status: 400 });
  }
}
