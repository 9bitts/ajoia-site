import sanitizeHtml from "sanitize-html";

const HTML_TAG = /<\/?[a-z][\s\S]*>/i;

export function editorPlainText(value: string) {
  return value
    .replace(/<br\s*\/?>/gi, "\n")
    .replace(/<\/(?:p|h[1-6]|li|blockquote|div|ul|ol|figcaption)>/gi, "\n")
    .replace(/<[^>]+>/g, " ")
    .replace(/&nbsp;/gi, " ")
    .replace(/&amp;/gi, "&")
    .replace(/&quot;/gi, '"')
    .replace(/&lt;/gi, "<")
    .replace(/&gt;/gi, ">")
    .replace(/\s+/g, " ")
    .trim();
}

function escapeHtml(value: string) {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;");
}

export function safeHref(raw: string) {
  const href = raw.trim().replace(/&amp;/g, "&");
  if (!href || href.startsWith("//") || /^(?:javascript|data|vbscript):/i.test(href)) {
    return "";
  }
  if (href.startsWith("/") || href.startsWith("#") || href.startsWith("mailto:")) {
    return href;
  }
  if (/^www\./i.test(href)) return safeHref(`https://${href}`);
  try {
    const url = new URL(href);
    if (url.protocol === "http:" || url.protocol === "https:") return url.href;
  } catch {
    return "";
  }
  return "";
}

/** Aceita um domínio solto, do tipo fonte.com/caminho. */
export function normalizeLinkHref(raw: string) {
  const trimmed = raw.trim();
  if (!trimmed) return "";
  if (/^[\w.-]+\.[a-z]{2,}(?:[/:?#]|$)/i.test(trimmed)) {
    return safeHref(`https://${trimmed}`);
  }
  return safeHref(trimmed);
}

function escapeAttr(value: string) {
  return value.replace(/&/g, "&amp;").replace(/"/g, "&quot;");
}

function rewriteAnchors(html: string) {
  const anchor = /<a\b([^>]*)>((?:(?!<a\b)[\s\S])*?)<\/a>/gi;
  let prev = "";
  let cur = html;
  while (cur !== prev) {
    prev = cur;
    cur = cur.replace(anchor, (_full, attrs: string, inner: string) => {
      const href = /href\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>]+))/i.exec(attrs);
      const safe = safeHref(href?.[1] || href?.[2] || href?.[3] || "");
      if (!safe) return inner;
      return `<a href="${escapeAttr(safe)}">${inner}</a>`;
    });
  }
  return cur;
}

function promoteInlineStyle(html: string) {
  const styled = /<span\b([^>]*)>((?:(?!<span\b)[\s\S])*?)<\/span>/gi;
  let prev = "";
  let cur = html;
  while (cur !== prev) {
    prev = cur;
    cur = cur.replace(styled, (_full, attrs: string, inner: string) => {
      const style = /style\s*=\s*(?:"([^"]*)"|'([^']*)')/i.exec(attrs);
      const css = style?.[1] || style?.[2] || "";
      const bold = /font-weight\s*:\s*(?:bold|[6-9]00)/i.test(css);
      const italic = /font-style\s*:\s*italic/i.test(css);
      let out = inner;
      if (italic) out = `<em>${out}</em>`;
      if (bold) out = `<strong>${out}</strong>`;
      return out;
    });
  }
  return cur;
}

function convertLeafDivs(html: string) {
  const leaf = /<div\b[^>]*>((?:(?!<div\b)[\s\S])*?)<\/div>/gi;
  let prev = "";
  let cur = html;
  while (cur !== prev) {
    prev = cur;
    cur = cur.replace(leaf, (_full, inner: string) => {
      if (/<(?:p|h[1-6]|ul|ol|blockquote|table|thead|tbody|tr|figure|iframe|video)\b/i.test(inner)) {
        return inner;
      }
      return `<p>${inner}</p>`;
    });
  }
  return cur;
}

