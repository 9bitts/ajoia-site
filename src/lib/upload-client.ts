import type { ImageFacts } from "@/lib/image-facts";
import { BODY_TOO_LARGE, fileTooLargeMessage } from "@/lib/upload-limits";

export type UploadedMedia = ImageFacts & { url: string };

export async function uploadMedia(file: File): Promise<UploadedMedia> {
  const tooLarge = fileTooLargeMessage(file);
  if (tooLarge) throw new Error(tooLarge);

  const data = new FormData();
  data.append("file", file);
  const res = await fetch("/api/upload", { method: "POST", body: data });
  let json: Partial<UploadedMedia> & { error?: string } = {};
  try {
    json = await res.json();
  } catch {
    throw new Error(BODY_TOO_LARGE);
  }
  if (!res.ok || !json.url) throw new Error(json.error || BODY_TOO_LARGE);
  return {
    url: String(json.url),
    width: Number(json.width) || 0,
    height: Number(json.height) || 0,
    bytes: Number(json.bytes) || 0,
    caption: String(json.caption || ""),
    credit: String(json.credit || ""),
  };
}
