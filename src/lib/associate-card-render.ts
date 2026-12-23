import { readFile } from "node:fs/promises";
import { createRequire } from "node:module";
import path from "node:path";
import sharp, { type OverlayOptions } from "sharp";

const require = createRequire(import.meta.url);
const opentype = require("opentype.js") as {
  parse(buffer: ArrayBuffer): {
    getAdvanceWidth(text: string, fontSize: number): number;
    getPath(text: string, x: number, y: number, fontSize: number): { toPathData(decimals?: number): string };
  };
};
const QRCode = require("qrcode") as {
  toBuffer(
    text: string,
    options?: {
      type?: "png";
      margin?: number;
      width?: number;
      errorCorrectionLevel?: "L" | "M" | "Q" | "H";
      color?: { dark?: string; light?: string };
    },
  ): Promise<Buffer>;
};
import {
  CARD_PRESIDENT,
  CARD_VALIDITY,
  cardBirthLabel,
  cardCategoryLines,
  cardCpfLabel,
  cardDrtLine,
  cardNationalityLine,
  cardParentageLine,
  cardProfessionLine,
  cardRegistrationLabel,
  type CardRecord,
} from "@/lib/associate-card";
import { associateQrPath } from "@/lib/associate-open";
import { absoluteUrl } from "@/lib/site-url";

const DPI = 300;
const CARD_W = Math.round((85.6 / 25.4) * DPI);
const CARD_H = Math.round((53.98 / 25.4) * DPI);
const MARGIN = Math.round((10 / 25.4) * DPI);
const NAVY = "#1c2d4f";
const GOLD = "#b0893e";
const ORANGE = "#e08a2a";

type Font = ReturnType<typeof opentype.parse>;

let fonts: { bold: Font; regular: Font } | null = null;

async function loadFonts() {
  if (fonts) return fonts;
  const dir = path.join(process.cwd(), "src", "assets", "fonts");
  const [bold, regular] = await Promise.all([
    readFile(path.join(dir, "Manrope-Bold.ttf")),
    readFile(path.join(dir, "Manrope-Regular.ttf")),
  ]);
  fonts = {
    bold: opentype.parse(bold.buffer.slice(bold.byteOffset, bold.byteOffset + bold.byteLength)),
    regular: opentype.parse(regular.buffer.slice(regular.byteOffset, regular.byteOffset + regular.byteLength)),
  };
  return fonts;
}

function escapeXml(value: string) {
  return value.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
}

function textPath(
  font: Font,
  text: string,
  x: number,
  y: number,
  size: number,
  fill: string,
  anchor: "start" | "middle" | "end" = "start",
) {
  const width = font.getAdvanceWidth(text, size);
  const left = anchor === "middle" ? x - width / 2 : anchor === "end" ? x - width : x;
  return `<path d="${font.getPath(text, left, y, size).toPathData(2)}" fill="${fill}"/>`;
}

function fitSize(font: Font, text: string, size: number, maxWidth: number) {
  let next = size;
  while (next > 11 && font.getAdvanceWidth(text, next) > maxWidth) next -= 0.5;
  return next;
}

function wrapWords(text: string, maxChars: number) {
  const words = text.trim().split(/\s+/).filter(Boolean);
  const lines: string[] = [];
  let current = "";
  for (const word of words) {
    const next = current ? `${current} ${word}` : word;
    if (current && next.length > maxChars) {
      lines.push(current);
      current = word;
    } else current = next;
  }
  if (current) lines.push(current);
  return lines.slice(0, 3);
}

