"use client";

import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { ArticleHtml } from "@/components/ArticleHtml";
import { ImageFactsNote } from "@/components/admin/ImageFactsNote";
import { ImagePrepNote } from "@/components/admin/ImagePrepNote";
import { MediaBrowser, type MediaAsset } from "@/components/admin/MediaBrowser";
import { normalizeArticleHtml, sanitizeArticleHtml } from "@/lib/article-html";
import {
  cleanEditorHtml,
  displayHtml,
  normalizeLinkHref,
  toEditorHtml,
} from "@/lib/article-editor-html";
import { IMAGE_MAX_LABEL, VIDEO_MAX_LABEL, fileTooLargeMessage } from "@/lib/upload-limits";
import { composeImageCaption, visibleImageCaption } from "@/lib/image-facts";
import { uploadMedia, type UploadedMedia } from "@/lib/upload-client";
import { youtubeEmbedUrl } from "@/lib/youtube";

function escapeHtml(value: string) {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function figure(url: string, caption: string) {
  const alt = caption || "Imagem da matéria";
  const cap = caption ? `<figcaption>${escapeHtml(caption)}</figcaption>` : "";
  return `<figure><img src="${url}" alt="${escapeHtml(alt)}" />${cap}</figure>`;
}

function videoTag(url: string) {
  return `<video src="${url}" controls preload="metadata"></video>`;
}

function isVideo(url: string) {
  return /\.(mp4|webm)$/i.test(url);
}

type FormatState = {
  bold: boolean;
  italic: boolean;
  link: boolean;
  linked: boolean;
  heading: boolean;
  quote: boolean;
  bullets: boolean;
  numbers: boolean;
  blocked: boolean;
};

const idleFormat: FormatState = {
  bold: false,
  italic: false,
  link: false,
  linked: false,
  heading: false,
  quote: false,
  bullets: false,
  numbers: false,
  blocked: false,
};

function elementOf(node: Node | null) {
  if (!node) return null;
  return node instanceof HTMLElement ? node : node.parentElement;
}

function readFormat(editor: HTMLElement): FormatState {
  const selection = window.getSelection();
  if (!selection || !selection.anchorNode || !editor.contains(selection.anchorNode)) {
    return idleFormat;
  }
  const el = elementOf(selection.anchorNode);
  if (!el) return idleFormat;
  const media = Boolean(el.closest("figure, iframe, video"));
  const heading = Boolean(el.closest("h1, h2, h3, h4, h5, h6"));
  return {
    bold: !selection.isCollapsed && !heading && !media,
    italic: !selection.isCollapsed && !media,
    link: !selection.isCollapsed && !media,
    linked: Boolean(el.closest("a")),
    heading,
    quote: Boolean(el.closest("blockquote")),
    bullets: Boolean(el.closest("ul")),
    numbers: Boolean(el.closest("ol")),
    blocked: media,
  };
}

function liftMedia(root: HTMLElement) {
  root.querySelectorAll("figure, iframe, video").forEach((media) => {
    const parent = media.parentElement;
    if (!parent || parent === root) return;
    if (!["P", "DIV", "H1", "H2", "LI", "BLOCKQUOTE"].includes(parent.tagName)) return;
    parent.insertAdjacentElement("afterend", media);
  });
}

function markEmpty(editor: HTMLElement) {
  const text = editor.textContent?.replace(/\u00a0/g, " ").trim() ?? "";
  const media = editor.querySelector("img, iframe, video, figure");
  editor.dataset.empty = text || media ? "false" : "true";
}

function stripStrongInHeadings(root: HTMLElement) {
  root.querySelectorAll("h1, h2, h3, h4, h5, h6").forEach((heading) => {
    heading.querySelectorAll("strong, b").forEach((node) => {
      const parent = node.parentNode;
      if (!parent) return;
      while (node.firstChild) parent.insertBefore(node.firstChild, node);
      node.remove();
    });
  });
}

function leafBlock(node: Node | null, root: HTMLElement) {
  let el = elementOf(node);
  while (el && el !== root) {
    if (["FIGURE", "IFRAME", "VIDEO"].includes(el.tagName)) return el;
    if (["LI", "P", "H1", "H2", "H3", "H4", "H5", "H6", "DIV", "BLOCKQUOTE"].includes(el.tagName)) {
      return el;
    }
    el = el.parentElement;
  }
  return null;
}

function placeCaret(el: HTMLElement) {
  const range = document.createRange();
  range.selectNodeContents(el);
  range.collapse(false);
  const selection = window.getSelection();
  selection?.removeAllRanges();
  selection?.addRange(range);
}

function blockHtml(block: HTMLElement) {
  if (block.tagName === "BLOCKQUOTE") {
    return block.innerHTML.replace(/^<p\b[^>]*>/i, "").replace(/<\/p>\s*$/i, "");
  }
  return block.innerHTML;
}

function replaceBlock(block: HTMLElement, next: HTMLElement) {
  if (block.tagName === "LI") {
    const list = block.parentElement;
    if (list && (list.tagName === "UL" || list.tagName === "OL")) {
      const rest = document.createElement(list.tagName.toLowerCase());
      let sibling = block.nextElementSibling;
      while (sibling) {
        const following = sibling.nextElementSibling;
        rest.appendChild(sibling);
        sibling = following;
      }
      list.insertAdjacentElement("afterend", next);
      if (rest.childElementCount) next.insertAdjacentElement("afterend", rest);
      block.remove();
      if (!list.querySelector("li")) list.remove();
      return;
    }
  }
  const quote = block.closest("blockquote");
  if (quote && quote !== block) {
    quote.replaceWith(next);
    return;
  }
  block.replaceWith(next);
}

function linesOf(html: string) {
  return html
    .split(/<br\s*\/?>/i)
    .map((line) => line.trim())
    .filter(Boolean);
}

function FormatTool({
  kind,
  pressed = false,
  disabled = false,
  label,
  onClick,
  children,
}: {
  kind: string;
  pressed?: boolean;
  disabled?: boolean;
  label?: string;
  onClick: () => void;
  children: ReactNode;
}) {
  return (
    <button
      type="button"
      className={`format-tool format-tool-${kind}`}
      aria-pressed={pressed}
      aria-label={label}
      disabled={disabled}
      onClick={onClick}
    >
      {children}
    </button>
  );
}

export function BodyField({
  value,
  onChange,
  title = "",
  dek = "",
  imageUrl = null,
  imageAlt = "",
  invalid = false,
}: {
  value: string;
  onChange: (value: string) => void;
  title?: string;
  dek?: string;
  imageUrl?: string | null;
  imageAlt?: string;
  invalid?: boolean;
}) {
  const editorRef = useRef<HTMLDivElement>(null);
  const wrapRef = useRef<HTMLDivElement>(null);
  const rangeRef = useRef<Range | null>(null);
  const emitted = useRef<string | null>(null);
  const [format, setFormat] = useState<FormatState>(idleFormat);
  const [preview, setPreview] = useState(false);
  const [linkOpen, setLinkOpen] = useState(false);
  const [linkHref, setLinkHref] = useState("");
  const [caption, setCaption] = useState("");
  const [photoFacts, setPhotoFacts] = useState<UploadedMedia[]>([]);
  const [youtube, setYoutube] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [library, setLibrary] = useState(false);

  const previewHtml = useMemo(
    () => (preview ? sanitizeArticleHtml(normalizeArticleHtml(value)) : ""),
    [preview, value]
  );

  useEffect(() => {
    if (!preview) return;
    const previous = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    function onKey(event: KeyboardEvent) {
      if (event.key === "Escape") setPreview(false);
    }
    window.addEventListener("keydown", onKey);
    return () => {
      document.body.style.overflow = previous;
      window.removeEventListener("keydown", onKey);
    };
  }, [preview]);

  useEffect(() => {
    const editor = editorRef.current;
    if (!editor) return;
    if (emitted.current === null) {
      editor.innerHTML = displayHtml(value);
      emitted.current = value;
      markEmpty(editor);
      try {
        document.execCommand("defaultParagraphSeparator", false, "p");
      } catch {
        /* O navegador segue com o separador que já usa. */
      }
      return;
    }
    if (value !== emitted.current && document.activeElement !== editor) {
      editor.innerHTML = displayHtml(value);
      emitted.current = value;
      markEmpty(editor);
    }
  }, [value]);

  useEffect(() => {
    function onSelection() {
      const editor = editorRef.current;
      if (!editor) return;
      const selection = window.getSelection();
      if (selection && selection.rangeCount && selection.anchorNode && editor.contains(selection.anchorNode)) {
        rangeRef.current = selection.getRangeAt(0).cloneRange();
      }
      setFormat(readFormat(editor));
    }
    document.addEventListener("selectionchange", onSelection);
    return () => document.removeEventListener("selectionchange", onSelection);
  }, []);

  function sync() {
    const editor = editorRef.current;
    if (!editor) return;
    liftMedia(editor);
    stripStrongInHeadings(editor);
    const next = cleanEditorHtml(editor.innerHTML);
    markEmpty(editor);
    if (next === emitted.current) return;
    emitted.current = next;
    onChange(next);
  }

  function rememberRange() {
    const editor = editorRef.current;
    const selection = window.getSelection();
    if (!editor || !selection || !selection.rangeCount || !selection.anchorNode) return;
    if (!editor.contains(selection.anchorNode)) return;
    rangeRef.current = selection.getRangeAt(0).cloneRange();
  }

  function restoreRange() {
    const editor = editorRef.current;
    const range = rangeRef.current;
    if (!editor || !range) return false;
    if (!editor.contains(range.startContainer)) return false;
    const selection = window.getSelection();
    if (!selection) return false;
    selection.removeAllRanges();
    selection.addRange(range);
    return true;
  }

  function insertHtml(html: string) {
    const editor = editorRef.current;
    if (!editor || !html) return;
    const selection = window.getSelection();
    let range: Range | null = null;
    if (selection && selection.rangeCount && selection.anchorNode && editor.contains(selection.anchorNode)) {
      range = selection.getRangeAt(0);
    } else if (rangeRef.current && editor.contains(rangeRef.current.startContainer)) {
      range = rangeRef.current;
    }
    if (!range) {
      editor.insertAdjacentHTML("beforeend", html);
    } else {
      range.deleteContents();
      const template = document.createElement("template");
      template.innerHTML = html;
      const fragment = template.content;
      const last = fragment.lastChild;
      range.insertNode(fragment);
      if (last) {
        range.setStartAfter(last);
        range.collapse(true);
        selection?.removeAllRanges();
        selection?.addRange(range);
        rangeRef.current = range.cloneRange();
      }
    }
    if (!editor.querySelector("p, h2")) {
      editor.insertAdjacentHTML("beforeend", "<p><br></p>");
    }
    sync();
  }

  function currentBlock() {
    const editor = editorRef.current;
    if (!editor) return null;
    restoreRange();
    const selection = window.getSelection();
    if (!selection?.anchorNode || !editor.contains(selection.anchorNode)) return null;
    return leafBlock(selection.anchorNode, editor);
  }

  function applyInline(command: "bold" | "italic") {
    const editor = editorRef.current;
    if (!editor) return;
    editor.focus();
    if (!restoreRange()) return;
    const live = readFormat(editor);
    if (command === "bold" && !live.bold) return;
    if (command === "italic" && !live.italic) return;
    document.execCommand(command);
    sync();
  }

  function applyHeading() {
    const block = currentBlock();
    if (!block || ["FIGURE", "IFRAME", "VIDEO"].includes(block.tagName)) return;
    if (block.tagName === "H2" || block.closest("h1, h2, h3, h4, h5, h6")) return;
    const heading = document.createElement("h2");
    heading.innerHTML = blockHtml(block);
    replaceBlock(block, heading);
    placeCaret(heading);
    sync();
  }

  function applyQuote() {
    const block = currentBlock();
    if (!block || ["FIGURE", "IFRAME", "VIDEO"].includes(block.tagName)) return;
    if (block.closest("blockquote")) return;
    const quote = document.createElement("blockquote");
    const paragraph = document.createElement("p");
    paragraph.innerHTML = blockHtml(block);
    quote.appendChild(paragraph);
    replaceBlock(block, quote);
    placeCaret(paragraph);
    sync();
  }

  function applyList(ordered: boolean) {
    const block = currentBlock();
    if (!block || ["FIGURE", "IFRAME", "VIDEO"].includes(block.tagName)) return;
    const tag = ordered ? "OL" : "UL";
    const listParent = block.closest("ul, ol");
    if (block.tagName === "LI" && listParent?.tagName === tag) return;
    if (block.tagName === "LI" && listParent) {
      const renamed = document.createElement(ordered ? "ol" : "ul");
      renamed.innerHTML = listParent.innerHTML;
      listParent.replaceWith(renamed);
      sync();
      return;
    }
    const list = document.createElement(ordered ? "ol" : "ul");
    const lines = linesOf(blockHtml(block));
    for (const line of lines.length ? lines : ["<br>"]) {
      const item = document.createElement("li");
      item.innerHTML = line;
      list.appendChild(item);
    }
    replaceBlock(block, list);
    const first = list.querySelector("li");
    if (first) placeCaret(first);
    sync();
  }

  function applyParagraph() {
    const block = currentBlock();
    if (!block || ["FIGURE", "IFRAME", "VIDEO"].includes(block.tagName)) return;
    if (block.tagName === "P" && !block.closest("blockquote, ul, ol")) return;
    const paragraph = document.createElement("p");
    paragraph.innerHTML = blockHtml(block) || "<br>";
    replaceBlock(block, paragraph);
    placeCaret(paragraph);
    sync();
  }

  function openLink() {
    const editor = editorRef.current;
    if (!editor) return;
    rememberRange();
    const live = readFormat(editor);
    if (!live.link) return;
    const selection = window.getSelection();
    const el = elementOf(selection?.anchorNode ?? null);
    setLinkHref(el?.closest("a")?.getAttribute("href") || "");
    setLinkOpen(true);
  }

  function applyLink() {
    const editor = editorRef.current;
    const href = normalizeLinkHref(linkHref);
    if (!editor || !href) {
      setError("Cole um endereço http, https ou um caminho do site.");
      return;
    }
    setError("");
    editor.focus();
    if (!restoreRange()) return;
    document.execCommand("createLink", false, href);
    setLinkOpen(false);
    sync();
  }

  function removeLink() {
    const editor = editorRef.current;
    if (!editor) return;
    editor.focus();
    restoreRange();
    const selection = window.getSelection();
    const el = elementOf(selection?.anchorNode ?? null);
    const anchor = el?.closest("a");
    if (anchor && editor.contains(anchor)) {
      const parent = anchor.parentNode;
      while (anchor.firstChild) parent?.insertBefore(anchor.firstChild, anchor);
      anchor.remove();
    }
    setLinkOpen(false);
    sync();
  }

  function onPaste(event: React.ClipboardEvent<HTMLDivElement>) {
    event.preventDefault();
    const html = event.clipboardData.getData("text/html");
    const text = event.clipboardData.getData("text/plain");
    let clean = html.trim() ? cleanEditorHtml(html) : "";
    if (!clean.replace(/<[^>]+>/g, "").trim() && text.trim()) clean = toEditorHtml(text);
    insertHtml(clean);
  }

  async function onPhotos(list: FileList | null) {
    if (!list?.length) return;
    const files = Array.from(list);
    const tooLarge = files.map((file) => fileTooLargeMessage(file)).find(Boolean);
    if (tooLarge) {
      setError(`${tooLarge} O texto da matéria não foi alterado.`);
      return;
    }
    setBusy(true);
    setError("");
    try {
      const blocks: string[] = [];
      const uploaded: UploadedMedia[] = [];
      for (const file of files) {
        const saved = await uploadMedia(file);
        uploaded.push(saved);
        const legend = files.length === 1 ? caption.trim() : "";
        blocks.push(figure(saved.url, composeImageCaption(legend, saved)));
      }
      setPhotoFacts(uploaded);
      insertHtml(blocks.join(""));
      setCaption("");
    } catch (e) {
      const message = e instanceof Error ? e.message : "Erro no upload";
      setError(`${message} O texto da matéria não foi alterado.`);
    } finally {
      setBusy(false);
    }
  }

  async function onVideoFile(file: File | undefined) {
    if (!file) return;
    const tooLarge = fileTooLargeMessage(file);
    if (tooLarge) {
      setError(`${tooLarge} O texto da matéria não foi alterado.`);
      return;
    }
    setBusy(true);
    setError("");
    try {
      insertHtml(videoTag((await uploadMedia(file)).url));
    } catch (e) {
      const message = e instanceof Error ? e.message : "Erro no upload";
      setError(`${message} O texto da matéria não foi alterado.`);
    } finally {
      setBusy(false);
    }
  }

  function onYoutube() {
    const src = youtubeEmbedUrl(youtube);
    if (!src) {
      setError("Cole um link do YouTube.");
      return;
    }
    setError("");
    insertHtml(
      `<iframe src="${src}" title="Vídeo" allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture" allowfullscreen loading="lazy"></iframe>`
    );
    setYoutube("");
  }

  function useAsset(asset: MediaAsset) {
    insertHtml(
      isVideo(asset.url)
        ? videoTag(asset.url)
        : figure(asset.url, composeImageCaption(caption.trim(), { caption: asset.alt }))
    );
    setCaption("");
    setLibrary(false);
  }

  return (
    <div ref={wrapRef}>
      <div className="flex flex-wrap items-end justify-between gap-3">
        <span
          className={`text-[11px] uppercase tracking-[0.16em] ${
            invalid ? "text-red-400" : "text-mist-dim"
          }`}
        >
          Texto
        </span>
        <button
          type="button"
          onMouseDown={(event) => event.preventDefault()}
          onClick={() => setPreview(true)}
          className="preview-launch"
        >
          Ver como fica
        </button>
      </div>
      <div
        className="format-bar"
        role="toolbar"
        aria-label="Formatação do texto"
        onMouseDown={(event) => {
          if ((event.target as HTMLElement).closest("input")) return;
          event.preventDefault();
        }}
      >
        <div className="format-group">
          <FormatTool kind="bold" disabled={!format.bold} onClick={() => applyInline("bold")}>
            Negrito
          </FormatTool>
          <FormatTool kind="italic" disabled={!format.italic} onClick={() => applyInline("italic")}>
            Itálico
          </FormatTool>
          <FormatTool kind="link" pressed={format.linked} disabled={!format.link} onClick={openLink}>
            Link
          </FormatTool>
        </div>
        <div className="format-group">
          <FormatTool kind="heading" pressed={format.heading} disabled={format.blocked} onClick={applyHeading}>
            Intertítulo
          </FormatTool>
          <FormatTool kind="quote" pressed={format.quote} disabled={format.blocked} onClick={applyQuote}>
            <span aria-hidden="true">“</span>
            Citação
          </FormatTool>
          <FormatTool kind="list" pressed={format.bullets} disabled={format.blocked} onClick={() => applyList(false)}>
            <span aria-hidden="true">•</span>
            Lista
          </FormatTool>
          <FormatTool kind="numbers" pressed={format.numbers} disabled={format.blocked} label="Lista numerada" onClick={() => applyList(true)}>
            <span aria-hidden="true">1.</span>
            Numerada
          </FormatTool>
          <FormatTool kind="paragraph" disabled={format.blocked} onClick={applyParagraph}>
            Parágrafo
          </FormatTool>
        </div>
      </div>
      {linkOpen && (
        <div className="mt-2 flex flex-wrap gap-2">
          <input
            value={linkHref}
            onChange={(event) => setLinkHref(event.target.value)}
            onKeyDown={(event) => {
              if (event.key === "Enter") {
                event.preventDefault();
                applyLink();
              }
            }}
            placeholder="https:// ou caminho do site"
            className="min-w-[16rem] flex-1 border border-white/15 bg-black/40 px-3 py-2 text-sm text-white outline-none focus:border-mist/50"
          />
          <button
            type="button"
            onClick={applyLink}
            className="inline-flex min-h-11 items-center border border-white/20 px-3 text-[11px] uppercase tracking-[0.14em] text-mist hover:text-white"
          >
            Aplicar
          </button>
          <button
            type="button"
            onClick={removeLink}
            className="inline-flex min-h-11 items-center border border-white/20 px-3 text-[11px] uppercase tracking-[0.14em] text-mist hover:text-white"
          >
            Remover
          </button>
        </div>
      )}
      <p className="mt-2 text-xs leading-relaxed text-mist-dim">
        Selecione o trecho para negrito, itálico ou link. Intertítulo, citação e lista valem para o parágrafo do cursor.
        A letra, a cor e o espaçamento continuam os da página.
      </p>
      <div
        ref={editorRef}
        className={`body-editor prose-ajoia mt-2 max-h-[70vh] min-h-[22rem] overflow-y-auto border bg-[var(--bg)] px-4 py-3 outline-none ${
          invalid ? "border-red-500" : "border-white/15 focus:border-mist/50"
        }`}
        contentEditable
        role="textbox"
        aria-multiline="true"
        aria-label="Texto da matéria"
        data-placeholder="Escreva o texto. Selecione um trecho para destacar."
        spellCheck
        onInput={(event) => {
          if ((event.nativeEvent as InputEvent).isComposing) return;
          sync();
        }}
        onCompositionEnd={sync}
        onPaste={onPaste}
        onKeyDown={(event) => {
          if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === "b" && format.heading) {
            event.preventDefault();
          }
        }}
        onClick={(event) => {
          const anchor = (event.target as HTMLElement).closest("a");
          if (anchor && editorRef.current?.contains(anchor)) event.preventDefault();
        }}
        onMouseUp={rememberRange}
        onKeyUp={rememberRange}
      />
      {preview && (
        <div className="preview-sheet" role="dialog" aria-modal="true" aria-labelledby="preview-sheet-title">
          <div className="preview-sheet-bar">
            <p id="preview-sheet-title">Como fica no site</p>
            <button type="button" onClick={() => setPreview(false)} className="preview-sheet-close">
              Fechar
            </button>
          </div>
          <div className="preview-sheet-scroll">
            <article className="preview-sheet-article">
              {title.trim() && <h1 className="preview-sheet-title">{title.trim()}</h1>}
              {dek.trim() && <p className="preview-sheet-dek">{dek.trim()}</p>}
              {imageUrl && (
                <figure>
                  <div className="preview-sheet-cover">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img src={imageUrl} alt={imageAlt || title || "Capa da matéria"} />
                  </div>
                  {visibleImageCaption(imageAlt, title) ? (
                    <figcaption className="preview-sheet-caption">
                      {visibleImageCaption(imageAlt, title)}
                    </figcaption>
                  ) : null}
                </figure>
              )}
              <div className="prose-ajoia">
                {previewHtml ? (
                  <ArticleHtml html={previewHtml} />
                ) : (
                  <p>O texto ainda está vazio.</p>
                )}
              </div>
            </article>
          </div>
        </div>
      )}
      <div className="mt-3 space-y-3 border border-white/10 p-4">
        <p className="text-[11px] uppercase tracking-[0.16em] text-mist-dim">No meio do texto</p>
        <ImagePrepNote kind="inline" />
        <p className="text-xs text-mist-dim">
          A foto ou o vídeo entra onde estiver o cursor. Foto até {IMAGE_MAX_LABEL}. Vídeo enviado até{" "}
          {VIDEO_MAX_LABEL}; um vídeo maior entra pelo link do YouTube. A legenda digitada vale para uma
          foto por vez. Se o arquivo já tiver legenda ou crédito, eles entram com a foto.
        </p>
        <input
          value={caption}
          onChange={(event) => setCaption(event.target.value)}
          placeholder="Legenda da foto (opcional)"
          className="w-full border border-white/15 bg-black/40 px-3 py-2 text-sm text-white outline-none focus:border-mist/50"
        />
        {photoFacts.map((facts) => (
          <ImageFactsNote key={facts.url} facts={facts} />
        ))}
        <div className="flex flex-wrap gap-3">
          <label className="inline-flex min-h-11 cursor-pointer items-center border border-white/20 px-3 text-[11px] uppercase tracking-[0.14em] text-mist hover:text-white">
            Inserir foto
            <input
              type="file"
              accept="image/*"
              multiple
              disabled={busy}
              className="sr-only"
              onChange={(event) => {
                void onPhotos(event.target.files);
                event.target.value = "";
              }}
            />
          </label>
          <button
            type="button"
            disabled={busy}
            onClick={() => setLibrary(true)}
            className="inline-flex min-h-11 items-center border border-white/20 px-3 text-[11px] uppercase tracking-[0.14em] text-mist hover:text-white"
          >
            Foto da biblioteca
          </button>
        </div>
        <div className="flex flex-wrap gap-2">
          <input
            value={youtube}
            onChange={(event) => setYoutube(event.target.value)}
            placeholder="Link do YouTube"
            className="min-w-[16rem] flex-1 border border-white/15 bg-black/40 px-3 py-2 text-sm text-white outline-none focus:border-mist/50"
          />
          <button
            type="button"
            onClick={onYoutube}
            className="inline-flex min-h-11 items-center border border-white/20 px-3 text-[11px] uppercase tracking-[0.14em] text-mist hover:text-white"
          >
            Inserir vídeo
          </button>
          <label className="inline-flex min-h-11 cursor-pointer items-center border border-white/20 px-3 text-[11px] uppercase tracking-[0.14em] text-mist hover:text-white">
            Enviar vídeo
            <input
              type="file"
              accept="video/mp4,video/webm"
              disabled={busy}
              className="sr-only"
              onChange={(event) => {
                void onVideoFile(event.target.files?.[0]);
                event.target.value = "";
              }}
            />
          </label>
        </div>
        {busy && <p className="text-xs text-mist-dim">Enviando…</p>}
        {error && (
          <p className="text-sm text-red-300" role="alert">
            {error}
          </p>
        )}
      </div>
      {library && (
        <div className="fixed inset-0 z-50 overflow-y-auto bg-black/80 p-4 sm:p-8">
          <div className="mx-auto max-w-5xl border border-white/15 bg-[#0c0c0e] p-4">
            <div className="mb-4 flex items-center justify-between gap-3">
              <p className="font-display text-2xl text-white">Biblioteca</p>
              <button
                type="button"
                onClick={() => setLibrary(false)}
                className="text-xs uppercase tracking-[0.14em] text-mist-dim hover:text-white"
              >
                Fechar
              </button>
            </div>
            <MediaBrowser onPick={useAsset} />
          </div>
        </div>
      )}
    </div>
  );
}
