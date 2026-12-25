import { NextResponse } from "next/server";
import { auth } from "@/auth";
import { resolveArticleAuthor } from "@/lib/article-author";
import { articleInputError, articleInputSchema, articleSeoData, principalConflict } from "@/lib/article-input";
import { editorPlainText } from "@/lib/article-editor-html";
import { sanitizeStoredBody } from "@/lib/article-html";
import { syncArticleSurfaces } from "@/lib/article-publish";
import { recordAudit } from "@/lib/audit";
import { prisma } from "@/lib/db";
import { resolveArticleStatus } from "@/lib/editorial";
import { parseGalleryJson, replaceArticleGallery, galleryJson, sanitizeGallery } from "@/lib/gallery";
import { imageUrlError } from "@/lib/image-url";
import { collectUploadUrls, releaseUnusedUploads } from "@/lib/media";
import { sendPortalMail } from "@/lib/mail";
import { announcePublishedArticle } from "@/lib/news-alert";
import { clientIp } from "@/lib/rate-limit";
import { rememberSlug } from "@/lib/redirects";
import { rejectCrossOrigin } from "@/lib/same-origin";
import { publishSeoError } from "@/lib/seo-rules";
import { isSectionSlug, normalizeSecondarySections, secondarySectionsError } from "@/lib/sections";
import { slugify } from "@/lib/slug";

type Params = { params: Promise<{ id: string }> };

async function canEdit(articleAuthorId: string, userId: string, role: string) {
  return role === "ADMIN" || articleAuthorId === userId;
}

export async function GET(_req: Request, { params }: Params) {
  const session = await auth();
  if (!session?.user) {
    return NextResponse.json({ error: "Não autenticado" }, { status: 401 });
  }

  const { id } = await params;
  const article = await prisma.article.findUnique({
    where: { id },
    include: { author: { select: { name: true, slug: true } } },
  });

  if (!article) {
    return NextResponse.json({ error: "Não encontrado" }, { status: 404 });
  }

  if (!(await canEdit(article.authorId, session.user.id, session.user.role))) {
    return NextResponse.json({ error: "Sem permissão" }, { status: 403 });
  }

  return NextResponse.json({ article });
}

