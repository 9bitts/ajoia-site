"use client";

import { useRouter } from "next/navigation";
import { useEffect, useId, useMemo, useRef, useState, type ReactNode } from "react";
import { SeoBadge } from "@/components/admin/SeoBadge";
import { SeoPrep } from "@/components/admin/SeoPrep";
import { seoScore } from "@/lib/seo-score";
import {
  fitSearchText,
  fitSearchTitle,
  SEARCH_TITLE_SUFFIX,
  SEO_DESCRIPTION_MAX,
  SEO_DESCRIPTION_MIN,
  SEO_TITLE_MAX,
  SEO_TITLE_MIN,
  publishGaps,
  type PublishGap,
} from "@/lib/seo-rules";
import {
  SECTIONS,
  isSectionSlug,
  sectionDefaultsToOpinion,
  sectionMeta,
} from "@/lib/sections";
import { slugify } from "@/lib/slug";
import {
  captionForCover,
  composeImageCaption,
  formatImageBytes,
  readEmbeddedImageFile,
  visibleImageCaption,
} from "@/lib/image-facts";
import { uploadMedia, type UploadedMedia } from "@/lib/upload-client";
import { fileTooLargeMessage } from "@/lib/upload-limits";
import { BodyField } from "@/components/admin/BodyField";
import { CoverCrop } from "@/components/admin/CoverCrop";
import { editorPlainText } from "@/lib/article-editor-html";
import { GalleryFields } from "@/components/admin/GalleryFields";
import { ImagePrepNote } from "@/components/admin/ImagePrepNote";
import { MediaBrowser, type MediaAsset } from "@/components/admin/MediaBrowser";
import type { GalleryItem } from "@/lib/gallery";

type ArticleStatusValue = "DRAFT" | "PENDING" | "PUBLISHED";

type ArticleFormValues = {
  title: string;
  dek: string;
  showDek: boolean;
  body: string;
  section: string;
  status: ArticleStatusValue;
  featured: boolean;
  principal: boolean;
  breaking: boolean;
  imageUrl: string | null;
  imageAlt: string;
  seoTitle: string;
  seoDescription: string;
  noindex: boolean;
  isOpinion: boolean;
  slug: string;
  secondarySections: string[];
  gallery: GalleryItem[];
  authorId: string;
};

type ColumnistOption = {
  id: string;
  name: string;
  roleLabel: string;
  approved: boolean;
};

type Circulation = {
  networks: string[];
  inEdition: boolean;
};

type CheckItem = {
  state: "ready" | "gap" | "later";
  label: string;
  block: boolean;
};

type Props = {
  mode: "create" | "edit";
  articleId?: string;
  initial: ArticleFormValues;
  isAdmin?: boolean;
  accountApproved?: boolean;
  hasProposal?: boolean;
  author?: { name: string; email: string; approved: boolean } | null;
  columnists?: ColumnistOption[];
  circulation?: Circulation | null;
  search?: { summary: string; panel: ReactNode } | null;
};

