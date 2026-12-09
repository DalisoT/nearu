import { describe, expect, it } from "vitest";
import { parsePlaceParams } from "../../src/lib/place-params";

describe("parsePlaceParams", () => {
  it("falls back to Lusaka centre when coordinates are missing", () => {
    const params = parsePlaceParams(new URLSearchParams(""));
    expect(params.lat).toBeCloseTo(-15.3875, 4);
    expect(params.lng).toBeCloseTo(28.3228, 4);
  });

  it("reads coordinates, radius and filters", () => {
    const query = new URLSearchParams("lat=-15.4&lng=28.3&radius=3000&categories=bar,restaurant&price=k1_50&openNow=true&q=lodge");
    const params = parsePlaceParams(query);
    expect(params.lat).toBeCloseTo(-15.4, 4);
    expect(params.radiusM).toBe(3000);
    expect(params.categories).toEqual(["bar", "restaurant"]);
    expect(params.priceBands).toEqual(["k1_50"]);
    expect(params.openNow).toBe(true);
    expect(params.query).toBe("lodge");
  });

  it("clamps the radius and rejects nonsense coordinates", () => {
    const params = parsePlaceParams(new URLSearchParams("lat=999&lng=999&radius=999999"));
    expect(params.radiusM).toBeLessThanOrEqual(300000);
    expect(params.lat).toBeCloseTo(-15.3875, 4);
  });

  it("accepts a coordinate anywhere in Zambia", () => {
    // Livingstone. The country is the area the map covers, so a coordinate
    // outside Lusaka is not a mistake.
    const params = parsePlaceParams(new URLSearchParams("lat=-17.8412&lng=25.8558"));
    expect(params.lat).toBeCloseTo(-17.8412, 4);
    expect(params.lng).toBeCloseTo(25.8558, 4);
  });

  it("ignores unknown categories and price bands", () => {
    const params = parsePlaceParams(new URLSearchParams("categories=bar,spaceship&price=k1_50,free_money"));
    expect(params.categories).toEqual(["bar"]);
    expect(params.priceBands).toEqual(["k1_50"]);
  });
});
