import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";


const style = JSON.parse(readFileSync("public/styles/nearu.json", "utf8"));
const known = JSON.parse(readFileSync("scripts/pmtiles-layers.json", "utf8")) as string[];

// The storage host is not known until the project is configured, so the style
// ships with placeholders that the map component replaces at runtime from
// NEXT_PUBLIC_PMTILES_URL.
const PMTILES_PLACEHOLDER = "pmtiles://https://nearu.invalid/basemap/nearu-lusaka.pmtiles";
const GLYPHS_TOKEN = "__NEARU_GLYPHS__";
const FONT_STACK = "Noto Sans Regular";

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

  it("points at the placeholder host until the basemap is configured", () => {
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
    expect(style.glyphs).toBe(GLYPHS_TOKEN + "/{fontstack}/{range}.pbf");
  });

  it("requests the fonts from the path the owner uploads them to", () => {
    const labels = style.layers.find((layer: { id: string }) => layer.id === "place-labels");
    expect(labels.layout["text-font"]).toEqual([FONT_STACK]);
  });

  it("gates the zoom sensitive layers on the zoom the extract says", () => {
    // The Protomaps basemap carries a min_zoom on the features that should
    // only appear from a certain zoom up. Without the filter a stream or a
    // point of interest would draw over the whole city at zoom 6.
    const gated = ["water", "roads", "places", "pois"];
    for (const layer of style.layers) {
      if (!layer["source-layer"] || !gated.includes(layer["source-layer"])) continue;
      expect(JSON.stringify(layer.filter ?? [])).toContain("min_zoom");
    }
  });

  it("draws the ground with the layers the extract actually has", () => {
    const ground = style.layers
      .map((layer: { "source-layer"?: string }) => layer["source-layer"])
      .filter(Boolean);
    expect(ground).toContain("earth");
    expect(ground).not.toContain("land");
  });

  it("carries the OpenStreetMap attribution", () => {
    const sources = Object.values(style.sources) as { attribution?: string }[];
    expect(sources[0].attribution).toContain("OpenStreetMap contributors");
  });
});
