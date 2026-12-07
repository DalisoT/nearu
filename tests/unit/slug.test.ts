import { describe, expect, it } from "vitest";
import { buildSlug, slugify } from "../../src/lib/slug";

describe("slugify", () => {
  it("lowercases and hyphenates", () => {
    expect(slugify("Manda Hills Lodge")).toBe("manda-hills-lodge");
  });
  it("strips punctuation and accents", () => {
    expect(slugify("Cafe Jove - Lusaka")).toBe("cafe-jove-lusaka");
  });
  it("never returns an empty string", () => {
    expect(slugify("!!!")).toBe("place");
  });
});

describe("buildSlug", () => {
  it("appends a short unique suffix", () => {
    const slug = buildSlug("Manda Hills Lodge", "1a2b3c4d-5e6f-7a8b-9c0d-1e2f3a4b5c6d");
    expect(slug).toBe("manda-hills-lodge-1a2b3c");
  });
  it("is stable for the same name and id", () => {
    const a = buildSlug("Kabulonga Grill", "abcdef01-2345-6789-abcd-ef0123456789");
    const b = buildSlug("Kabulonga Grill", "abcdef01-2345-6789-abcd-ef0123456789");
    expect(a).toBe(b);
  });
});