function explodeBulletBreaks(html: string) {
  return html.replace(/<p\b[^>]*>([\s\S]*?)<\/p>/gi, (full, inner: string) => {
    const parts = inner
      .split(/<br\s*\/?>/i)
      .map((part) => part.trim())
      .filter(Boolean);
    if (parts.length < 2) return full;
    const bullet = /^(?:•|&bull;|·|\*|-|–)\s+\S/i;
    const numbered = /^\d{1,2}[.)]\s+\S/;
    if (parts.every((part) => bullet.test(part)) || parts.every((part) => numbered.test(part))) {
      return parts.map((part) => `<p>${part}</p>`).join("");
    }
    return full;
  });
}

function groupLists(html: string) {
  const bullets = /(?:<p>\s*(?:•|&bull;|·|\*|-|–)\s+\S[\s\S]*?<\/p>\s*){2,}/gi;
  const numbered = /(?:<p>\s*\d{1,2}[.)]\s+\S[\s\S]*?<\/p>\s*){2,}/gi;
  return html
    .replace(bullets, (block) => {
      const items = [...block.matchAll(/<p>\s*(?:•|&bull;|·|\*|-|–)\s+([\s\S]*?)<\/p>/gi)]
        .map((match) => `<li>${match[1].trim()}</li>`)
        .join("");
      return items ? `<ul>${items}</ul>` : block;
    })
    .replace(numbered, (block) => {
      const items = [...block.matchAll(/<p>\s*\d{1,2}[.)]\s+([\s\S]*?)<\/p>/gi)]
        .map((match) => `<li>${match[1].trim()}</li>`)
        .join("");
      return items ? `<ol>${items}</ol>` : block;
    });
}

function flattenStructure(html: string) {
  let prev = "";
  let cur = html
    .replace(/<h2>\s*<p>([\s\S]*?)<\/p>\s*<\/h2>/gi, "<h2>$1</h2>")
    .replace(/<li>\s*<p>([\s\S]*?)<\/p>\s*<\/li>/gi, "<li>$1</li>");
  const nested = /<p>\s*(<(?:p|h2|ul|ol|blockquote|figure)\b[\s\S]*<\/(?:p|h2|ul|ol|blockquote|figure)>)\s*<\/p>/gi;
  while (cur !== prev) {
    prev = cur;
    cur = cur.replace(nested, "$1");
  }
  return cur.replace(/<blockquote>([\s\S]*?)<\/blockquote>/gi, (_full, inner: string) => {
    const body = inner.trim();
    if (!body) return "";
    if (/^<(?:p|ul|ol|h2|blockquote|figure)\b/i.test(body)) {
      return `<blockquote>${body}</blockquote>`;
    }
    return `<blockquote><p>${body}</p></blockquote>`;
  });
}

function stripStrongInH2(html: string) {
  return html.replace(/<h2>([\s\S]*?)<\/h2>/gi, (_full, inner: string) => {
    return `<h2>${inner.replace(/<\/?(?:strong|b)\b[^>]*>/gi, "")}</h2>`;
  });
}

function flattenCaptions(html: string) {
  return html.replace(/<figcaption>([\s\S]*?)<\/figcaption>/gi, (_full, inner: string) => {
    const text = inner
      .replace(/<br\s*\/?>/gi, " ")
      .replace(/<\/?(?:p|div)\b[^>]*>/gi, " ")
      .replace(/\s+/g, " ")
      .trim();
    return text ? `<figcaption>${text}</figcaption>` : "";
  });
}

function dropEmpty(html: string) {
  let prev = "";
  let cur = html;
  while (cur !== prev) {
    prev = cur;
    cur = cur
      .replace(/<p>(?:\s|&nbsp;|<br\s*\/?>)*<\/p>/gi, "")
      .replace(/<li>(?:\s|&nbsp;|<br\s*\/?>)*<\/li>/gi, "")
      .replace(/<h2>(?:\s|&nbsp;|<br\s*\/?>)*<\/h2>/gi, "")
      .replace(/<blockquote>(?:\s|&nbsp;|<br\s*\/?>|<p>(?:\s|&nbsp;|<br\s*\/?>)*<\/p>)*<\/blockquote>/gi, "")
      .replace(/<(ul|ol)>\s*<\/\1>/gi, "");
  }
  return cur.trim();
}