function cardBackground(side: "frente" | "verso") {
  const waves = Array.from({ length: 9 }, (_, index) => {
    const y = 40 + index * 68;
    return `<path d="M-20 ${y} C 180 ${y - 36}, 340 ${y + 42}, 520 ${y - 8} S 860 ${y + 30}, 1040 ${y - 18}" fill="none" stroke="#d5d0c2" stroke-width="1.2"/>`;
  }).join("");
  const frontFrame =
    side === "frente"
      ? `<rect x="0" y="0" width="${CARD_W}" height="${CARD_H}" fill="none" stroke="#5e5e5e" stroke-width="18"/>
    <rect x="18" y="18" width="16" height="${CARD_H - 36}" fill="#1f8a3c"/>
    <rect x="34" y="18" width="16" height="${CARD_H - 36}" fill="#f0d000"/>`
      : "";
  return Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${CARD_W}" height="${CARD_H}">
    <rect width="${CARD_W}" height="${CARD_H}" fill="#e7e2d4"/>
    ${waves}
    <path d="M620 40 C 760 10, 900 80, 1040 20 L 1040 220 C 900 180, 780 250, 640 190 Z" fill="#dfe6cf" opacity="0.55"/>
    <path d="M700 430 C 820 390, 930 470, 1040 410 L 1040 638 L 760 638 C 820 560, 740 500, 700 430 Z" fill="#dfe6cf" opacity="0.45"/>
    ${frontFrame}
  </svg>`);
}

async function navyLogo(width: number, wordmarkOnly = false) {
  const source = path.join(process.cwd(), "public", "images", "logo-ajoia.png");
  const prepared = wordmarkOnly
    ? sharp(source).extract({ left: 0, top: 0, width: 1168, height: 430 })
    : sharp(source);
  const resized = await prepared.resize({ width }).ensureAlpha().png().toBuffer();
  const meta = await sharp(resized).metadata();
  const alpha = await sharp(resized).extractChannel(3).toBuffer();
  const tinted = await sharp({
    create: {
      width: meta.width || width,
      height: meta.height || width,
      channels: 3,
      background: NAVY,
    },
  })
    .joinChannel(alpha)
    .png()
    .toBuffer();
  return { buffer: tinted, width: meta.width || width, height: meta.height || Math.round(width * 0.47) };
}

async function roundedPhoto(bytes: Buffer, width: number, height: number) {
  const photo = await sharp(bytes).rotate().resize(width, height, { fit: "cover", position: "attention" }).jpeg().toBuffer();
  const mask = Buffer.from(
    `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}"><rect width="${width}" height="${height}" rx="18" ry="18" fill="#fff"/></svg>`,
  );
  return sharp(photo).composite([{ input: mask, blend: "dest-in" }]).png().toBuffer();
}

