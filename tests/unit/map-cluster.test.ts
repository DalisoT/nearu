import { describe, expect, it } from "vitest";
import {
  CLUSTER_BASE_RADIUS,
  clusterRadius,
  placesCollection
} from "../../src/lib/map/places-collection";
import {
  CLUSTER_COUNT_LAYER_ID,
  CLUSTER_LAYER_ID,
  CLUSTER_MAX_ZOOM,
  CLUSTER_RADIUS,
  DOT_LAYER_ID,
  SOURCE_ID,
  clusterLayers
} from "../../src/lib/map/layers";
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

describe("clusterLayers", () => {
  it("draws a bubble, a number on it and the single pins", () => {
    const layers = clusterLayers();
    expect(layers.map((layer) => layer.id)).toEqual([
      CLUSTER_LAYER_ID,
      CLUSTER_COUNT_LAYER_ID,
      DOT_LAYER_ID
    ]);
  });

  it("draws the bubbles and the numbers over the clustered places", () => {
    const layers = clusterLayers();
    expect(layers[0].filter).toEqual(["has", "point_count"]);
    expect(layers[1].filter).toEqual(["has", "point_count"]);
  });

  it("draws the single pins over the places that are not in a bubble", () => {
    expect(clusterLayers()[2].filter).toEqual(["!", ["has", "point_count"]]);
  });

  it("keeps the id the dot layer already had", () => {
    expect(DOT_LAYER_ID).toBe("place-dots");
    expect(SOURCE_ID).toBe("places");
  });

  it("writes the number in the font the style already has", () => {
    const count = clusterLayers()[1];
    expect(count.layout?.["text-font"]).toEqual(["Noto Sans Regular"]);
    expect(count.layout?.["text-field"]).toEqual(["get", "point_count_abbreviated"]);
  });

  it("groups places that are near each other, and stops at the zoom where they are shown one by one", () => {
    expect(CLUSTER_RADIUS).toBeGreaterThan(0);
    expect(CLUSTER_MAX_ZOOM).toBeGreaterThan(9);
  });
});
