import { createHash, createHmac, timingSafeEqual } from "crypto";
import { readFile } from "fs/promises";
import path from "path";
import bcrypt from "bcryptjs";
import { cookies } from "next/headers";

/** Conta compartilhada da apresentação comercial. */
export const MEDIAKIT_EMAIL = "midiakit@ajoiabrasil.com.br";

const PASSWORD_HASH =
  "$2b$12$nfxBg9XuW/7u3JeDYjHX6uOCVtZfveLmwMcdAU.UBpxvhrxaQ5jyy";

export const MEDIAKIT_PAGE_COUNT = 8;
const COOKIE = "ajoia_midiakit";
const MAX_AGE_SEC = 60 * 60 * 12;

const attempts = new Map<string, { count: number; resetAt: number }>();

function sameText(a: string, b: string) {
  const left = createHash("sha256").update(a).digest();
  const right = createHash("sha256").update(b).digest();
  return timingSafeEqual(left, right);
}

function signingKey() {
  const secret = process.env.AUTH_SECRET?.trim();
  return secret || null;
}

export function midiakitLimited(ip: string) {
  const now = Date.now();
  const windowMs = 15 * 60 * 1000;
  const row = attempts.get(ip);
  if (!row || row.resetAt <= now) {
    attempts.set(ip, { count: 1, resetAt: now + windowMs });
    return false;
  }
  row.count += 1;
  return row.count > 8;
}

export async function midiakitCredentialsOk(email: string, password: string) {
  if (!email || !password || password.length > 200) return false;
  const normalized = email.trim().toLowerCase();
  const emailOk = sameText(normalized, MEDIAKIT_EMAIL);
  const override = process.env.MEDIAKIT_PASSWORD?.trim();
  const passwordOk = override
    ? sameText(password, override)
    : await bcrypt.compare(password, PASSWORD_HASH);
  if (override) await bcrypt.compare(password, PASSWORD_HASH);
  return emailOk && passwordOk;
}

function seal(now = Date.now()) {
  const key = signingKey();
  if (!key) return null;
  const payload = Buffer.from(JSON.stringify({ exp: now + MAX_AGE_SEC * 1000 })).toString(
    "base64url"
  );
  const sig = createHmac("sha256", key).update(payload).digest("base64url");
  return `${payload}.${sig}`;
}

export function midiakitTokenValid(token: string | undefined) {
  const key = signingKey();
  if (!key || !token) return false;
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
      exp?: unknown;
    };
    return typeof data.exp === "number" && data.exp > Date.now();
  } catch {
    return false;
  }
}

export async function midiakitOpen() {
  const jar = await cookies();
  return midiakitTokenValid(jar.get(COOKIE)?.value);
}

export async function setMidiakitCookie() {
  const value = seal();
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

export async function clearMidiakitCookie() {
  const jar = await cookies();
  jar.set(COOKIE, "", {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
    maxAge: 0,
  });
}

export function midiakitPageFile(page: number) {
  if (!Number.isInteger(page) || page < 1 || page > MEDIAKIT_PAGE_COUNT) return null;
  const name = `page-${String(page).padStart(2, "0")}.jpg`;
  return path.join(process.cwd(), "private", "midiakit", name);
}

export async function readMidiakitPage(page: number) {
  const file = midiakitPageFile(page);
  if (!file) return null;
  try {
    return await readFile(file);
  } catch {
    return null;
  }
}