const LOCAL_MEDIA = /^\/(?:uploads|media|images)\//;
const LOCAL_VIDEO = /^\/uploads\/[a-zA-Z0-9._-]+\.(?:mp4|webm)$/;

function allowedImage(src: string) {
  if (LOCAL_MEDIA.test(src)) return true;
  if (!src.startsWith("/img?")) return false;
  try {
    const inner = new URL(src, "https://ajoiabrasil.com.br").searchParams.get("src") || "";
    return LOCAL_MEDIA.test(inner);
  } catch {
    return false;
  }
}

export function cleanEditorHtml(html: string) {
  const prepared = groupLists(
    explodeBulletBreaks(
      convertLeafDivs(
        promoteInlineStyle(
          rewriteAnchors(html.replace(/&nbsp;/gi, " ").replace(/\u00a0/g, " "))
        )
      )
    )
  );
  const clean = sanitizeHtml(prepared, {
    allowedTags: [
      "p",
      "br",
      "h2",
      "blockquote",
      "ul",
      "ol",
      "li",
      "strong",
      "em",
      "a",
      "figure",
      "figcaption",
      "img",
      "iframe",
      "video",
    ],
    allowedAttributes: {
      a: ["href"],
      img: ["src", "alt"],
      iframe: ["src", "title", "allow", "allowfullscreen", "loading"],
      video: ["src", "controls", "preload"],
    },
    allowedSchemes: ["http", "https", "mailto"],
    allowedIframeHostnames: ["www.youtube.com", "www.youtube-nocookie.com"],
    transformTags: {
      h1: () => ({ tagName: "h2", attribs: {} }),
      h3: () => ({ tagName: "h2", attribs: {} }),
      h4: () => ({ tagName: "h2", attribs: {} }),
      h5: () => ({ tagName: "h2", attribs: {} }),
      h6: () => ({ tagName: "h2", attribs: {} }),
      b: () => ({ tagName: "strong", attribs: {} }),
      i: () => ({ tagName: "em", attribs: {} }),
      td: () => ({ tagName: "p", attribs: {} }),
      th: () => ({ tagName: "p", attribs: {} }),
      img: (_tag, attribs) => ({
        tagName: "img",
        attribs: {
          src: attribs.src || "",
          alt: attribs.alt?.trim() || "Imagem da matéria",
        },
      }),
      video: (_tag, attribs) => ({
        tagName: "video",
        attribs: {
          src: attribs.src || "",
          controls: "controls",
          preload: "metadata",
        },
      }),
    },
    exclusiveFilter: (frame) => {
      if (frame.tag === "img") return !allowedImage(frame.attribs.src || "");
      if (frame.tag === "video") return !LOCAL_VIDEO.test(frame.attribs.src || "");
      return false;
    },
  });
  return flattenCaptions(dropEmpty(stripStrongInH2(flattenStructure(clean))));
}

function plainBlocksToHtml(text: string) {
  return text
    .split(/\n{2,}/)
    .map((block) => block.trim())
    .filter(Boolean)
    .map((block) => `<p>${escapeHtml(block).replace(/\n/g, "<br />")}</p>`)
    .join("");
}

export function toEditorHtml(value: string) {
  const source = value.replace(/\r\n/g, "\n").replace(/\r/g, "\n").trim();
  if (!source) return "";
  if (HTML_TAG.test(source)) return cleanEditorHtml(source);
  return cleanEditorHtml(plainBlocksToHtml(source));
}

export function displayHtml(value: string) {
  const source = value.replace(/\r\n/g, "\n").replace(/\r/g, "\n").trim();
  if (!source) return "<p><br></p>";
  if (HTML_TAG.test(source)) return source;
  return toEditorHtml(source) || "<p><br></p>";
}
