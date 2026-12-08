import { describe, expect, it } from "vitest";
import {
  clearFailures,
  failureCount,
  isLockedOut,
  lockoutRemainingMs,
  MAX_FAILED_ATTEMPTS,
  recordFailure
} from "../../src/lib/admin-rate-limit";

const NOW = 1800000000000;

describe("admin login rate limit", () => {
  it("counts the wrong tries", () => {
    const key = "login:1.1.1.1";
    recordFailure(key, NOW);
    recordFailure(key, NOW);
    expect(failureCount(key)).toBe(2);
    clearFailures(key);
  });

  it("locks an address out after too many wrong tries", () => {
    const key = "login:2.2.2.2";
    for (let i = 0; i < MAX_FAILED_ATTEMPTS; i++) recordFailure(key, NOW);
    expect(isLockedOut(key, NOW)).toBe(true);
    expect(lockoutRemainingMs(key, NOW)).toBeGreaterThan(0);
    clearFailures(key);
  });

  it("lets the lockout expire", () => {
    const key = "login:3.3.3.3";
    for (let i = 0; i < MAX_FAILED_ATTEMPTS; i++) recordFailure(key, NOW);
    expect(isLockedOut(key, NOW)).toBe(true);
    expect(isLockedOut(key, NOW + 15 * 60 * 1000 + 1)).toBe(false);
    clearFailures(key);
  });

  it("clears the counter when the passphrase is right", () => {
    const key = "login:4.4.4.4";
    recordFailure(key, NOW);
    recordFailure(key, NOW);
    expect(failureCount(key)).toBe(2);
    clearFailures(key);
    expect(failureCount(key)).toBe(0);
    expect(isLockedOut(key, NOW)).toBe(false);
  });

  it("counts each address on its own", () => {
    const first = "login:5.5.5.5";
    const second = "login:6.6.6.6";
    for (let i = 0; i < MAX_FAILED_ATTEMPTS; i++) recordFailure(first, NOW);
    expect(isLockedOut(first, NOW)).toBe(true);
    expect(isLockedOut(second, NOW)).toBe(false);
    clearFailures(first);
  });
});