export function ArticleForm({
  mode,
  articleId,
  initial,
  isAdmin,
  accountApproved = true,
  hasProposal = false,
  author,
  columnists = [],
  circulation = null,
  search = null,
}: Props) {
  const router = useRouter();
  const [form, setForm] = useState(initial);
  const [saving, setSaving] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [coverLibrary, setCoverLibrary] = useState(false);
  const [coverFile, setCoverFile] = useState<File | null>(null);
  const [openingCover, setOpeningCover] = useState(false);
  const [coverFacts, setCoverFacts] = useState<UploadedMedia | null>(null);
  const [coverSize, setCoverSize] = useState<{ width: number; height: number } | null>(null);
  const coverFactsRef = useRef<UploadedMedia | null>(null);
  const pendingImageText = useRef<Promise<{ caption: string; credit: string }>>(
    Promise.resolve({ caption: "", credit: "" })
  );
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  const [publishAttempt, setPublishAttempt] = useState(false);

  async function onUpload(file: File) {
    const tooLarge = fileTooLargeMessage(file);
    if (tooLarge) {
      setError(tooLarge);
      return;
    }
    setUploading(true);
    setError("");
    try {
      const embedded = await pendingImageText.current;
      const uploaded = await uploadMedia(file);
      const caption = uploaded.caption || embedded.caption || coverFactsRef.current?.caption || "";
      const credit = uploaded.credit || embedded.credit || coverFactsRef.current?.credit || "";
      const facts = { ...uploaded, caption, credit };
      coverFactsRef.current = facts;
      setCoverFacts(facts);
      const line = composeImageCaption("", { caption, credit });
      setForm((f) => ({
        ...f,
        imageUrl: uploaded.url,
        imageAlt: captionForCover(f.imageAlt, f.title, line),
      }));
      setCoverFile(null);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Erro no upload");
    } finally {
      setUploading(false);
    }
  }

  function onPickCover(file: File) {
    const tooLarge = fileTooLargeMessage(file);
    if (tooLarge) {
      setError(tooLarge);
      return;
    }
    if (file.type && !file.type.startsWith("image/")) {
      setError("A capa aceita foto. O vídeo entra no meio do texto.");
      return;
    }
    setError("");
    pendingImageText.current = file
      .arrayBuffer()
      .then((buffer) => readEmbeddedImageFile(new Uint8Array(buffer)))
      .catch(() => ({ caption: "", credit: "" }));
    setCoverFile(file);
  }

  async function onEditCover() {
    if (!form.imageUrl || uploading || openingCover) return;
    setOpeningCover(true);
    setError("");
    try {
      const response = await fetch(form.imageUrl);
      if (!response.ok) throw new Error("Não foi possível abrir a foto para ajustar.");
      const blob = await response.blob();
      if (blob.type && !blob.type.startsWith("image/")) {
        throw new Error("Não foi possível abrir a foto para ajustar.");
      }
      setCoverFile(new File([blob], "capa.jpg", { type: blob.type || "image/jpeg" }));
    } catch (e) {
      setError(e instanceof Error ? e.message : "Não foi possível abrir a foto para ajustar.");
    } finally {
      setOpeningCover(false);
    }
  }

  function useCoverAsset(asset: MediaAsset) {
    if (/\.(mp4|webm)$/i.test(asset.url)) {
      setError("A capa aceita foto. O vídeo entra no meio do texto.");
      setCoverLibrary(false);
      return;
    }
    setError("");
    setForm((f) => ({
      ...f,
      imageUrl: asset.url,
      imageAlt: captionForCover(f.imageAlt, f.title, asset.alt || ""),
    }));
    setCoverLibrary(false);
  }

  async function onSubmit(status: ArticleStatusValue) {
    if (uploading) {
      setError("Espere a imagem terminar de subir antes de salvar.");
      setMessage("");
      return;
    }
    const sending = status === "PUBLISHED" || status === "PENDING";
    if (!sending) {
      if (form.title.trim().length < 3) {
        setError("O título precisa ter pelo menos 3 caracteres.");
        setMessage("");
        return;
      }
      if (editorPlainText(form.body).length < 10) {
        setError("Escreva o texto da matéria antes de salvar.");
        setMessage("");
        return;
      }
    }
    if (sending) {
      const gaps = publishGaps(gapInput(form, Boolean(isAdmin)));
      if (gaps.length) {
        setPublishAttempt(true);
        setError("");
        setMessage("");
        return;
      }
      setPublishAttempt(false);
    }
    if (status === "PUBLISHED" && form.principal && form.noindex) {
      setError(
        "A matéria principal entra na capa. Desmarque “Não indexar” para publicar assim.",
      );
      setMessage("");
      return;
    }
    setSaving(true);
    setError("");
    setMessage("");
    try {
      const { authorId, ...fields } = form;
      const payload = isAdmin ? { ...fields, authorId, status } : { ...fields, status };
      const url =
        mode === "create" ? "/api/articles" : `/api/articles/${articleId}`;
      const res = await fetch(url, {
        method: mode === "create" ? "POST" : "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Falha ao salvar");
      setForm((f) => ({ ...f, status: json.proposal ? f.status : status }));
      setMessage(
        json.proposal
          ? "Revisão guardada. O texto no ar não mudou. Os editores publicam a revisão quando aprovarem."
          : status === "PUBLISHED"
            ? "Publicado no site."
            : status === "PENDING"
              ? "Enviado para avaliação. A matéria só entra no ar quando os editores publicarem."
              : "Rascunho salvo."
      );
      if (mode === "create") {
        router.push(`/admin/artigos/${json.article.id}`);
        router.refresh();
      } else {
        router.refresh();
      }
    } catch (e) {
      setError(e instanceof Error ? e.message : "Erro ao salvar");
    } finally {
      setSaving(false);
    }
  }

  async function onDelete() {
    if (!articleId || !confirm("Excluir este artigo?")) return;
    const res = await fetch(`/api/articles/${articleId}`, { method: "DELETE" });
    if (res.ok) {
      const unpublished = form.status !== "PUBLISHED";
      router.push(isAdmin && unpublished ? "/admin/pendencias" : "/admin");
      router.refresh();
    }
  }

  const { title, dek, body, section, imageUrl, imageAlt, seoTitle, seoDescription, noindex } = form;
  const prep = useMemo(
    () => seoScore({ title, dek, body, section, imageUrl, imageAlt, seoTitle, seoDescription, noindex }),
    [title, dek, body, section, imageUrl, imageAlt, seoTitle, seoDescription, noindex]
  );

  const gaps = publishAttempt ? publishGaps(gapInput(form, Boolean(isAdmin))) : [];
  const missing = new Set(gaps.map((gap) => gap.field));
  const fieldClass = (field: PublishGap["field"], extra = "") =>
    `mt-2 w-full border bg-black/40 px-4 py-3 text-white outline-none ${
      missing.has(field) ? "border-red-500" : "border-white/15 focus:border-mist/50"
    } ${extra}`;
  const labelClass = (field: PublishGap["field"]) =>
    `text-[11px] uppercase tracking-[0.16em] ${
      missing.has(field) ? "text-red-400" : "text-mist-dim"
    }`;

  const statusLabel =
    form.status === "PUBLISHED"
      ? "Publicado"
      : form.status === "PENDING"
        ? "Aguardando avaliação"
        : "Rascunho";

  return (
    <div className="space-y-6">
      <p className="text-sm text-mist-muted">
        Situação:{" "}
        <span
          className={
            form.status === "PUBLISHED"
              ? "text-emerald-300"
              : form.status === "PENDING"
                ? "text-amber-200"
                : "text-mist"
          }
        >
          {statusLabel}
        </span>
        {isAdmin && author && (
          <>
            {" "}
            · Autor: {author.name} ({author.email})
            {author.approved ? "" : " — conta ainda não liberada"}
          </>
        )}
      </p>
      {!isAdmin && !accountApproved && (
        <p className="border border-amber-200/30 bg-amber-200/10 px-4 py-3 text-sm text-amber-100">
          Sua conta ainda não foi liberada. Você pode escrever e salvar
          rascunhos. O envio para publicação fica disponível depois que os
          editores autorizarem seu acesso.
        </p>
      )}
      {!isAdmin && accountApproved && (
        <p className="text-sm text-mist-muted">
          Enviar para avaliação coloca o texto na fila dos editores. Eles
          leem e só então publicam.
        </p>
      )}
      {!isAdmin && form.status === "PUBLISHED" && (
        <p className="text-sm text-amber-100">
          Esta matéria está no ar. Salvar cria uma revisão e o texto publicado
          continua no site até os editores publicarem a versão nova.
        </p>
      )}
      {isAdmin && hasProposal && (
        <div className="flex flex-wrap items-center justify-between gap-3 border border-amber-200/30 bg-amber-200/10 px-4 py-3 text-sm text-amber-100">
          <p>
            Há uma revisão do colunista. O formulário mostra essa versão. O
            site ainda exibe o texto publicado até você clicar em publicar.
          </p>
          <button
            type="button"
            className="border border-white/20 px-3 py-2 text-[11px] uppercase tracking-[0.14em]"
            onClick={async () => {
              if (!articleId) return;
              const res = await fetch(`/api/articles/${articleId}/revision`, {
                method: "DELETE",
              });
              if (res.ok) {
                router.refresh();
              }
            }}
          >
            Descartar revisão
          </button>
        </div>
      )}
      <nav className="desk-seo-strip" aria-label="Resumo de busca">
        <a href="#preparo">
          Preparo para o Google <SeoBadge score={prep.score} tone={prep.tone} />
        </a>
        {search && (
          <a href="#google">
            No Google <strong>{search.summary}</strong>
          </a>
        )}
      </nav>
      <div className="grid gap-5">
        {isAdmin && (
          <label className="block">
            <span className={labelClass("author")}>Colunista</span>
            <select
              value={form.authorId}
              onChange={(e) => setForm({ ...form, authorId: e.target.value })}
              className={fieldClass("author")}
            >
              <option value="">Escolha o colunista</option>
              {columnists.map((columnist) => (
                <option key={columnist.id} value={columnist.id}>
                  {columnist.name}
                  {columnist.roleLabel ? ` · ${columnist.roleLabel}` : ""}
                  {columnist.approved ? "" : " — conta ainda não liberada"}
                </option>
              ))}
            </select>
            <p className="mt-2 text-xs text-mist-dim">
              A matéria fica no nome deste colunista. Salvar rascunho deixa o
              texto em Pendências, fora do ar, até alguém publicar.
            </p>
          </label>
        )}

        <label className="block">
          <span className={labelClass("title")}>Título</span>
          <input
            value={form.title}
            onChange={(e) => setForm({ ...form, title: e.target.value })}
            className={fieldClass("title")}
          />
          <FieldLength
            value={`${fitSearchTitle(form.seoTitle.trim() || form.title.trim())}${SEARCH_TITLE_SUFFIX}`}
            min={SEO_TITLE_MIN}
            max={SEO_TITLE_MAX}
          />
        </label>

        <SectionPicker
          invalid={missing.has("section")}
          value={form.section}
          onChange={(section) =>
            setForm({
              ...form,
              section,
              isOpinion: sectionDefaultsToOpinion(section),
              secondarySections: form.secondarySections.filter(
                (item) => item !== section
              ),
            })
          }
        />

        <SecondarySections
          primary={form.section}
          values={form.secondarySections}
          onChange={(secondarySections) => setForm({ ...form, secondarySections })}
        />

        <GalleryFields
          items={form.gallery}
          onChange={(gallery) => setForm({ ...form, gallery })}
        />

        {isAdmin && (
          <div className="grid gap-3 sm:grid-cols-2">
            <label className="flex items-start gap-3 border border-white/15 bg-black/40 px-4 py-3 text-sm text-white">
              <input
                type="checkbox"
                className="mt-1"
                checked={form.featured}
                onChange={(e) =>
                  setForm({ ...form, featured: e.target.checked })
                }
              />
              <span>
                Em destaque.
                <span className="mt-1 block text-xs text-red-400">
                  Se marcar e publicar, esta notícia substitui o destaque atual.
                </span>
              </span>
            </label>
            <label className="flex items-start gap-3 border border-white/15 bg-black/40 px-4 py-3 text-sm text-white">
              <input
                type="checkbox"
                className="mt-1"
                checked={form.principal}
                onChange={(e) =>
                  setForm({ ...form, principal: e.target.checked })
                }
              />
              <span>
                Mostrar na capa.
                <span className="mt-1 block text-xs text-red-400">
                  Se desmarcar e publicar, a capa mantém a notícia anterior.
                </span>
              </span>
            </label>
          </div>
        )}

        <BodyField
          invalid={missing.has("body")}
          value={form.body}
          onChange={(body) => setForm({ ...form, body })}
          title={form.title}
          dek={form.showDek ? form.dek : ""}
          imageUrl={form.imageUrl}
          imageAlt={form.imageAlt}
        />

        <div>
          <p className="text-[11px] uppercase tracking-[0.16em] text-mist-dim">
            Imagem de capa
            <span className="ml-2 normal-case tracking-normal text-mist-dim">opcional</span>
          </p>
          <div className="mt-2">
            <ImagePrepNote kind="cover" />
          </div>
          <div className="mt-3 flex flex-col gap-4 sm:flex-row sm:items-start">
            <figure className="w-full max-w-md">
              <div className="relative aspect-[16/10] overflow-hidden border border-white/10 bg-ink-soft">
                {form.imageUrl ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img
                    src={form.imageUrl}
                    alt={form.imageAlt || "Prévia da capa"}
                    className="h-full w-full object-cover"
                    onLoad={(event) => {
                      const img = event.currentTarget;
                      if (img.naturalWidth && img.naturalHeight) {
                        setCoverSize({ width: img.naturalWidth, height: img.naturalHeight });
                      }
                    }}
                  />
                ) : (
                  <div className="flex h-full items-center justify-center text-sm text-mist-dim">
                    Sem imagem
                  </div>
                )}
              </div>
              {visibleImageCaption(form.imageAlt, form.title) ? (
                <figcaption className="image-facts mt-2 text-[0.78rem] font-normal leading-snug">
                  {visibleImageCaption(form.imageAlt, form.title)}
                </figcaption>
              ) : null}
            </figure>
            <div className="space-y-3">
              <div className="flex flex-wrap gap-3">
                <label className={`inline-flex min-h-11 cursor-pointer items-center border border-white/20 px-3 text-[11px] uppercase tracking-[0.14em] text-mist hover:text-white ${uploading || openingCover ? "pointer-events-none opacity-50" : ""}`}>
                  Inserir foto
                  <input
                    type="file"
                    accept="image/*"
                    disabled={uploading || openingCover}
                    className="sr-only"
                    onChange={(e) => {
                      const file = e.target.files?.[0];
                      if (file) onPickCover(file);
                      e.target.value = "";
                    }}
                  />
                </label>
                <button
                  type="button"
                  disabled={uploading || openingCover}
                  onClick={() => setCoverLibrary(true)}
                  className="inline-flex min-h-11 items-center border border-white/20 px-3 text-[11px] uppercase tracking-[0.14em] text-mist hover:text-white"
                >
                  Foto da biblioteca
                </button>
                {form.imageUrl && (
                  <button
                    type="button"
                    disabled={uploading || openingCover}
                    onClick={() => void onEditCover()}
                    className="inline-flex min-h-11 items-center border border-white/20 px-3 text-[11px] uppercase tracking-[0.14em] text-mist hover:text-white disabled:opacity-50"
                  >
                    Ajustar foto
                  </button>
                )}
              </div>
              {uploading && (
                <p className="text-xs text-mist-dim">Enviando imagem…</p>
              )}
              {openingCover && (
                <p className="text-xs text-mist-dim">Abrindo foto…</p>
              )}
              {form.imageUrl && (
                <button
                  type="button"
                  onClick={() => {
                    coverFactsRef.current = null;
                    setCoverFacts(null);
                    setCoverSize(null);
                    setForm({ ...form, imageUrl: null });
                  }}
                  className="text-xs uppercase tracking-[0.14em] text-mist-dim hover:text-white"
                >
                  Remover imagem
                </button>
              )}
            </div>
          </div>
          {form.imageUrl && (coverSize || form.imageAlt || coverFacts?.credit) && (
            <p className="image-facts mt-3 text-sm font-medium">
              {coverSize ? `${coverSize.width} × ${coverSize.height} px` : "Dados da imagem"}
              {coverFacts?.bytes ? ` · ${formatImageBytes(coverFacts.bytes)}` : ""}
              {form.imageAlt ? <span className="mt-1 block font-normal">{form.imageAlt}</span> : null}
              {coverFacts?.credit &&
              !form.imageAlt.toLocaleLowerCase("pt-BR").includes(coverFacts.credit.toLocaleLowerCase("pt-BR")) ? (
                <span className="mt-1 block font-normal">{coverFacts.credit}</span>
              ) : null}
            </p>
          )}
          {coverFile && (
            <CoverCrop
              file={coverFile}
              busy={uploading}
              error={error}
              onCancel={() => {
                if (uploading) return;
                pendingImageText.current = Promise.resolve({ caption: "", credit: "" });
                setCoverFile(null);
                setError("");
              }}
              onConfirm={(file) => void onUpload(file)}
            />
          )}
          {coverLibrary && (
            <div className="fixed inset-0 z-50 overflow-y-auto bg-black/80 p-4 sm:p-8">
              <div className="mx-auto max-w-5xl border border-white/15 bg-[#0c0c0e] p-4">
                <div className="mb-4 flex items-center justify-between gap-3">
                  <p className="font-display text-2xl text-white">Biblioteca</p>
                  <button
                    type="button"
                    onClick={() => setCoverLibrary(false)}
                    className="text-xs uppercase tracking-[0.14em] text-mist-dim hover:text-white"
                  >
                    Fechar
                  </button>
                </div>
                <MediaBrowser onPick={useCoverAsset} />
              </div>
            </div>
          )}
        </div>

        <label className="block">
          <span className={labelClass("imageAlt")}>Descrição da imagem (alt)</span>
          <input
            value={form.imageAlt}
            onChange={(e) => setForm({ ...form, imageAlt: e.target.value })}
            className={fieldClass("imageAlt")}
          />
          <p className={`mt-2 text-xs ${missing.has("imageAlt") ? "text-red-400" : "text-mist-dim"}`}>
            Só entra na conta se houver capa. Aparece em fonte pequena abaixo da
            foto. Se o texto for igual ao título, não se repete.
          </p>
        </label>

        {mode === "edit" && (
          <label className="block">
            <span className="text-[11px] uppercase tracking-[0.16em] text-mist-dim">
              Endereço
            </span>
            <input
              value={form.slug}
              onChange={(e) => setForm({ ...form, slug: e.target.value })}
              className="mt-2 w-full border border-white/15 bg-black/40 px-4 py-3 text-white outline-none focus:border-mist/50"
            />
            <p className="mt-2 text-xs text-mist-dim">
              ajoiabrasil.com.br/artigo/{slugify(form.slug) || "slug"}
            </p>
            {form.status === "PUBLISHED" &&
              slugify(form.slug) !== slugify(initial.slug) && (
                <p className="mt-1 text-xs text-amber-200">
                  A URL antiga passa a redirecionar para esta. Evite mudar
                  depois de publicada.
                </p>
              )}
          </label>
        )}

        <div className="space-y-4 border border-white/10 p-4">
          <p className="text-[11px] uppercase tracking-[0.16em] text-mist-dim">
            Busca e redes
          </p>
          <label className="block">
            <span className="text-xs text-mist-muted">
              Título no Google (opcional)
            </span>
            <p className="mt-1 text-xs text-mist-dim">
              Vazio, o Google recebe a manchete específica, cortada para caber
              com a marca. A manchete da página continua inteira.
            </p>
            <input
              value={form.seoTitle}
              onChange={(e) => setForm({ ...form, seoTitle: e.target.value })}
              className="mt-2 w-full border border-white/15 bg-black/40 px-4 py-3 text-white outline-none focus:border-mist/50"
            />
          </label>
          <label className="block">
            <span className={`text-xs ${missing.has("seoDescription") ? "text-red-400" : "text-mist-muted"}`}>
              Descrição no Google
            </span>
            <p className="mt-1 text-xs text-mist-dim">
              Obrigatória para publicar. É a frase debaixo do título no
              resultado do Google, no RSS e nas redes. Não entra como subtítulo
              na página.
            </p>
            <textarea
              value={form.seoDescription}
              onChange={(e) =>
                setForm({ ...form, seoDescription: e.target.value })
              }
              rows={3}
              className={fieldClass("seoDescription")}
            />
            <FieldLength
              value={fitSearchText(
                form.seoDescription.trim() || form.dek.trim(),
                SEO_DESCRIPTION_MAX
              )}
              min={SEO_DESCRIPTION_MIN}
              max={SEO_DESCRIPTION_MAX}
            />
          </label>
          <label
            className={`flex items-start gap-2 text-sm ${
              missing.has("opinion") ? "text-red-400" : "text-mist-muted"
            }`}
          >
            <input
              type="checkbox"
              className="mt-1"
              checked={form.isOpinion}
              onChange={(e) =>
                setForm({ ...form, isOpinion: e.target.checked })
              }
            />
            <span>
              Esta matéria é opinião. Opinião, Editorial e Tema Livre já nascem
              marcadas. O rótulo aparece na página.
            </span>
          </label>
          {isAdmin && (
            <label className="flex items-start gap-2 text-sm text-mist-muted">
              <input
                type="checkbox"
                className="mt-1"
                checked={form.noindex}
                onChange={(e) =>
                  setForm({ ...form, noindex: e.target.checked })
                }
              />
              <span>
                Não indexar. A página continua no ar, fora do Google, do sitemap
                e do RSS.
              </span>
            </label>
          )}
          <SerpPreview
            title={
              form.seoTitle.trim() || form.title.trim()
                ? `${fitSearchTitle(form.seoTitle.trim() || form.title.trim())}${SEARCH_TITLE_SUFFIX}`
                : "Título da matéria"
            }
            description={
              fitSearchText(
                form.seoDescription.trim() || form.dek.trim(),
                SEO_DESCRIPTION_MAX
              ) || "A descrição aparece aqui."
            }
            slug={
              mode === "edit"
                ? slugify(form.slug) || "slug"
                : slugify(form.title) || "endereco-gerado-do-titulo"
            }
          />
          <SeoPrep result={prep} />
        </div>

        {search?.panel}

        {isAdmin && (
          <label className="flex items-start gap-2 text-sm text-mist-muted">
            <input
              type="checkbox"
              className="mt-1"
              checked={form.breaking}
              onChange={(e) =>
                setForm({ ...form, breaking: e.target.checked })
              }
            />
            <span>Selo na manchete grande, ao lado da seção.</span>
          </label>
        )}
      </div>

      <PublishChecklist
        form={form}
        initial={initial}
        circulation={circulation}
        isAdmin={Boolean(isAdmin)}
        alert={publishAttempt}
      />

      {gaps.length > 0 && (
        <div className="border border-red-500/50 bg-red-500/10 px-4 py-3">
          <p className="text-sm font-semibold text-red-400">
            Ainda falta preencher:
          </p>
          <ul className="mt-2 space-y-1 text-sm text-red-400">
            {gaps.map((gap) => (
              <li key={gap.field}>{gap.label}</li>
            ))}
          </ul>
        </div>
      )}

      {error && <p className="text-sm text-red-400">{error}</p>}
      {message && <p className="text-sm text-emerald-300">{message}</p>}

      <div className="flex flex-wrap gap-3 border-t border-white/10 pt-6">
        <button
          type="button"
          disabled={saving || uploading}
          onClick={() => void onSubmit("DRAFT")}
          className="border border-white/20 px-4 py-2.5 text-xs uppercase tracking-[0.14em] text-mist hover:border-mist/50 hover:text-white disabled:opacity-50"
        >
          Salvar rascunho
        </button>
        {isAdmin ? (
          <button
            type="button"
            disabled={saving || uploading}
            onClick={() => void onSubmit("PUBLISHED")}
            className="btn-primary text-xs uppercase tracking-[0.14em] disabled:opacity-50"
          >
            Publicar
          </button>
        ) : (
          <button
            type="button"
            disabled={saving || uploading || !accountApproved}
            onClick={() => void onSubmit("PENDING")}
            className="btn-primary text-xs uppercase tracking-[0.14em] disabled:opacity-50"
          >
            Enviar para avaliação
          </button>
        )}
        {mode === "edit" && (isAdmin || form.status !== "PUBLISHED") && (
          <button
            type="button"
            onClick={() => void onDelete()}
            className="ml-auto text-xs uppercase tracking-[0.14em] text-red-300/80 hover:text-red-200"
          >
            Excluir
          </button>
        )}
      </div>
    </div>
  );
}