export async function renderCardFace(row: CardRecord, photo: Buffer, side: "frente" | "verso") {
  const { bold, regular } = await loadFonts();
  const logo = await navyLogo(side === "frente" ? 250 : 210, side === "frente");
  const parts: string[] = [];

  if (side === "frente") {
    const nameLines = wrapWords(row.professionalName.toUpperCase(), 16);
    nameLines.forEach((line, index) => {
      const size = fitSize(bold, line, 34, 250);
      parts.push(textPath(bold, line, 78, 292 + index * 38, size, NAVY));
    });
    const [categoryPt, categoryEn] = cardCategoryLines(row.category);
    parts.push(`<line x1="78" y1="372" x2="300" y2="372" stroke="${GOLD}" stroke-width="2"/>`);
    parts.push(textPath(bold, categoryPt, 78, 402, fitSize(bold, categoryPt, 18, 230), NAVY));
    if (categoryEn) parts.push(textPath(regular, categoryEn, 78, 424, 15, NAVY));

    const registration = cardRegistrationLabel(row.registrationNumber);
    const profession = cardProfessionLine(row.profession);
    const drt = cardDrtLine(row.professionalRegistry, row.registryEntity);
    parts.push(textPath(bold, "REGISTRO AJOIA", 980, 268, 16, NAVY, "end"));
    parts.push(textPath(bold, registration, 980, 300, 28, NAVY, "end"));
    parts.push(textPath(bold, profession, 980, 328, fitSize(bold, profession, 15, 280), NAVY, "end"));
    parts.push(textPath(bold, drt, 980, 352, fitSize(bold, drt, 15, 280), NAVY, "end"));
    parts.push(`<line x1="700" y1="372" x2="980" y2="372" stroke="${GOLD}" stroke-width="2"/>`);
    parts.push(textPath(bold, "VALIDADE / VALID UNTIL", 980, 400, 14, NAVY, "end"));
    parts.push(textPath(bold, CARD_VALIDITY, 980, 428, 22, NAVY, "end"));
    parts.push(textPath(bold, "PRESIDENTE", 980, 500, 13, NAVY, "end"));
    parts.push(textPath(bold, CARD_PRESIDENT, 980, 524, fitSize(bold, CARD_PRESIDENT, 16, 280), NAVY, "end"));

    parts.push(textPath(bold, "BRASIL", 168, 168, 16, NAVY));
    parts.push(textPath(bold, "ASSOCIAÇÃO BRASILEIRA DE JORNALISTAS", 980, 78, 15, NAVY, "end"));
    parts.push(textPath(bold, "INDEPENDENTES E AFILIADOS", 980, 98, 15, NAVY, "end"));
    parts.push(textPath(regular, "BRAZILIAN ASSOCIATION OF INDEPENDENT", 980, 122, 12, NAVY, "end"));
    parts.push(textPath(regular, "JOURNALISTS AND AFFILIATES", 980, 138, 12, NAVY, "end"));
  } else {
    parts.push(textPath(bold, "INFORMAÇÕES PESSOAIS / PERSONAL INFORMATION", CARD_W / 2, 78, 18, NAVY, "middle"));
    parts.push(`<line x1="70" y1="98" x2="${CARD_W - 70}" y2="98" stroke="${GOLD}" stroke-width="2"/>`);
    const lines = [
      row.fullName.trim(),
      `CPF / TAX ID: ${cardCpfLabel(row.cpf)}`,
      `NASCIMENTO / DATE OF BIRTH: ${cardBirthLabel(row.birthDate)}`,
      `NACIONALIDADE / NATIONALITY: ${cardNationalityLine(row.nationality)}`,
      `FILIAÇÃO / PARENTS: ${cardParentageLine(row.parentage)}`,
    ];
    lines.forEach((line, index) => {
      const size = fitSize(bold, line, index === 0 ? 22 : 16, CARD_W - 140);
      parts.push(textPath(bold, line, 78, 140 + index * 32, size, NAVY));
    });
    parts.push(textPath(regular, "www.ajoiabrasil.com.br", CARD_W / 2, 360, 16, NAVY, "middle"));
    parts.push(textPath(bold, "ASSOCIAÇÃO BRASILEIRA DE JORNALISTAS INDEPENDENTES E AFILIADOS", CARD_W / 2, 400, fitSize(bold, "ASSOCIAÇÃO BRASILEIRA DE JORNALISTAS INDEPENDENTES E AFILIADOS", 13, CARD_W - 120), NAVY, "middle"));
    parts.push(textPath(regular, "Fundada em 7 de setembro de 2025 / Founded on september 7, 2025", CARD_W / 2, 424, 13, NAVY, "middle"));
  }

  const svg = Buffer.from(
    `<svg xmlns="http://www.w3.org/2000/svg" width="${CARD_W}" height="${CARD_H}">${parts.join("")}</svg>`,
  );

  const layers: OverlayOptions[] = [{ input: svg, top: 0, left: 0 }];
  if (side === "frente") {
    layers.push({ input: logo.buffer, top: 42, left: 68 });
    const photoW = 168;
    const photoH = 214;
    const photoLeft = Math.round((CARD_W - photoW) / 2);
    const photoTop = 248;
    const rounded = await roundedPhoto(photo, photoW, photoH);
    const frame = Buffer.from(
      `<svg xmlns="http://www.w3.org/2000/svg" width="${photoW + 10}" height="${photoH + 10}"><rect x="3" y="3" width="${photoW + 4}" height="${photoH + 4}" rx="20" ry="20" fill="none" stroke="${ORANGE}" stroke-width="6"/></svg>`,
    );
    layers.push({ input: frame, top: photoTop - 5, left: photoLeft - 5 });
    layers.push({ input: rounded, top: photoTop, left: photoLeft });

    const qrUrl = absoluteUrl(associateQrPath(row.registrationNumber, row.id));
    const qr = await QRCode.toBuffer(qrUrl, {
      type: "png",
      margin: 0,
      width: 118,
      errorCorrectionLevel: "H",
      color: { dark: NAVY, light: "#0000" },
    });
    layers.push({ input: qr, top: 438, left: 88 });
  } else {
    layers.push({
      input: logo.buffer,
      top: 448,
      left: Math.round((CARD_W - logo.width) / 2),
    });
  }

  return sharp(cardBackground(side)).composite(layers).png().toBuffer();
}

