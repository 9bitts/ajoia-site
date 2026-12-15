import { createHash, createHmac, timingSafeEqual } from "crypto";
import bcrypt from "bcryptjs";
import { cookies } from "next/headers";

const PASSWORD_HASH =
  "$2b$12$qIzllC8ezWvzdqEyibwXQOmxglRAad8ge8Ay8q9BevfkXud.Cr4Bu";

const COOKIE = "ajoia_associados";
const MAX_AGE_SEC = 8 * 60 * 60;

function sameText(left: string, right: string) {
  const a = createHash("sha256").update(left).digest();
  const b = createHash("sha256").update(right).digest();
  return timingSafeEqual(a, b);
}

function signingKey() {
  return process.env.AUTH_SECRET?.trim() || null;
}

export async function associateDeskPasswordOk(password: string) {
  if (!password || password.length > 200) return false;
  const override = process.env.ASSOCIATE_DESK_PASSWORD?.trim();
  const passwordOk = override
    ? sameText(password, override)
    : await bcrypt.compare(password, PASSWORD_HASH);
  if (override) await bcrypt.compare(password, PASSWORD_HASH);
  return passwordOk;
}

function seal(userId: string) {
  const key = signingKey();
  if (!key) return null;
  const payload = Buffer.from(
    JSON.stringify({ uid: userId, exp: Date.now() + MAX_AGE_SEC * 1000 }),
  ).toString("base64url");
  const sig = createHmac("sha256", key).update(payload).digest("base64url");
  return `${payload}.${sig}`;
}

export function associateDeskTokenValid(token: string | undefined, userId: string) {
  const key = signingKey();
  if (!key || !token || !userId) return false;
  const dot = token.indexOf(".");
  if (dot <= 0) return false;
  const payload = token.slice(0, dot);
  const sig = token.slice(dot + 1);
  const expected = createHmac("sha256", key).update(payload).digest("base64url");
  const given = Buffer.from(sig);
  const wanted = Buffer.from(expected);
  if (given.length !== wanted.length || !timingSafeEqual(given, wanted)) return false;
  try {
    const data = JSON.parse(Buffer.from(payload, "base64url").toString("utf8")) as {
      uid?: unknown;
      exp?: unknown;
    };
    return data.uid === userId && typeof data.exp === "number" && data.exp > Date.now();
  } catch {
    return false;
  }
}

export async function associateDeskOpen(userId: string) {
  const jar = await cookies();
  return associateDeskTokenValid(jar.get(COOKIE)?.value, userId);
}

export async function setAssociateDeskCookie(userId: string) {
  const value = seal(userId);
  if (!value) return false;
  const jar = await cookies();
  jar.set(COOKIE, value, {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
    maxAge: MAX_AGE_SEC,
  });
  return true;
}

export async function clearAssociateDeskCookie() {
  const jar = await cookies();
  jar.set(COOKIE, "", {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
    maxAge: 0,
  });
}
