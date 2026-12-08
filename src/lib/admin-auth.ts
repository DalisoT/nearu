import { createHmac, randomBytes, timingSafeEqual } from "node:crypto";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";

export const ADMIN_COOKIE = "nearu_admin";

/** A session lasts a working day. */
export const SESSION_TTL_MS = 12 * 60 * 60 * 1000;

const TOKEN_VERSION = "v1";
const CLOCK_SKEW_MS = 60 * 1000;

function sessionSecret(): string | null {
  const value = process.env.ADMIN_SESSION_SECRET;
  return value && value.length > 0 ? value : null;
}

function sign(payload: string): string {
  const secret = sessionSecret();
  if (!secret) throw new Error("Missing ADMIN_SESSION_SECRET");
  return createHmac("sha256", secret).update(payload).digest("hex");
}

/**
 * The session token for one login.
 *
 * The token carries a random nonce and the moment it was issued, and the
 * whole of it is signed. Two logins never produce the same token, so a
 * session can be replaced simply by signing in again, and the issued at is
 * checked on every request, so a session expires on its own instead of
 * living forever.
 */
export function createSessionToken(now: number = Date.now()): string {
  const issuedAt = Math.floor(now);
  const nonce = randomBytes(16).toString("hex");
  const payload = TOKEN_VERSION + "." + issuedAt + "." + nonce;
  return payload + "." + sign(payload);
}

/**
 * Whether a token is a live admin session.
 *
 * The signature is compared in constant time, and the token must be well
 * formed and in date before it is even signed.
 */
export function isValidSessionToken(token: string | undefined, now: number = Date.now()): boolean {
  if (!token) return false;
  if (!sessionSecret()) return false;
  const parts = token.split(".");
  if (parts.length !== 4) return false;
  const [version, issuedAtRaw, nonce, mac] = parts;
  if (version !== TOKEN_VERSION) return false;
  if (!/^\d{1,13}$/.test(issuedAtRaw)) return false;
  if (!/^[0-9a-f]{32}$/.test(nonce)) return false;
  if (!/^[0-9a-f]{64}$/.test(mac)) return false;
  const issuedAt = Number(issuedAtRaw);
  if (!Number.isFinite(issuedAt)) return false;
  const age = now - issuedAt;
  if (age < -CLOCK_SKEW_MS) return false;
  if (age > SESSION_TTL_MS) return false;
  const expected = Buffer.from(sign(version + "." + issuedAtRaw + "." + nonce), "hex");
  const given = Buffer.from(mac, "hex");
  if (given.length !== expected.length || expected.length === 0) return false;
  return timingSafeEqual(given, expected);
}

export function passwordMatches(candidate: string): boolean {
  const expected = process.env.ADMIN_PASSWORD ?? "";
  if (!expected) return false;
  const a = Buffer.from(candidate, "utf8");
  const b = Buffer.from(expected, "utf8");
  if (a.length !== b.length) return false;
  return timingSafeEqual(a, b);
}

export async function isAdmin(): Promise<boolean> {
  const store = await cookies();
  return isValidSessionToken(store.get(ADMIN_COOKIE)?.value);
}

export async function requireAdmin(): Promise<void> {
  if (!(await isAdmin())) redirect("/admin/login");
}