export async function PUT(req: Request, { params }: Params) {
  const origin = rejectCrossOrigin(req);
  if (origin) return origin;

  const session = await auth();
  if (!session?.user) {
    return NextResponse.json({ error: "Não autenticado" }, { status: 401 });
  }

  const { id } = await params;
  const existing = await prisma.article.findUnique({
    where: { id },
    include: { author: { select: { slug: true } } },
  });
  if (!existing) {
    return NextResponse.json({ error: "Não encontrado" }, { status: 404 });
  }
  if (!(await canEdit(existing.authorId, session.user.id, session.user.role))) {
    return NextResponse.json({ error: "Sem permissão" }, { status: 403 });
  }

  const json = await req.json();
  const parsed = articleInputSchema.safeParse(json);
  if (!parsed.success) {
    return NextResponse.json({ error: articleInputError(parsed.error) }, { status: 400 });
  }

  const data = parsed.data;
  const imageError = imageUrlError(data.imageUrl);
  if (imageError) return NextResponse.json({ error: imageError }, { status: 400 });
  if (!isSectionSlug(data.section)) {
    return NextResponse.json({ error: "Seção inválida" }, { status: 400 });
  }
  const secondaryError = secondarySectionsError(data.section, data.secondarySections);
  if (secondaryError) {
    return NextResponse.json({ error: secondaryError }, { status: 400 });
  }
  const secondarySections = normalizeSecondarySections(
    data.section,
    data.secondarySections ?? existing.secondarySections
  );
  const galleryResult = sanitizeGallery(data.gallery ?? null);
  if (galleryResult.error) {
    return NextResponse.json({ error: galleryResult.error }, { status: 400 });
  }

  const body = sanitizeStoredBody(data.body);
  const proposedSlug = data.slug ? slugify(data.slug) : existing.slug;

  if (session.user.role !== "ADMIN" && existing.status === "PUBLISHED") {
    const revision = await prisma.articleRevision.upsert({
      where: { articleId: id },
      create: {
        articleId: id,
        title: data.title,
        dek: data.dek,
        showDek: Boolean(data.showDek),
        body,
        section: data.section,
        slug: proposedSlug,
        imageUrl: data.imageUrl || null,
        imageAlt: data.imageAlt.trim(),
        seoTitle: data.seoTitle.trim(),
        seoDescription: data.seoDescription.trim(),
        isOpinion: Boolean(data.isOpinion),
        secondarySections,
        galleryJson: galleryJson(galleryResult.items),
      },
      update: {
        title: data.title,
        dek: data.dek,
        showDek: Boolean(data.showDek),
        body,
        section: data.section,
        slug: proposedSlug,
        imageUrl: data.imageUrl || null,
        imageAlt: data.imageAlt.trim(),
        seoTitle: data.seoTitle.trim(),
        seoDescription: data.seoDescription.trim(),
        isOpinion: Boolean(data.isOpinion),
        secondarySections,
        galleryJson: galleryJson(galleryResult.items),
      },
    });
    await recordAudit({
      action: "article.revision",
      actorId: session.user.id,
      actorEmail: session.user.email,
      targetType: "article",
      targetId: id,
      detail: existing.slug,
      ip: clientIp(req),
    });
    return NextResponse.json({ article: existing, revision, proposal: true });
  }

  const resolved = await resolveArticleStatus({
    role: session.user.role,
    userId: session.user.id,
    requested: data.status,
  });
  if ("error" in resolved) {
    return NextResponse.json(
      { error: resolved.error },
      { status: resolved.statusCode }
    );
  }

  const seoError = publishSeoError({
    status: resolved.status,
    title: data.title,
    bodyText: editorPlainText(data.body),
    dek: data.dek,
    seoDescription: data.seoDescription,
    imageAlt: data.imageAlt,
    imageUrl: data.imageUrl,
    section: data.section,
    isOpinion: data.isOpinion,
    authorId: data.authorId || existing.authorId,
    requireAuthor: session.user.role === "ADMIN",
  });
  if (seoError) {
    return NextResponse.json({ error: seoError }, { status: 400 });
  }
  const coverError = principalConflict({
    role: session.user.role,
    principal: data.principal,
    noindex: session.user.role === "ADMIN" ? data.noindex : existing.noindex,
    status: resolved.status,
  });
  if (coverError) {
    return NextResponse.json({ error: coverError }, { status: 400 });
  }

  const author = await resolveArticleAuthor({
    role: session.user.role,
    actorId: session.user.id,
    requestedAuthorId: data.authorId,
    currentAuthorId: existing.authorId,
  });
  if ("error" in author) {
    return NextResponse.json({ error: author.error }, { status: author.statusCode });
  }

  let slug = existing.slug;
  if (data.slug && data.slug !== existing.slug) {
    const candidate = slugify(data.slug);
    const taken = await prisma.article.findFirst({
      where: { slug: candidate, NOT: { id } },
    });
    if (taken) {
      return NextResponse.json({ error: "Slug já em uso" }, { status: 409 });
    }
    slug = candidate;
  }

  const becomingPublished =
    resolved.status === "PUBLISHED" && existing.status !== "PUBLISHED";

  const article = await prisma.$transaction(async (tx) => {
    if (slug !== existing.slug && existing.status === "PUBLISHED") {
      await rememberSlug(tx, existing.slug, slug);
    }
    if (
      session.user.role === "ADMIN" &&
      data.principal &&
      resolved.status === "PUBLISHED"
    ) {
      await tx.article.updateMany({
        where: { principal: true, status: "PUBLISHED", NOT: { id } },
        data: { principal: false },
      });
    }
    const enteringPending =
      session.user.role !== "ADMIN" &&
      resolved.status === "PENDING" &&
      existing.status !== "PENDING";
    const featured = session.user.role === "ADMIN"
      ? Boolean(data.featured)
      : enteringPending
        ? false
        : existing.featured;
    if (session.user.role === "ADMIN" && featured && resolved.status === "PUBLISHED") {
      await tx.article.updateMany({
        where: { featured: true, status: "PUBLISHED", NOT: { id } },
        data: { featured: false },
      });
    }
    const updated = await tx.article.update({
      where: { id },
      data: {
        title: data.title,
        dek: data.dek,
        showDek: Boolean(data.showDek),
        body,
        section: data.section,
        secondarySections,
        status: resolved.status,
        slug,
        authorId: author.authorId,
        imageUrl: data.imageUrl ?? null,
        featured,
        principal:
          session.user.role === "ADMIN"
            ? Boolean(data.principal ?? existing.principal)
            : enteringPending
              ? true
              : existing.principal,
        breaking:
          session.user.role === "ADMIN"
            ? Boolean(data.breaking)
            : existing.breaking,
        publishedAt: becomingPublished
          ? new Date()
          : resolved.status === "PUBLISHED"
            ? existing.publishedAt
            : null,
        ...articleSeoData(data, session.user.role, existing.noindex),
      },
      include: { author: { select: { slug: true } } },
    });
    if (data.gallery) {
      await replaceArticleGallery(tx, id, galleryResult.items);
    }
    return updated;
  });

  await prisma.articleRevision.deleteMany({ where: { articleId: id } });

  syncArticleSurfaces({
    slug: article.slug,
    previousSlug: existing.slug,
    section: article.section,
    previousSection: existing.section,
    sections: article.secondarySections,
    previousSections: existing.secondarySections,
    authorSlug: article.author.slug,
    previousAuthorSlug: existing.author.slug,
    status: article.status,
  });

  if (author.authorId !== existing.authorId) {
    await recordAudit({
      action: "article.author",
      actorId: session.user.id,
      actorEmail: session.user.email,
      targetType: "article",
      targetId: article.id,
      detail: `${existing.author.slug} → ${article.author.slug}`,
      ip: clientIp(req),
    });
  }

  if (article.status === "PUBLISHED") {
    await recordAudit({
      action: "article.publish",
      actorId: session.user.id,
      actorEmail: session.user.email,
      targetType: "article",
      targetId: article.id,
      detail: article.slug,
      ip: clientIp(req),
    });
    if (becomingPublished) {
      void sendPortalMail({
        subject: `[Publicação] ${article.title}`,
        text: `${session.user.name} publicou ${article.slug}.`,
      });
      if (!article.noindex) {
        announcePublishedArticle({ title: article.title, slug: article.slug });
      }
    }
  }

  return NextResponse.json({ article });
}