function gapInput(form: ArticleFormValues, isAdmin: boolean) {
  return {
    status: "PUBLISHED" as const,
    title: form.title,
    bodyText: editorPlainText(form.body),
    dek: form.dek,
    seoDescription: form.seoDescription,
    imageAlt: form.imageAlt,
    imageUrl: form.imageUrl,
    section: form.section,
    isOpinion: form.isOpinion,
    authorId: form.authorId,
    requireAuthor: isAdmin,
  };
}

function publishChecklist(
  form: ArticleFormValues,
  circulation: Circulation | null,
  isAdmin: boolean
): CheckItem[] {
  const missing = new Set(publishGaps(gapInput(form, isAdmin)).map((gap) => gap.field));
  const sectionOk = isSectionSlug(form.section);
  const items: CheckItem[] = [
    { state: missing.has("title") ? "gap" : "ready", label: "Título", block: true },
    { state: missing.has("body") ? "gap" : "ready", label: "Texto da matéria", block: true },
    {
      state: missing.has("section") ? "gap" : "ready",
      label: sectionOk ? `Categoria ${sectionLabel(form.section)}` : "Categoria",
      block: true,
    },
    {
      state: missing.has("seoDescription") ? "gap" : "ready",
      label: "Descrição no Google",
      block: true,
    },
  ];
  if (isAdmin) {
    items.unshift({
      state: missing.has("author") ? "gap" : "ready",
      label: "Colunista",
      block: true,
    });
  }
  if (form.imageUrl) {
    items.push({
      state: missing.has("imageAlt") ? "gap" : "ready",
      label: "Descrição da foto de capa",
      block: true,
    });
  }
  if (sectionDefaultsToOpinion(form.section) || form.isOpinion) {
    items.push(
      missing.has("opinion")
        ? { state: "gap", label: "Marcar como opinião", block: true }
        : {
            state: "ready",
            label: form.isOpinion ? "Marcada como opinião" : "Entra como notícia",
            block: false,
          }
    );
  }

  if (form.status === "PUBLISHED" && circulation) {
    items.push({
      state: circulation.networks.length > 0 ? "ready" : "gap",
      label:
        circulation.networks.length > 0
          ? `Redes: ${circulation.networks.join(", ")}`
          : "Ainda não foi para as redes",
      block: false,
    });
    items.push({
      state: circulation.inEdition ? "ready" : "gap",
      label: circulation.inEdition
        ? "Entrou na edição por e-mail"
        : "Ainda não entrou na edição por e-mail",
      block: false,
    });
  } else if (form.status !== "PUBLISHED") {
    items.push({
      state: "later",
      label: "Redes e edição, depois que a matéria estiver no ar",
      block: false,
    });
  }

  return items;
}

