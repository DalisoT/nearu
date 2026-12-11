import { describe, expect, it } from "vitest";
import {
  CLUSTER_BASE_RADIUS,
  clusterRadius,
  placesCollection
} from "../../src/lib/map/places-collection";
import type { NearbyPlace } from "../../src/lib/supabase/places";

const lodge: NearbyPlace = {
  id: "38d706bf-da45-41ad-9a7d-e5edbf4cc827",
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

describe("placesCollection", () => {
  it("puts every place on the map as a point", () => {
    const collection = placesCollection([lodge]);
    expect(collection.type).toBe("FeatureCollection");
    expect(collection.features).toHaveLength(1);
    expect(collection.features[0].geometry.coordinates).toEqual([28.3745, -15.4172]);
  });

  it("carries the id and the category on every pin", () => {
    const collection = placesCollection([lodge]);
    expect(collection.features[0].properties).toEqual({
      id: lodge.id,
      category: "lodge",
      label: "Lodge"
    });
  });

  it("copes with nothing to show", () => {
    expect(placesCollection([]).features).toHaveLength(0);
  });
});

describe("clusterRadius", () => {
  it("grows with the number of places in the bubble", () => {
    expect(clusterRadius(1)).toBeLessThan(clusterRadius(20));
    expect(clusterRadius(20)).toBeLessThan(clusterRadius(80));
    expect(clusterRadius(80)).toBeLessThan(clusterRadius(300));
  });

  it("stops growing, so a big bubble does not cover the screen", () => {
    expect(clusterRadius(300)).toBe(clusterRadius(3000));
  });

  it("grows exactly where the table says it does", () => {
    expect(clusterRadius(9)).toBe(CLUSTER_BASE_RADIUS);
    expect(clusterRadius(10)).toBe(22);
    expect(clusterRadius(49)).toBe(22);
    expect(clusterRadius(50)).toBe(28);
    expect(clusterRadius(199)).toBe(28);
    expect(clusterRadius(200)).toBe(34);
  });
});
