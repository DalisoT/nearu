import { describe, expect, it } from "vitest";
import { isValidSessionToken, passwordMatches, sessionToken } from "../../src/lib/admin-auth";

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
    const token = sessionToken();
    expect(isValidSessionToken(token)).toBe(true);
    expect(isValidSessionToken("deadbeef")).toBe(false);
    expect(isValidSessionToken(undefined)).toBe(false);
  });
});