function PublishChecklist({
  form,
  circulation,
  isAdmin,
  alert,
}: {
  form: ArticleFormValues;
  initial: ArticleFormValues;
  circulation: Circulation | null;
  isAdmin: boolean;
  alert: boolean;
}) {
  const items = publishChecklist(form, circulation, isAdmin);
  return (
    <div>
      <p className="text-[11px] uppercase tracking-[0.16em] text-mist-dim">
        Antes de publicar
      </p>
      <ul className="desk-checks">
        {items.map((item) => (
          <li
            key={item.label}
            data-state={item.state}
            data-alert={alert && item.block && item.state === "gap" ? "true" : undefined}
          >
            {item.label}
          </li>
        ))}
      </ul>
    </div>
  );
}

function FieldLength({
  value,
  min,
  max,
}: {
  value: string;
  min: number;
  max: number;
}) {
  const length = value.length;
  const outside = length > 0 && (length < min || length > max);
  return (
    <p className={`mt-2 text-xs ${outside ? "text-amber-200" : "text-mist-dim"}`}>
      {length} caracteres · ideal {min}–{max}
    </p>
  );
}

function SerpPreview({
  title,
  description,
  slug,
}: {
  title: string;
  description: string;
  slug: string;
}) {
  return (
    <div className="bg-[#fff] px-4 py-3 text-black">
      <p className="text-xs text-[#4d5156]">
        ajoiabrasil.com.br/artigo/{slug}
      </p>
      <p className="mt-1 text-lg leading-snug text-[#1a0dab]">{title}</p>
      <p className="mt-1 text-sm leading-snug text-[#4d5156]">{description}</p>
    </div>
  );
}

