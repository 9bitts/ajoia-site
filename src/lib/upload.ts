import { mkdir, writeFile } from "fs/promises";
import path from "path";
import { embeddedImageText, type ImageFacts } from "@/lib/image-facts";
import { getUploadDir } from "@/lib/upload-dir";

export { getUploadDir };

export async function saveUploadedImage(file: File) {
  const saved = await saveUploadedImageFile(file);
  return saved.url;
}

export async function saveUploadedImageFile(file: File): Promise<ImageFacts & { url: string }> {
  const sharp = (await import("sharp")).default;
  const bytes = Buffer.from(await file.arrayBuffer());
  let text = { caption: "", credit: "" };
  try {
    const source = await sharp(bytes).metadata();
    text = embeddedImageText(source);
  } catch {
    text = { caption: "", credit: "" };
  }
  const compressed = await sharp(bytes)
    .rotate()
    .resize({ width: 1600, withoutEnlargement: true })
    .jpeg({ quality: 78, mozjpeg: true })
    .toBuffer();
  const saved = await sharp(compressed).metadata();

  const dir = getUploadDir();
  await mkdir(dir, { recursive: true });

  const filename = `${Date.now()}-${Math.random().toString(36).slice(2, 8)}.jpg`;
  const fullPath = path.join(dir, filename);
  await writeFile(fullPath, compressed);

  return {
    url: `/uploads/${filename}`,
    width: saved.width || 0,
    height: saved.height || 0,
    bytes: compressed.length,
    caption: text.caption,
    credit: text.credit,
  };
}

export async function saveUploadedVideo(file: File) {
  const ext = file.type === "video/webm" ? "webm" : "mp4";
  const bytes = Buffer.from(await file.arrayBuffer());
  const dir = getUploadDir();
  await mkdir(dir, { recursive: true });
  const filename = `${Date.now()}-${Math.random().toString(36).slice(2, 8)}.${ext}`;
  await writeFile(path.join(dir, filename), bytes);
  return `/uploads/${filename}`;
}
