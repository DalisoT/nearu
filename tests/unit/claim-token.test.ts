import { describe, expect, it } from "vitest";
import {
  generateClaimToken,
  hashClaimToken,
  verifyClaimToken
} from "../../src/lib/claim-token";

describe("claim tokens", () => {
  it("generates a url safe token", () => {
    const token = generateClaimToken();
    expect(token).toMatch(/^[A-Za-z0-9_-]+$/);
    expect(token.length).toBeGreaterThanOrEqual(32);
  });

  it("generates a different token every time", () => {
    expect(generateClaimToken()).not.toBe(generateClaimToken());
  });

  it("hashes deterministically", () => {
    expect(hashClaimToken("abc")).toBe(hashClaimToken("abc"));
    expect(hashClaimToken("abc")).not.toBe(hashClaimToken("abd"));
  });

  it("does not leak the raw token in the hash", () => {
    const token = generateClaimToken();
    expect(hashClaimToken(token)).not.toContain(token);
  });

  it("verifies the right token and rejects the wrong one", () => {
    const token = generateClaimToken();
    const hash = hashClaimToken(token);
    expect(verifyClaimToken(token, hash)).toBe(true);
    expect(verifyClaimToken("wrong-token", hash)).toBe(false);
  });

  it("rejects a malformed stored hash instead of throwing", () => {
    expect(verifyClaimToken("abc", "not-a-hash")).toBe(false);
  });
});
