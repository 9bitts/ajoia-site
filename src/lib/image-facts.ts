export type ImageFacts = {
  width: number;
  height: number;
  bytes: number;
  caption: string;
  credit: string;
};

const EMPTY_TEXT = { caption: "", credit: "" };

export function formatImageBytes(bytes: number) {
  if (!Number.isFinite(bytes) || bytes <= 0) return "";
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${Math.max(1, Math.round(bytes / 1024))} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1).replace(".", ",")} MB`;
}

/** Legenda visível abaixo da foto. O título da matéria não se repete. */
export function visibleImageCaption(alt: string, title = "") {
  const text = alt.replace(/\s+/g, " ").trim();
  if (!text) return "";
  const headline = title.replace(/\s+/g, " ").trim();
  if (headline && text.localeCompare(headline, "pt-BR", { sensitivity: "base" }) === 0) {
    return "";
  }
  return text;
}

/** A legenda do arquivo entra quando o campo ainda está vazio ou só repete o título. */
export function captionForCover(current: string, title: string, incoming: string) {
  const next = incoming.replace(/\s+/g, " ").trim().slice(0, 300);
  const kept = current.replace(/\s+/g, " ").trim().slice(0, 300);
  if (next && !visibleImageCaption(kept, title)) return next;
  return kept || next;
}

export function composeImageCaption(
  typed: string,
  facts: { caption?: string; credit?: string }
) {
  const note = (facts.caption || "").replace(/\s+/g, " ").trim();
  const credit = (facts.credit || "").replace(/\s+/g, " ").trim();
  const own = typed.replace(/\s+/g, " ").trim();
  const parts: string[] = [];
  if (own) parts.push(own);
  else if (note) parts.push(note);
  const base = parts.join("");
  if (credit && !base.toLocaleLowerCase("pt-BR").includes(credit.toLocaleLowerCase("pt-BR"))) {
    parts.push(credit);
  }
  return parts.join(" — ").slice(0, 300);
}

function clean(value: string) {
  return value.replace(/\0/g, "").replace(/\s+/g, " ").trim().slice(0, 300);
}

function decodeBytes(bytes: Uint8Array) {
  const utf8 = new TextDecoder("utf-8", { fatal: false }).decode(bytes);
  if (!utf8.includes("\uFFFD")) return clean(utf8);
  return clean(new TextDecoder("latin1").decode(bytes));
}

function u16(bytes: Uint8Array, offset: number, little: boolean) {
  if (offset + 2 > bytes.length) return 0;
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  return little ? view.getUint16(offset, true) : view.getUint16(offset, false);
}

function u32(bytes: Uint8Array, offset: number, little: boolean) {
  if (offset + 4 > bytes.length) return 0;
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  return little ? view.getUint32(offset, true) : view.getUint32(offset, false);
}

function readIptc(iptc: Uint8Array | undefined) {
  const fields = new Map<number, string>();
  if (!iptc || iptc.length < 5) return fields;
  for (let i = 0; i < iptc.length - 5; i++) {
    if (iptc[i] !== 0x1c || iptc[i + 1] !== 2) continue;
    const dataset = iptc[i + 2];
    const length = u16(iptc, i + 3, false);
    const start = i + 5;
    if (!length || start + length > iptc.length) continue;
    const value = decodeBytes(iptc.subarray(start, start + length));
    if (value) fields.set(dataset, value);
    i += 4 + length;
  }
  return fields;
}

function xmpValue(xml: string, tag: string) {
  const block = xml.match(new RegExp(`<${tag}\\b[^>]*>([\\s\\S]*?)</${tag}>`, "i"));
  if (!block) return "";
  const item = block[1].match(/<rdf:li\b[^>]*>([\s\S]*?)<\/rdf:li>/i);
  const raw = (item ? item[1] : block[1]).replace(/<[^>]+>/g, " ");
  return clean(
    raw
      .replace(/&amp;/g, "&")
      .replace(/&lt;/g, "<")
      .replace(/&gt;/g, ">")
      .replace(/&quot;/g, '"')
  );
}

function readXmp(xmp: Uint8Array | undefined) {
  if (!xmp || !xmp.length) return EMPTY_TEXT;
  const xml = new TextDecoder("utf-8").decode(xmp);
  return {
    caption: xmpValue(xml, "dc:description") || xmpValue(xml, "dc:title"),
    credit: xmpValue(xml, "photoshop:Credit") || xmpValue(xml, "dc:creator") || xmpValue(xml, "dc:rights"),
  };
}

function readExif(exif: Uint8Array | undefined) {
  const empty = { description: "", artist: "", copyright: "" };
  if (!exif || exif.length < 12) return empty;
  const little = exif[0] === 0x49 && exif[1] === 0x49;
  const big = exif[0] === 0x4d && exif[1] === 0x4d;
  if (!little && !big) return empty;
  if (u16(exif, 2, little) !== 0x2a) return empty;

  const found = new Map<number, string>();
  const visit = (offset: number, depth: number) => {
    if (depth > 4 || offset < 0 || offset + 2 > exif.length) return;
    const count = u16(exif, offset, little);
    if (count > 200) return;
    for (let index = 0; index < count; index++) {
      const entry = offset + 2 + index * 12;
      if (entry + 12 > exif.length) return;
      const tag = u16(exif, entry, little);
      const type = u16(exif, entry + 2, little);
      const countValues = u32(exif, entry + 4, little);
      if (tag === 0x8769 && type === 4) {
        visit(u32(exif, entry + 8, little), depth + 1);
        continue;
      }
      if (type !== 2 || countValues < 2 || countValues > 2000) continue;
      let start = entry + 8;
      if (countValues > 4) start = u32(exif, entry + 8, little);
      if (start < 0 || start + countValues > exif.length) continue;
      const text = clean(new TextDecoder("utf-8").decode(exif.subarray(start, start + countValues - 1)));
      if (text) found.set(tag, text);
    }
  };
  visit(u32(exif, 4, little), 0);
  return {
    description: found.get(0x010e) || "",
    artist: found.get(0x013b) || "",
    copyright: found.get(0x8298) || "",
  };
}

function textFromParts(iptc: Uint8Array | undefined, xmp: Uint8Array | undefined, exif: Uint8Array | undefined) {
  const fields = readIptc(iptc);
  const fromXmp = readXmp(xmp);
  const fromExif = readExif(exif);
  return {
    caption: clean(fields.get(120) || fromXmp.caption || fromExif.description || fields.get(105) || ""),
    credit: clean(fields.get(110) || fromXmp.credit || fields.get(80) || fromExif.artist || fromExif.copyright || fields.get(116) || ""),
  };
}

export function embeddedImageText(meta: { iptc?: Uint8Array; xmp?: Uint8Array; exif?: Uint8Array }) {
  return textFromParts(meta.iptc, meta.xmp, meta.exif);
}

function startsWith(bytes: Uint8Array, text: string) {
  if (bytes.length < text.length) return false;
  for (let i = 0; i < text.length; i++) {
    if (bytes[i] !== text.charCodeAt(i)) return false;
  }
  return true;
}

function indexOfBytes(haystack: Uint8Array, needle: string, from = 0) {
  const bytes = Array.from(needle, (char) => char.charCodeAt(0));
  for (let i = from; i <= haystack.length - bytes.length; i++) {
    let found = true;
    for (let j = 0; j < bytes.length; j++) {
      if (haystack[i + j] !== bytes[j]) {
        found = false;
        break;
      }
    }
    if (found) return i;
  }
  return -1;
}

function photoshopIptc(bytes: Uint8Array) {
  let i = 0;
  while (i + 12 < bytes.length) {
    if (
      bytes[i] !== 0x38 ||
      bytes[i + 1] !== 0x42 ||
      bytes[i + 2] !== 0x49 ||
      bytes[i + 3] !== 0x4d
    ) {
      i += 1;
      continue;
    }
    const id = u16(bytes, i + 4, false);
    const nameLen = bytes[i + 6];
    const nameSize = 1 + nameLen;
    const pos = i + 6 + nameSize + (nameSize % 2);
    if (pos + 4 > bytes.length) break;
    const size = u32(bytes, pos, false);
    const dataStart = pos + 4;
    if (size < 0 || dataStart + size > bytes.length) break;
    if (id === 0x0404 && size > 0) return bytes.subarray(dataStart, dataStart + size);
    i = dataStart + size + (size % 2);
  }
  return undefined;
}

function firstText(
  current: { caption: string; credit: string },
  next: { caption: string; credit: string }
) {
  return {
    caption: current.caption || next.caption,
    credit: current.credit || next.credit,
  };
}

/** Lê legenda e crédito do arquivo original, antes de recortar ou comprimir. */
export function readEmbeddedImageFile(bytes: Uint8Array) {
  let text = EMPTY_TEXT;
  if (bytes.length >= 2 && bytes[0] === 0xff && bytes[1] === 0xd8) {
    let offset = 2;
    while (offset + 4 < bytes.length) {
      if (bytes[offset] !== 0xff) break;
      while (offset < bytes.length && bytes[offset] === 0xff) offset += 1;
      const marker = bytes[offset++];
      if (marker === 0xd9 || marker === 0xda) break;
      if (offset + 2 > bytes.length) break;
      const length = u16(bytes, offset, false);
      if (length < 2 || offset + length > bytes.length) break;
      const payload = bytes.subarray(offset + 2, offset + length);
      if (marker === 0xe1 && startsWith(payload, "Exif\0\0")) {
        text = firstText(text, textFromParts(undefined, undefined, payload.subarray(6)));
      } else if (marker === 0xe1 && startsWith(payload, "http://ns.adobe.com/xap/1.0/\0")) {
        text = firstText(text, textFromParts(undefined, payload.subarray(29), undefined));
      } else if (marker === 0xed && startsWith(payload, "Photoshop 3.0\0")) {
        text = firstText(text, textFromParts(photoshopIptc(payload.subarray(14)), undefined, undefined));
      }
      offset += length;
    }
  }

  if (!text.caption || !text.credit) {
    const xmpAt = indexOfBytes(bytes, "<x:xmpmeta");
    const xmpEnd = indexOfBytes(bytes, "</x:xmpmeta>");
    if (xmpAt >= 0 && xmpEnd > xmpAt) {
      text = firstText(text, textFromParts(undefined, bytes.subarray(xmpAt, xmpEnd + 12), undefined));
    }
  }
  if (!text.caption || !text.credit) {
    const psAt = indexOfBytes(bytes, "Photoshop 3.0\0");
    if (psAt >= 0) {
      text = firstText(text, textFromParts(photoshopIptc(bytes.subarray(psAt + 14)), undefined, undefined));
    }
  }
  if (!text.caption || !text.credit) {
    const exifAt = indexOfBytes(bytes, "Exif\0\0");
    if (exifAt >= 0) {
      text = firstText(text, textFromParts(undefined, undefined, bytes.subarray(exifAt + 6)));
    }
  }
  return text;
}
