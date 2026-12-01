import { existsSync, readFileSync } from "fs";
import path from "path";
import React from "react";
import { ImageResponse } from "next/og";
import sharp from "sharp";
import { getUploadDir } from "@/lib/upload-dir";

const SIZE = 1200;
const fontPath = path.join(process.cwd(), "src/assets/fonts/Fraunces-Bold.ttf");

let fontBytes: ArrayBuffer | null = null;
let featherUri: string | null = null;

function fontData() {
  if (fontBytes) return fontBytes;
  const file = readFileSync(fontPath);
  fontBytes = file.buffer.slice(file.byteOffset, file.byteOffset + file.byteLength) as ArrayBuffer;
  return fontBytes;
}

function localImageFile(src: string | undefined) {
  if (!src || !src.startsWith("/") || src.includes("\\") || src.includes("\0") || src.includes("..")) {
    return null;
  }
  const clean = src.split("?")[0] || "";
  const uploads = clean.startsWith("/uploads/");
  const media = clean.startsWith("/media/") || clean.startsWith("/images/");
  if (!uploads && !media) return null;

  const root = path.resolve(uploads ? getUploadDir() : path.join(process.cwd(), "public"));
  const relative = uploads ? clean.slice("/uploads/".length) : clean.slice(1);
  const full = path.resolve(root, relative);
  const fromRoot = path.relative(root, full);
  if (fromRoot.startsWith("..") || path.isAbsolute(fromRoot)) return null;
  return existsSync(full) ? full : null;
}

async function featherMark() {
  if (featherUri) return featherUri;
  const source = sharp(path.join(process.cwd(), "public/images/og.jpg")).resize(640, 640).ensureAlpha();
  const { data, info } = await source.raw().toBuffer({ resolveWithObject: true });
  for (let i = 0; i < data.length; i += 4) {
    const max = Math.max(data[i], data[i + 1], data[i + 2]);
    data[i + 3] = max < 24 ? 0 : max;
  }
  const png = await sharp(data, {
    raw: { width: info.width, height: info.height, channels: 4 },
  })
    .trim({ threshold: 1 })
    .resize(132, 132, {
      fit: "contain",
      background: { r: 0, g: 0, b: 0, alpha: 0 },
    })
    .png()
    .toBuffer();
  featherUri = `data:image/png;base64,${png.toString("base64")}`;
  return featherUri;
}

async function coverUri(src: string | undefined) {
  const file = localImageFile(src);
  if (!file) return null;
  try {
    const jpeg = await sharp(file)
      .rotate()
      .resize(SIZE, SIZE, { fit: "cover", position: "attention" })
      .jpeg({ quality: 80 })
      .toBuffer();
    return `data:image/jpeg;base64,${jpeg.toString("base64")}`;
  } catch {
    return null;
  }
}

async function coverFrom(src: string | undefined, fallback: string | undefined) {
  return (await coverUri(src)) || (src !== fallback ? await coverUri(fallback) : null);
}

function cardTitle(value: string) {
  const text = value.replace(/\s+/g, " ").trim();
  const capped = text.length > 150 ? `${text.slice(0, 148).replace(/\s+\S*$/, "")}…` : text;
  const upper = capped === capped.toUpperCase();
  const size = upper
    ? capped.length <= 42
      ? 62
      : capped.length <= 78
        ? 50
        : 42
    : capped.length <= 62
      ? 66
      : capped.length <= 108
        ? 54
        : 44;
  return { text: capped || "Ajoia Brasil", size };
}

export async function renderShareCard(input: {
  title: string;
  imageSrc?: string;
  fallbackSrc?: string;
}) {
  const { text, size } = cardTitle(input.title);
  const [photo, feather] = await Promise.all([
    coverFrom(input.imageSrc, input.fallbackSrc),
    featherMark(),
  ]);

  const png = new ImageResponse(
    <div
      style={{
        width: SIZE,
        height: SIZE,
        display: "flex",
        position: "relative",
        backgroundColor: "#070708",
        fontFamily: "Fraunces",
      }}
    >
      {photo ? (
        <img
          src={photo}
          width={SIZE}
          height={SIZE}
          style={{ position: "absolute", top: 0, left: 0 }}
        />
      ) : null}
      <div
        style={{
          position: "absolute",
          left: 0,
          bottom: 0,
          width: SIZE,
          height: 760,
          display: "flex",
          backgroundImage:
            "linear-gradient(to top, rgba(0,0,0,0.94) 0%, rgba(0,0,0,0.78) 38%, rgba(0,0,0,0.28) 70%, rgba(0,0,0,0) 100%)",
        }}
      />
      <div
        style={{
          position: "absolute",
          top: 48,
          right: 48,
          width: 176,
          height: 176,
          borderRadius: 28,
          backgroundColor: "rgba(0,0,0,0.72)",
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
        }}
      >
        <img src={feather} width={132} height={132} />
      </div>
      <div
        style={{
          position: "absolute",
          left: 72,
          bottom: 68,
          width: 1056,
          display: "flex",
          flexDirection: "column",
        }}
      >
        <div
          style={{
            width: 72,
            height: 6,
            backgroundColor: "#e8c56b",
            display: "flex",
            marginBottom: 28,
          }}
        />
        <div
          style={{
            display: "flex",
            width: 1056,
            color: "#ffffff",
            fontSize: size,
            fontWeight: 700,
            lineHeight: 1.08,
            letterSpacing: "-0.02em",
            textShadow: "0 2px 18px rgba(0,0,0,0.55)",
          }}
        >
          {text}
        </div>
      </div>
    </div>,
    {
      width: SIZE,
      height: SIZE,
      fonts: [{ name: "Fraunces", data: fontData(), weight: 700 }],
    },
  );

  const bytes = Buffer.from(await png.arrayBuffer());
  return sharp(bytes).jpeg({ quality: 82 }).toBuffer();
}
