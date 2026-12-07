import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

const style = JSON.parse(readFileSync("public/styles/nearu.json", "utf8"));
const known = JSON.parse(readFileSync("scripts/pmtiles-layers.json", "utf8")) as string[];

// The R2 public host is not known yet, so the style ships with a placeholder
// that Task 12 replaces at runtime from NEXT_PUBLIC_PMTILES_URL.
const PMTILES_PLACEHOLDER = "pmtiles://nearu.invalid/nearu-lusaka.pmtiles";
const GLYPHS_URL = "https://tiles.nearu.app/fonts/{fontstack}/{range}.pbf";

describe("map style", () => {
  it("is a valid version 8 style", () => {
    expect(style.version).toBe(8);
    expect(Array.isArray(style.layers)).toBe(true);
  });

  it("has exactly one pmtiles source", () => {
    const sources = Object.values(style.sources) as { type: string; url: string }[];
    expect(sources.length).toBe(1);
    expect(sources[0].type).toBe("pmtiles");
    expect(sources[0].url.startsWith("pmtiles://")).toBe(true);
  });

  it("points at the placeholder host until R2 is live", () => {
    const sources = Object.values(style.sources) as { url: string }[];
    expect(sources[0].url).toBe(PMTILES_PLACEHOLDER);
  });

  it("only references source layers that exist in the extract", () => {
    const used = style.layers
      .map((layer: { "source-layer"?: string }) => layer["source-layer"])
      .filter((name: string | undefined): name is string => Boolean(name));
    expect(used.length).toBeGreaterThan(0);
    for (const name of used) {
      expect(known).toContain(name);
    }
  });

  it("has a background so the map is never blank white", () => {
    expect(style.layers[0].id).toBe("background");
  });

  it("serves its glyphs from our own host", () => {
    expect(style.glyphs).toBe(GLYPHS_URL);
  });

  it("requests the fonts from the path the owner uploads them to", () => {
    const labels = style.layers.find((layer: { id: string }) => layer.id === "place-labels");
    expect(labels.layout["text-font"]).toEqual(["NotoSans-Regular"]);
  });

  it("carries the OpenStreetMap attribution", () => {
    const sources = Object.values(style.sources) as { attribution?: string }[];
    expect(sources[0].attribution).toContain("OpenStreetMap contributors");
  });
});
