import { describe, expect, it } from "vitest";
import {
  ATTRIBUTES,
  CATEGORIES,
  PRICE_BANDS,
  categoryById,
  categoryLabel,
  priceBandLabel
} from "../../src/lib/catalog";

describe("catalog", () => {
  it("exposes exactly the ten v1 categories plus other", () => {
    const ids = CATEGORIES.map((c) => c.id);
    expect(ids).toEqual([
      "lodge", "hotel", "guest_house", "motel", "locale",
      "restaurant", "bar", "night_club", "play_park", "event", "other"
    ]);
  });

  it("gives every category a distinct colour", () => {
    const colours = new Set(CATEGORIES.map((c) => c.color));
    expect(colours.size).toBe(CATEGORIES.length);
  });

  it("looks up a category and falls back to other", () => {
    expect(categoryById("restaurant").label).toBe("Restaurant");
    expect(categoryById("not_a_category" as never).id).toBe("other");
    expect(categoryLabel("night_club")).toBe("Night club");
  });

  it("labels price bands in kwacha", () => {
    expect(priceBandLabel("k1_50")).toBe("K1 – K50");
    expect(priceBandLabel("k500_plus")).toBe("K500+");
    expect(priceBandLabel("unknown")).toBe("Ask");
  });

  it("keeps price bands in ascending order with unknown first", () => {
    expect(PRICE_BANDS.map((b) => b.id)).toEqual([
      "unknown", "free", "k1_50", "k51_150", "k151_300", "k301_500", "k500_plus"
    ]);
  });

  it("exposes the filter attributes", () => {
    const ids = ATTRIBUTES.map((a) => a.id);
    expect(ids).toContain("parking");
    expect(ids).toContain("family_friendly");
    expect(ids).toContain("mobile_money");
    expect(ids.length).toBeGreaterThanOrEqual(8);
  });
});
