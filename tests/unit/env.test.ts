import { describe, expect, it } from "vitest";
import {
  parseDatabaseEnv,
  parseServerEnv,
  readOfflineTilesEnv,
  readSiteEnv,
  readTilesEnv
} from "../../src/lib/env";

const validDatabase = {
  NEXT_PUBLIC_SUPABASE_URL: "https://abcdefgh.supabase.co",
  NEXT_PUBLIC_SUPABASE_ANON_KEY: "anon-key-value-that-is-long-enough"
};

describe("parseDatabaseEnv", () => {
  it("returns the database values when they are there", () => {
    const env = parseDatabaseEnv(validDatabase);
    expect(env.NEXT_PUBLIC_SUPABASE_URL).toBe("https://abcdefgh.supabase.co");
    expect(env.NEXT_PUBLIC_SUPABASE_ANON_KEY).toBe("anon-key-value-that-is-long-enough");
  });

  it("does not ask for the map tiles or the site address", () => {
    // The listings are the product. A missing tiles host must not be able to
    // take the listing pages, the search or the report endpoint down.
    expect(() => parseDatabaseEnv(validDatabase)).not.toThrow();
  });

  it("throws and names the missing key", () => {
    expect(() => parseDatabaseEnv({ NEXT_PUBLIC_SUPABASE_URL: "https://abcdefgh.supabase.co" })).toThrow(
      /NEXT_PUBLIC_SUPABASE_ANON_KEY/
    );
  });

  it("rejects a value that is not a url", () => {
    expect(() =>
      parseDatabaseEnv({ ...validDatabase, NEXT_PUBLIC_SUPABASE_URL: "not-a-url" })
    ).toThrow(/NEXT_PUBLIC_SUPABASE_URL/);
  });
});

describe("readOfflineTilesEnv", () => {
  it("accepts an offline pack host", () => {
    const result = readOfflineTilesEnv({
      NEXT_PUBLIC_OFFLINE_PMTILES_URL: "https://tiles.nearu.app/nearu-lusaka.pmtiles"
    });
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.env.NEXT_PUBLIC_OFFLINE_PMTILES_URL).toBe(
      "https://tiles.nearu.app/nearu-lusaka.pmtiles"
    );
  });

  it("reports a missing offline pack instead of throwing", () => {
    expect(readOfflineTilesEnv({}).ok).toBe(false);
  });
});

describe("readTilesEnv", () => {
  it("accepts a tiles host", () => {
    const result = readTilesEnv({
      NEXT_PUBLIC_PMTILES_URL: "https://tiles.nearu.app/nearu-lusaka.pmtiles"
    });
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.env.NEXT_PUBLIC_PMTILES_URL).toBe("https://tiles.nearu.app/nearu-lusaka.pmtiles");
  });

  it("reports a missing tiles host instead of throwing", () => {
    // The map is allowed to fail on its own. The listings are not.
    const result = readTilesEnv({});
    expect(result.ok).toBe(false);
  });

  it("reports a tiles host that is not a url", () => {
    const result = readTilesEnv({ NEXT_PUBLIC_PMTILES_URL: "tiles.nearu.app" });
    expect(result.ok).toBe(false);
  });
});

describe("readSiteEnv", () => {
  it("accepts a site address", () => {
    const result = readSiteEnv({ NEXT_PUBLIC_SITE_URL: "https://nearu.app" });
    expect(result.ok).toBe(true);
  });

  it("reports a missing site address instead of throwing", () => {
    const result = readSiteEnv({});
    expect(result.ok).toBe(false);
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
