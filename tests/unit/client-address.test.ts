import { describe, expect, it } from "vitest";
import {
  clientAddressKey,
  forwardedClientAddress,
  trustedClientAddress
} from "../../src/lib/client-address";

function headers(values: Record<string, string>) {
  return {
    get(name: string): string | null {
      const key = Object.keys(values).find((candidate) => candidate.toLowerCase() === name.toLowerCase());
      return key ? values[key] : null;
    }
  };
}

describe("trusted client address", () => {
  it("reads the header Cloudflare sets", () => {
    expect(trustedClientAddress(headers({ "cf-connecting-ip": " 102.16.24.5 " }))).toBe("102.16.24.5");
  });

  it("is null when the header is not there", () => {
    expect(trustedClientAddress(headers({}))).toBeNull();
    expect(trustedClientAddress(headers({ "cf-connecting-ip": "  " }))).toBeNull();
  });
});

describe("forwarded client address", () => {
  it("reads the rightmost hop, which is the one the proxy added", () => {
    expect(forwardedClientAddress(headers({ "x-forwarded-for": "203.0.113.9, 198.51.100.7" }))).toBe(
      "198.51.100.7"
    );
  });

  it("never reads the leftmost value, which the caller wrote", () => {
    expect(forwardedClientAddress(headers({ "x-forwarded-for": "203.0.113.9, 198.51.100.7" }))).not.toBe(
      "203.0.113.9"
    );
  });

  it("is null when the header is not there", () => {
    expect(forwardedClientAddress(headers({}))).toBeNull();
    expect(forwardedClientAddress(headers({ "x-forwarded-for": " , " }))).toBeNull();
  });
});

describe("the rate limit key", () => {
  it("uses the trusted address when Cloudflare set one", () => {
    const key = clientAddressKey(headers({ "cf-connecting-ip": "102.16.24.5" }));
    expect(key).toContain("102.16.24.5");
  });

  it("keeps a forged forwarded header out of the trusted bucket", () => {
    // The attacker aims the forwarded header at the operator's address.
    const forged = clientAddressKey(headers({ "x-forwarded-for": "102.16.24.5" }));
    const real = clientAddressKey(headers({ "cf-connecting-ip": "102.16.24.5" }));
    expect(forged).not.toBe(real);
  });

  it("gives every caller with no headers at all the same bucket", () => {
    const first = clientAddressKey(headers({}));
    const second = clientAddressKey(headers({}));
    expect(first).toBe(second);
  });
});
