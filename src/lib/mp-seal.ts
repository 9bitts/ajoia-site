import { createCipheriv, createDecipheriv, createHash, randomBytes } from "crypto";

function key() {
  const secret = process.env.MERCADO_PAGO_CLIENT_SECRET?.trim() || "";
  if (secret.length < 8) return null;
  return createHash("sha256").update(`ajoia-mp:${secret}`).digest();
}

export function sealSecret(plain: string) {
  const secretKey = key();
  if (!secretKey || !plain) return "";
  const iv = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", secretKey, iv);
  const encrypted = Buffer.concat([cipher.update(plain, "utf8"), cipher.final()]);
  return Buffer.concat([iv, cipher.getAuthTag(), encrypted]).toString("base64url");
}

export function openSecret(sealed: string) {
  const secretKey = key();
  if (!secretKey || !sealed) return "";
  try {
    const buf = Buffer.from(sealed, "base64url");
    if (buf.length < 29) return "";
    const decipher = createDecipheriv("aes-256-gcm", secretKey, buf.subarray(0, 12));
    decipher.setAuthTag(buf.subarray(12, 28));
    return Buffer.concat([decipher.update(buf.subarray(28)), decipher.final()]).toString("utf8");
  } catch {
    return "";
  }
}