function cropMarks(width: number, height: number) {
  const left = MARGIN;
  const top = MARGIN;
  const right = MARGIN + CARD_W;
  const bottom = MARGIN + CARD_H;
  const gap = 10;
  const len = 36;
  const mark = (x1: number, y1: number, x2: number, y2: number) =>
    `<line x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}" stroke="#111" stroke-width="1.5"/>`;
  return Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}">
    ${mark(left - gap - len, top, left - gap, top)}
    ${mark(left, top - gap - len, left, top - gap)}
    ${mark(right + gap, top, right + gap + len, top)}
    ${mark(right, top - gap - len, right, top - gap)}
    ${mark(left - gap - len, bottom, left - gap, bottom)}
    ${mark(left, bottom + gap, left, bottom + gap + len)}
    ${mark(right + gap, bottom, right + gap + len, bottom)}
    ${mark(right, bottom + gap, right, bottom + gap + len)}
  </svg>`);
}

export async function renderPrintSheet(card: Buffer, side: "Frente" | "Verso") {
  const width = CARD_W + MARGIN * 2;
  const height = CARD_H + MARGIN * 2;
  const { regular } = await loadFonts();
  const caption = `${side} · corte 85,6 × 54 mm · 300 dpi`;
  const label = Buffer.from(
    `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}">${textPath(regular, caption, width / 2, height - 28, 16, "#333", "middle")}</svg>`,
  );
  return sharp({
    create: { width, height, channels: 3, background: "#ffffff" },
  })
    .composite([
      { input: card, top: MARGIN, left: MARGIN },
      { input: cropMarks(width, height), top: 0, left: 0 },
      { input: label, top: 0, left: 0 },
    ])
    .jpeg({ quality: 92 })
    .toBuffer();
}

function pdfEscape(value: string) {
  return value.replace(/\\/g, "\\\\").replace(/\(/g, "\\(").replace(/\)/g, "\\)");
}

export function cardPdf(pages: { jpeg: Buffer; width: number; height: number }[]) {
  const objects: Buffer[] = [];
  const offsets: number[] = [0];
  const add = (body: Buffer | string) => {
    objects.push(typeof body === "string" ? Buffer.from(body) : body);
  };

  add("<< /Type /Catalog /Pages 2 0 R >>");
  const kids = pages.map((_, index) => `${3 + index * 3} 0 R`).join(" ");
  add(`<< /Type /Pages /Count ${pages.length} /Kids [${kids}] >>`);

  pages.forEach((page, index) => {
    const pageId = 3 + index * 3;
    const imageId = pageId + 1;
    const contentId = pageId + 2;
    const widthPt = (page.width / DPI) * 72;
    const heightPt = (page.height / DPI) * 72;
    add(
      `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${widthPt.toFixed(2)} ${heightPt.toFixed(2)}] /Resources << /XObject << /Im${index} ${imageId} 0 R >> >> /Contents ${contentId} 0 R >>`,
    );
    add(
      Buffer.concat([
        Buffer.from(
          `<< /Type /XObject /Subtype /Image /Width ${page.width} /Height ${page.height} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ${page.jpeg.length} >>\nstream\n`,
        ),
        page.jpeg,
        Buffer.from("\nendstream"),
      ]),
    );
    const content = `q ${widthPt.toFixed(2)} 0 0 ${heightPt.toFixed(2)} 0 0 cm /Im${index} Do Q`;
    add(`<< /Length ${content.length} >>\nstream\n${content}\nendstream`);
  });

  const chunks: Buffer[] = [Buffer.from("%PDF-1.4\n")];
  let offset = chunks[0].length;
  objects.forEach((body, index) => {
    offsets.push(offset);
    const header = Buffer.from(`${index + 1} 0 obj\n`);
    const footer = Buffer.from("\nendobj\n");
    chunks.push(header, body, footer);
    offset += header.length + body.length + footer.length;
  });
  const xref = offset;
  const xrefLines = [`xref`, `0 ${objects.length + 1}`, `0000000000 65535 f `];
  for (let index = 1; index <= objects.length; index += 1) {
    xrefLines.push(`${String(offsets[index]).padStart(10, "0")} 00000 n `);
  }
  const trailer = `${xrefLines.join("\n")}\ntrailer\n<< /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF`;
  chunks.push(Buffer.from(trailer));
  return Buffer.concat(chunks);
}

export async function renderCardPdf(row: CardRecord, photo: Buffer) {
  const front = await renderPrintSheet(await renderCardFace(row, photo, "frente"), "Frente");
  const back = await renderPrintSheet(await renderCardFace(row, photo, "verso"), "Verso");
  const frontMeta = await sharp(front).metadata();
  const backMeta = await sharp(back).metadata();
  return cardPdf([
    { jpeg: front, width: frontMeta.width || 1, height: frontMeta.height || 1 },
    { jpeg: back, width: backMeta.width || 1, height: backMeta.height || 1 },
  ]);
}
