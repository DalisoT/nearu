import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { applyPlaceFilters, type NearbyPlace } from "../../src/lib/supabase/places";
import { PLACE_COLUMNS } from "../../src/lib/supabase/places";
import { MEDIA_COLUMNS } from "../../src/lib/supabase/media";
import { EVENT_COLUMNS } from "../../src/lib/supabase/events";

const base: NearbyPlace = {
  id: "1",
  slug: "manda-hills-lodge-1a2b3c",
  name: "Manda Hills Lodge",
  tagline: null,
  category: "lodge",
  lat: -15.4172,
  lng: 28.3745,
  price_band: "k51_150",
  price_min: 350,
  price_max: 600,
  price_unit: "per_night",
  price_note: null,
  area: "Kabulonga",
  landmark: "after the Manda Road turnoff",
  owner_claimed: true,
  hours: { thu: { open: "18:00", close: "03:00" } },
  attributes: { parking: true },
  distance_m: 3200
};

describe("applyPlaceFilters", () => {
  it("returns everything when no filters are set", () => {
    expect(applyPlaceFilters([base], { categories: [], priceBands: [], openNow: false, attributes: [] })).toHaveLength(1);
  });

  it("filters by category", () => {
    const out = applyPlaceFilters([base], { categories: ["bar"], priceBands: [], openNow: false, attributes: [] });
    expect(out).toHaveLength(0);
  });

  it("filters by price band using the range", () => {
    const out = applyPlaceFilters([base], { categories: [], priceBands: ["k1_50"], openNow: false, attributes: [] });
    expect(out).toHaveLength(0);
  });

  it("filters by attribute", () => {
    const out = applyPlaceFilters([base], { categories: [], priceBands: [], openNow: false, attributes: ["pool"] });
    expect(out).toHaveLength(0);
  });

  it("keeps places with unknown hours when open now is on", () => {
    const out = applyPlaceFilters(
      [{ ...base, hours: {} }],
      { categories: [], priceBands: [], openNow: true, attributes: [] }
    );
    expect(out).toHaveLength(1);
  });

  it("drops places that are closed when open now is on", () => {
    // A Wednesday afternoon, because the listing above only opens on a
    // Thursday evening. Without a fixed moment this test passes or fails
    // depending on the hour the suite is run at.
    const out = applyPlaceFilters(
      [base],
      { categories: [], priceBands: [], openNow: true, attributes: [] },
      new Date("2026-12-09T14:00:00.000Z")
    );
    expect(out.length).toBe(0);
  });

  it("does not throw when a listing carries hours nobody can read", () => {
    const poisoned = { ...base, hours: { thu: { open: null, close: null } } } as unknown as NearbyPlace;
    expect(() =>
      applyPlaceFilters([poisoned], { categories: [], priceBands: [], openNow: true, attributes: [] })
    ).not.toThrow();
  });
});

describe("public column lists", () => {
  it("never exposes the claim token hash", () => {
    expect(PLACE_COLUMNS).not.toContain("claim_token_hash");
  });

  it("names the columns it does expose", () => {
    const columns = PLACE_COLUMNS.split(", ");
    expect(columns).toContain("id");
    expect(columns).toContain("slug");
    expect(columns).toContain("hours");
    expect(columns).toContain("attributes");
    expect(columns).toContain("status");
  });

  it("never selects every column in the repositories", () => {
    for (const file of [
      "src/lib/supabase/places.ts",
      "src/lib/supabase/media.ts",
      "src/lib/supabase/events.ts"
    ]) {
      const source = readFileSync(file, "utf8");
      expect(source).not.toContain('.select("*")');
      expect(source).not.toContain(".select('*')");
    }
  });

  it("keeps the media and event column lists explicit", () => {
    expect(MEDIA_COLUMNS.split(", ")).toContain("poster_path");
    expect(EVENT_COLUMNS.split(", ")).toContain("starts_at");
  });
});
