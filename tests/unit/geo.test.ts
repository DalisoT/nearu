import { describe, expect, it } from "vitest";
import {
  LUSAKA_BBOX,
  LUSAKA_CENTER,
  MAX_RADIUS_M,
  clampToBbox,
  haversineKm,
  latToTileY,
  lngToTileX,
  tileCountForBbox,
  tileUrlsForBbox
} from "../../src/lib/geo";

describe("haversineKm", () => {
  it("is zero for the same point", () => {
    expect(haversineKm(LUSAKA_CENTER, LUSAKA_CENTER)).toBeCloseTo(0, 6);
  });
  it("measures Lusaka to Kabulonga", () => {
    const kabulonga = { lat: -15.3767, lng: 28.3306 };
    expect(haversineKm(LUSAKA_CENTER, kabulonga)).toBeGreaterThan(0.5);
    expect(haversineKm(LUSAKA_CENTER, kabulonga)).toBeLessThan(2);
  });
  it("measures Lusaka to Livingstone", () => {
    const livingstone = { lat: -17.8522, lng: 25.8552 };
    // Lusaka to Livingstone is ~379.8 km on the mean-radius sphere (~379.1 km on the WGS84 ellipsoid).
    expect(haversineKm(LUSAKA_CENTER, livingstone)).toBeGreaterThan(375);
  });
});

describe("tile maths", () => {
  it("maps longitude into tile space", () => {
    expect(lngToTileX(0, 0)).toBe(0.5);
    expect(lngToTileX(-180, 1)).toBe(0);
    expect(lngToTileX(180, 1)).toBe(2);
  });
  it("maps latitude into tile space with north at zero", () => {
    expect(latToTileY(0, 1)).toBeCloseTo(1, 6);
    expect(latToTileY(85.051129, 1)).toBeCloseTo(0, 4);
  });
  it("counts tiles for a bounding box at a zoom", () => {
    const at12 = tileCountForBbox(LUSAKA_BBOX, 12);
    expect(at12).toBeGreaterThan(0);
    const at14 = tileCountForBbox(LUSAKA_BBOX, 14);
    expect(at14).toBeGreaterThan(at12);
  });
  it("builds a url per tile without duplicates", () => {
    const urls = tileUrlsForBbox(LUSAKA_BBOX, 10, 10, "https://tiles.test/{z}/{x}/{y}.pbf");
    expect(urls.length).toBe(tileCountForBbox(LUSAKA_BBOX, 10));
    expect(new Set(urls).size).toBe(urls.length);
    expect(urls[0]).toContain("/10/");
  });
});

describe("clampToBbox", () => {
  it("pulls a point south-west of the metro into the bounding box", () => {
    expect(clampToBbox({ lat: -16.0, lng: 27.0 }, LUSAKA_BBOX)).toEqual({
      lat: LUSAKA_BBOX.minLat,
      lng: LUSAKA_BBOX.minLng
    });
  });
  it("pulls a point north-east of the metro into the bounding box", () => {
    expect(clampToBbox({ lat: -14.0, lng: 29.5 }, LUSAKA_BBOX)).toEqual({
      lat: LUSAKA_BBOX.maxLat,
      lng: LUSAKA_BBOX.maxLng
    });
  });
  it("leaves a point already inside the bounding box", () => {
    expect(clampToBbox(LUSAKA_CENTER, LUSAKA_BBOX)).toEqual(LUSAKA_CENTER);
  });
});

describe("constants", () => {
  it("keeps the search radius inside Greater Lusaka", () => {
    expect(MAX_RADIUS_M).toBeLessThanOrEqual(300000);
  });
  it("covers the seeded metro area", () => {
    expect(LUSAKA_BBOX.minLat).toBeLessThan(-15.3);
    expect(LUSAKA_BBOX.maxLat).toBeGreaterThan(-15.3);
    expect(LUSAKA_BBOX.minLng).toBeLessThan(28.3);
    expect(LUSAKA_BBOX.maxLng).toBeGreaterThan(28.3);
  });
});
