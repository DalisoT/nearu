/**
 * A failed attempt counter for the admin login.
 *
 * The admin area is the only write path to the whole database and it is
 * reachable from anywhere, so the passphrase must not be guessable without a
 * limit. This is a single operator tool, so a plain in memory counter is
 * enough: after five wrong tries the address is locked out for a quarter of
 * an hour. A correct passphrase clears the counter.
 *
 * The counter lives in the memory of the running instance. On a busy edge
 * network an attempt can land on another instance, so this slows a guess
 * down without pretending to stop it. That is the right size of answer for
 * one operator.
 */

export const MAX_FAILED_ATTEMPTS = 5;
export const LOCKOUT_MS = 15 * 60 * 1000;

interface Attempt {
  failures: number;
  lockedUntil: number;
  lastSeen: number;
}

const attempts = new Map<string, Attempt>();

export function failureCount(key: string): number {
  return attempts.get(key)?.failures ?? 0;
}

export function isLockedOut(key: string, now: number = Date.now()): boolean {
  const attempt = attempts.get(key);
  if (!attempt) return false;
  return attempt.lockedUntil > now;
}

export function lockoutRemainingMs(key: string, now: number = Date.now()): number {
  const attempt = attempts.get(key);
  if (!attempt) return 0;
  return Math.max(0, attempt.lockedUntil - now);
}

export function recordFailure(key: string, now: number = Date.now()): void {
  const attempt = attempts.get(key) ?? { failures: 0, lockedUntil: 0, lastSeen: now };
  attempt.failures += 1;
  attempt.lastSeen = now;
  if (attempt.failures >= MAX_FAILED_ATTEMPTS) {
    attempt.lockedUntil = now + LOCKOUT_MS;
    attempt.failures = 0;
  }
  attempts.set(key, attempt);
  prune(now);
}

export function clearFailures(key: string): void {
  attempts.delete(key);
}

/** Forget the counters that have been quiet for longer than a lockout. */
function prune(now: number): void {
  for (const [key, attempt] of attempts) {
    if (attempt.lockedUntil <= now && now - attempt.lastSeen > LOCKOUT_MS) {
      attempts.delete(key);
    }
  }
}
