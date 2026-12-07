import { describe, expect, it } from "vitest";
import { applyPlaceFilters, type NearbyPlace } from "../../src/lib/supabase/places";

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
    const out = applyPlaceFilters([base], { categories: [], priceBands: [], openNow: true, attributes: [] });
    expect(out.length).toBe(0);
  });
});
