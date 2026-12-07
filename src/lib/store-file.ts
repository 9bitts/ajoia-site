import { mkdir, writeFile } from "fs/promises";
import path from "path";

const allowed = new Set([".pdf", ".epub", ".mp4", ".webm"]);

export function privateStoreDir() {
  return process.env.STORE_PRIVATE_DIR || path.join(process.cwd(), "data", "livraria");
}

export function digitalFileLimit(ext: string) {
  return ext === ".mp4" || ext === ".webm" ? 200 * 1024 * 1024 : 40 * 1024 * 1024;
}

export async function savePrivateStoreFile(file: File) {
  const ext = path.extname(file.name || "").toLowerCase();
  if (!allowed.has(ext)) return { error: "Envie PDF, EPUB, MP4 ou WebM." };
  if (file.size > digitalFileLimit(ext)) {
    return { error: ext === ".pdf" || ext === ".epub" ? "O arquivo digital pode ter até 40 MB." : "O vídeo pode ter até 200 MB." };
  }
  const dir = privateStoreDir();
  await mkdir(dir, { recursive: true });
  const filename = `${Date.now()}-${Math.random().toString(36).slice(2, 8)}${ext}`;
  await writeFile(path.join(dir, filename), Buffer.from(await file.arrayBuffer()));
  return { key: filename };
}
