import { describe, expect, it } from "vitest";
import { PROVINCES, PROVINCE_RADIUS_KM } from "../../src/lib/provinces";
import { ZAMBIA_BBOX, isInsideBbox } from "../../src/lib/geo";

describe("the provinces", () => {
  it("has one for every province of Zambia", () => {
    expect(PROVINCES).toHaveLength(10);
  });

  it("puts every capital inside the country", () => {
    for (const province of PROVINCES) {
      expect(isInsideBbox(province.center, ZAMBIA_BBOX)).toBe(true);
    }
  });

  it("gives every province its own name", () => {
    const ids = PROVINCES.map((province) => province.id);
    expect(new Set(ids).size).toBe(PROVINCES.length);
  });

  it("opens a search wide enough to reach most of a province", () => {
    expect(PROVINCE_RADIUS_KM).toBeGreaterThan(50);
  });
});
