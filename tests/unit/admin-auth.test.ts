import { describe, expect, it } from "vitest";
import { createSessionToken, isValidSessionToken, passwordMatches, SESSION_TTL_MS } from "../../src/lib/admin-auth";

const NOW = 1800000000000;

describe("admin auth", () => {
  it("accepts the correct password", () => {
    process.env.ADMIN_PASSWORD = "correct-horse";
    expect(passwordMatches("correct-horse")).toBe(true);
    expect(passwordMatches("wrong")).toBe(false);
  });

  it("rejects everything when no password is configured", () => {
    delete process.env.ADMIN_PASSWORD;
    expect(passwordMatches("anything")).toBe(false);
  });

  it("validates its own session token", () => {
    process.env.ADMIN_SESSION_SECRET = "a-secret-value";
    const token = createSessionToken();
    expect(isValidSessionToken(token)).toBe(true);
    expect(isValidSessionToken("deadbeef")).toBe(false);
    expect(isValidSessionToken(undefined)).toBe(false);
  });

  it("gives every login a different token", () => {
    process.env.ADMIN_SESSION_SECRET = "a-secret-value";
    expect(createSessionToken(NOW)).not.toBe(createSessionToken(NOW));
  });

  it("expires a token that is older than the session", () => {
    process.env.ADMIN_SESSION_SECRET = "a-secret-value";
    const token = createSessionToken(NOW);
    expect(isValidSessionToken(token, NOW)).toBe(true);
    expect(isValidSessionToken(token, NOW + SESSION_TTL_MS)).toBe(true);
    expect(isValidSessionToken(token, NOW + SESSION_TTL_MS + 1000)).toBe(false);
  });

  it("rejects a token whose signature was changed", () => {
    process.env.ADMIN_SESSION_SECRET = "a-secret-value";
    const token = createSessionToken(NOW);
    const parts = token.split(".");
    const tampered = parts.slice(0, 3).join(".") + "." + "0".repeat(64);
    expect(isValidSessionToken(tampered, NOW)).toBe(false);
  });

  it("rejects a token that claims to be from the future", () => {
    process.env.ADMIN_SESSION_SECRET = "a-secret-value";
    const token = createSessionToken(NOW + 10 * 60 * 1000);
    expect(isValidSessionToken(token, NOW)).toBe(false);
  });

  it("rejects a token signed with another secret", () => {
    process.env.ADMIN_SESSION_SECRET = "a-secret-value";
    const token = createSessionToken(NOW);
    process.env.ADMIN_SESSION_SECRET = "another-secret-value";
    expect(isValidSessionToken(token, NOW)).toBe(false);
  });

  it("rejects a token with no signature at all", () => {
    process.env.ADMIN_SESSION_SECRET = "a-secret-value";
    expect(isValidSessionToken("v1.1800000000000.abcdef", NOW)).toBe(false);
    expect(isValidSessionToken("rubbish", NOW)).toBe(false);
  });
});
