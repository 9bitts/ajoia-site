import { mkdir, readFile, unlink, writeFile } from "fs/promises";
import path from "path";

const PHOTO_BYTES = 20 * 1024 * 1024;
const DOCUMENT_BYTES = 12 * 1024 * 1024;
const KEY = /^[a-zA-Z0-9._-]+$/;

export type AssociateFileSlot = "carteira" | "coluna" | "documento" | "registro";

export function associateFileDir() {
  const explicit = process.env.ASSOCIATE_PRIVATE_DIR?.trim();
  if (explicit) return explicit;
  const uploads = process.env.UPLOAD_DIR?.trim();
  if (uploads) return path.join(path.dirname(uploads), "associados");
  return path.join(process.cwd(), "data", "associados");
}

function safeKey(key: string) {
  return KEY.test(key) && !key.includes("..");
}

async function writePrivate(filename: string, bytes: Buffer) {
  const dir = associateFileDir();
  await mkdir(dir, { recursive: true });
  await writeFile(path.join(dir, filename), bytes);
  return filename;
}

function randomName(ext: string) {
  return `${Date.now()}-${Math.random().toString(36).slice(2, 10)}.${ext}`;
}

async function savePhoto(file: File, label: string) {
  if (file.size <= 0) return { error: `Envie ${label}.` };
  if (file.size > PHOTO_BYTES) return { error: `${label} pode ter até 20 MB.` };
  const sharp = (await import("sharp")).default;
  const source = Buffer.from(await file.arrayBuffer());
  try {
    const compressed = await sharp(source)
      .rotate()
      .resize({ width: 1600, withoutEnlargement: true })
      .jpeg({ quality: 80, mozjpeg: true })
      .toBuffer();
    const key = await writePrivate(randomName("jpg"), compressed);
    return { key };
  } catch {
    return { error: `Não foi possível ler ${label}. Envie JPG, PNG ou WebP.` };
  }
}

async function saveDocument(file: File, label: string) {
  if (file.size <= 0) return { error: `Envie ${label}.` };
  if (file.size > DOCUMENT_BYTES) return { error: `${label} pode ter até 12 MB.` };
  const bytes = Buffer.from(await file.arrayBuffer());
  const isPdf = bytes.subarray(0, 5).toString("utf8") === "%PDF-";
  if (isPdf) {
    const key = await writePrivate(randomName("pdf"), bytes);
    return { key };
  }
  const sharp = (await import("sharp")).default;
  try {
    const compressed = await sharp(bytes)
      .rotate()
      .resize({ width: 2000, withoutEnlargement: true })
      .jpeg({ quality: 82, mozjpeg: true })
      .toBuffer();
    const key = await writePrivate(randomName("jpg"), compressed);
    return { key };
  } catch {
    return { error: `${label} precisa ser JPG, PNG, WebP ou PDF.` };
  }
}

export async function saveAssociateSlot(slot: AssociateFileSlot, file: File) {
  if (slot === "carteira") return savePhoto(file, "a foto 3x4");
  if (slot === "coluna") return savePhoto(file, "a foto de colunista");
  if (slot === "documento") return saveDocument(file, "A cópia do documento");
  return saveDocument(file, "A cópia do registro profissional");
}

export async function saveAssociateBytes(bytes: Buffer, ext: string) {
  const clean = ext.replace(/^\./, "").toLowerCase();
  if (!["jpg", "jpeg", "png", "pdf", "webp"].includes(clean)) {
    return { error: "Formato de documento não aceito." };
  }
  const key = await writePrivate(randomName(clean === "jpeg" ? "jpg" : clean), bytes);
  return { key };
}

export async function removeAssociateFile(key: string) {
  if (!safeKey(key)) return;
  await unlink(path.join(associateFileDir(), key)).catch(() => undefined);
}

export async function readAssociateFile(key: string) {
  if (!safeKey(key)) return null;
  const root = path.resolve(associateFileDir());
  const full = path.resolve(root, key);
  if (!full.startsWith(root + path.sep)) return null;
  try {
    const bytes = await readFile(full);
    const ext = path.extname(key).toLowerCase();
    const contentType =
      ext === ".pdf"
        ? "application/pdf"
        : ext === ".png"
          ? "image/png"
          : ext === ".webp"
            ? "image/webp"
            : "image/jpeg";
    return {
      bytes,
      contentType,
      downloadName: `documento${ext || ".jpg"}`,
    };
  } catch {
    return null;
  }
}
