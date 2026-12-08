import { describe, expect, it } from "vitest";
import { parsePublicEnv, parseServerEnv } from "../../src/lib/env";

const validPublic = {
  NEXT_PUBLIC_SUPABASE_URL: "https://abcdefgh.supabase.co",
  NEXT_PUBLIC_SUPABASE_ANON_KEY: "anon-key-value-that-is-long-enough",
  NEXT_PUBLIC_PMTILES_URL: "https://tiles.nearu.app/nearu-lusaka.pmtiles",
  NEXT_PUBLIC_SITE_URL: "https://nearu.app"
};

describe("parsePublicEnv", () => {
  it("returns parsed values when every key is present", () => {
    const env = parsePublicEnv(validPublic);
    expect(env.NEXT_PUBLIC_SUPABASE_URL).toBe("https://abcdefgh.supabase.co");
    expect(env.NEXT_PUBLIC_SITE_URL).toBe("https://nearu.app");
  });

  it("throws and names the missing key", () => {
    const broken = { ...validPublic } as Record<string, string | undefined>;
    delete broken.NEXT_PUBLIC_PMTILES_URL;
    expect(() => parsePublicEnv(broken)).toThrow(/NEXT_PUBLIC_PMTILES_URL/);
  });

  it("rejects a value that is not a url", () => {
    const broken = { ...validPublic, NEXT_PUBLIC_SITE_URL: "not-a-url" };
    expect(() => parsePublicEnv(broken)).toThrow(/NEXT_PUBLIC_SITE_URL/);
  });
});

describe("parseServerEnv", () => {
  it("requires the service role key", () => {
    expect(() => parseServerEnv({})).toThrow(/SUPABASE_SERVICE_ROLE_KEY/);
  });

  it("requires the database url", () => {
    expect(() => parseServerEnv({ SUPABASE_SERVICE_ROLE_KEY: "service-role-key-long-enough-value" })).toThrow(
      /NEXT_PUBLIC_SUPABASE_URL/
    );
  });

  it("accepts the full server set", () => {
    const env = parseServerEnv({
      NEXT_PUBLIC_SUPABASE_URL: "https://abcdefgh.supabase.co",
      SUPABASE_SERVICE_ROLE_KEY: "service-role-key-long-enough-value"
    });
    expect(env.SUPABASE_SERVICE_ROLE_KEY).toBe("service-role-key-long-enough-value");
  });
});