function sectionLabel(slug: string) {
  return isSectionSlug(slug) ? sectionMeta[slug].label : slug;
}

function SectionPicker({
  value,
  onChange,
  invalid = false,
}: {
  value: string;
  onChange: (section: string) => void;
  invalid?: boolean;
}) {
  const [open, setOpen] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);
  const listId = useId();
  const options =
    isSectionSlug(value) && !(SECTIONS as readonly string[]).includes(value)
      ? [value, ...SECTIONS]
      : SECTIONS;

  useEffect(() => {
    if (!open) return;
    function onPointer(event: MouseEvent) {
      if (!rootRef.current?.contains(event.target as Node)) setOpen(false);
    }
    function onKey(event: KeyboardEvent) {
      if (event.key === "Escape") setOpen(false);
    }
    document.addEventListener("mousedown", onPointer);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onPointer);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);

  return (
    <div ref={rootRef} className="relative">
      <span
        className={`text-[11px] uppercase tracking-[0.16em] ${
          invalid ? "text-red-400" : "text-mist-dim"
        }`}
      >
        Categoria principal
      </span>
      <button
        type="button"
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-controls={listId}
        onClick={() => setOpen((current) => !current)}
        className={`mt-2 flex w-full items-center justify-between border bg-black/40 px-4 py-3 text-left text-white outline-none ${
          invalid ? "border-red-500" : "border-white/15 focus:border-mist/50"
        }`}
      >
        <span>{sectionLabel(value)}</span>
        <span aria-hidden className="text-xs text-mist-dim">
          {open ? "▴" : "▾"}
        </span>
      </button>
      {open && (
        <ul
          id={listId}
          role="listbox"
          className="absolute z-30 mt-1 w-full border border-white/15 bg-[#141418] py-1 shadow-2xl"
        >
          {options.map((slug) => {
            const selected = slug === value;
            return (
              <li key={slug} role="option" aria-selected={selected}>
                <button
                  type="button"
                  onClick={() => {
                    onChange(slug);
                    setOpen(false);
                  }}
                  className={`w-full px-4 py-2.5 text-left text-sm text-white hover:bg-white/10 ${
                    selected ? "bg-[#2a4f86]" : ""
                  }`}
                >
                  {sectionLabel(slug)}
                </button>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}

function SecondarySections({
  primary,
  values,
  onChange,
}: {
  primary: string;
  values: string[];
  onChange: (values: string[]) => void;
}) {
  const options = SECTIONS.filter((slug) => slug !== primary && !values.includes(slug));
  const [picked, setPicked] = useState("");
  const next = options.includes(picked as (typeof SECTIONS)[number])
    ? picked
    : options[0] || "";

  return (
    <div className="border border-white/10 p-4">
      <p className="text-[11px] uppercase tracking-[0.16em] text-mist-dim">
        Categorias secundárias
      </p>
      <p className="mt-2 text-xs text-mist-dim">
        A principal continua no menu e no endereço. A matéria também aparece nas
        seções acrescentadas aqui.
      </p>
      <ul className="mt-3 flex flex-wrap gap-2">
        {values.map((slug) => (
          <li key={slug}>
            <button
              type="button"
              onClick={() => onChange(values.filter((item) => item !== slug))}
              className="border border-white/20 px-3 py-1.5 text-xs text-white hover:border-red-300/60"
            >
              {sectionLabel(slug)} ×
            </button>
          </li>
        ))}
      </ul>
      {options.length > 0 && (
        <div className="mt-3 flex flex-wrap gap-2">
          <select
            value={next}
            onChange={(event) => setPicked(event.target.value)}
            className="border border-white/15 bg-black/40 px-3 py-2 text-sm text-white"
          >
            {options.map((slug) => (
              <option key={slug} value={slug}>
                {sectionLabel(slug)}
              </option>
            ))}
          </select>
          <button
            type="button"
            onClick={() => {
              if (!next || values.includes(next)) return;
              onChange([...values, next]);
            }}
            className="border border-white/20 px-3 text-[11px] uppercase tracking-[0.14em] text-mist hover:text-white"
          >
            Adicionar
          </button>
        </div>
      )}
    </div>
  );
}
