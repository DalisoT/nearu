import { describe, expect, it } from "vitest";
import {
  bandForRange,
  formatPrice,
  normaliseRange,
  priceMatchesSelection
} from "../../src/lib/price";

describe("normaliseRange", () => {
  it("returns null when there is no price at all", () => {
    expect(normaliseRange(null, null)).toBeNull();
  });
  it("treats a missing max as open ended", () => {
    expect(normaliseRange(150, null)).toEqual({ lo: 150, hi: Infinity });
  });
  it("treats a missing min as starting at zero", () => {
    expect(normaliseRange(null, 500)).toEqual({ lo: 0, hi: 500 });
  });
  it("orders the ends", () => {
    expect(normaliseRange(400, 150)).toEqual({ lo: 150, hi: 400 });
  });
});

describe("bandForRange", () => {
  it("is unknown without a price", () => {
    expect(bandForRange(null, null)).toBe("unknown");
  });
  it("is free at zero", () => {
    expect(bandForRange(0, 0)).toBe("free");
  });
  it("uses the entry price band", () => {
    expect(bandForRange(150, 400)).toBe("k51_150");
    expect(bandForRange(30, null)).toBe("k1_50");
    expect(bandForRange(1200, null)).toBe("k500_plus");
  });
});

describe("priceMatchesSelection", () => {
  it("matches everything when nothing is selected", () => {
    expect(priceMatchesSelection(150, 400, [])).toBe(true);
  });
  it("matches on range overlap so a wide lodge is not lost", () => {
    expect(priceMatchesSelection(150, 400, ["k301_500"])).toBe(true);
    expect(priceMatchesSelection(150, 400, ["k51_150"])).toBe(true);
    expect(priceMatchesSelection(150, 400, ["k1_50"])).toBe(false);
  });
  it("does not match unknown price places unless unknown is selected", () => {
    expect(priceMatchesSelection(null, null, ["k1_50"])).toBe(false);
    expect(priceMatchesSelection(null, null, ["unknown"])).toBe(true);
  });
  it("matches free places against the free band only", () => {
    expect(priceMatchesSelection(0, 0, ["free"])).toBe(true);
    expect(priceMatchesSelection(0, 0, ["k1_50"])).toBe(false);
  });
});

describe("formatPrice", () => {
  it("asks when there is no price", () => {
    expect(formatPrice(null, null, null)).toBe("Ask");
  });
  it("formats a single price", () => {
    expect(formatPrice(50, 50, null)).toBe("K50");
  });
  it("formats a range", () => {
    expect(formatPrice(150, 400, "per_night")).toBe("K150 – K400 per night");
  });
  it("formats an open ended price", () => {
    expect(formatPrice(500, null, null)).toBe("K500+");
  });
});