export async function DELETE(req: Request, { params }: Params) {
  const origin = rejectCrossOrigin(req);
  if (origin) return origin;

  const session = await auth();
  if (!session?.user) {
    return NextResponse.json({ error: "Não autenticado" }, { status: 401 });
  }

  const { id } = await params;
  const existing = await prisma.article.findUnique({
    where: { id },
    include: {
      author: { select: { slug: true } },
      gallery: { select: { url: true } },
      revision: { select: { imageUrl: true, body: true, galleryJson: true } },
    },
  });
  if (!existing) {
    return NextResponse.json({ error: "Não encontrado" }, { status: 404 });
  }
  if (!(await canEdit(existing.authorId, session.user.id, session.user.role))) {
    return NextResponse.json({ error: "Sem permissão" }, { status: 403 });
  }
  if (session.user.role !== "ADMIN" && existing.status === "PUBLISHED") {
    return NextResponse.json(
      { error: "Matéria publicada só pode ser retirada pelos editores." },
      { status: 403 }
    );
  }

  const uploadUrls = collectUploadUrls({
    imageUrl: existing.imageUrl,
    body: existing.body,
    galleryUrls: [
      ...existing.gallery.map((item) => item.url),
      ...(existing.revision
        ? [
            existing.revision.imageUrl || "",
            ...parseGalleryJson(existing.revision.galleryJson).map((item) => item.url),
          ]
        : []),
    ],
  });
  if (existing.revision?.body) {
    uploadUrls.push(
      ...collectUploadUrls({ body: existing.revision.body }).filter((url) => !uploadUrls.includes(url)),
    );
  }

  await prisma.article.delete({ where: { id } });
  await releaseUnusedUploads(uploadUrls);
  await recordAudit({
    action: "article.delete",
    actorId: session.user.id,
    actorEmail: session.user.email,
    targetType: "article",
    targetId: id,
    detail: existing.slug,
    ip: clientIp(req),
  });
  syncArticleSurfaces({
    slug: existing.slug,
    section: existing.section,
    sections: existing.secondarySections,
    authorSlug: existing.author.slug,
    status: "DRAFT",
  });
  return NextResponse.json({ ok: true });
}
