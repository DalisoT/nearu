import { createHash, randomBytes, timingSafeEqual } from "node:crypto";

export function generateClaimToken(): string {
  return randomBytes(24).toString("base64url");
}

export function hashClaimToken(token: string): string {
  return createHash("sha256").update(token, "utf8").digest("hex");
}

export function verifyClaimToken(token: string, storedHash: string): boolean {
  if (!storedHash || !/^[0-9a-f]{64}$/i.test(storedHash)) return false;
  const given = Buffer.from(hashClaimToken(token), "hex");
  const stored = Buffer.from(storedHash, "hex");
  if (given.length !== stored.length) return false;
  return timingSafeEqual(given, stored);
}
