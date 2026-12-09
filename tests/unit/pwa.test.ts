import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

const manifest = JSON.parse(readFileSync("public/manifest.webmanifest", "utf8"));
const worker = readFileSync("public/sw.js", "utf8");
const offlineButton = readFileSync("src/components/OfflineMapButton.tsx", "utf8");
const layout = readFileSync("src/app/layout.tsx", "utf8");

const PNG_SIGNATURE = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);

const icons: Record<string, number> = {
  "public/icons/icon-192.png": 192,
  "public/icons/icon-512.png": 512,
  "public/icons/icon-maskable-512.png": 512
};

describe("pwa", () => {
  it("has an installable manifest", () => {
    expect(manifest.name).toContain("Nearu");
    expect(manifest.start_url).toBe("/");
    expect(manifest.display).toBe("standalone");
    expect(manifest.icons.length).toBeGreaterThanOrEqual(2);
  });

  it("ships a 192 and a 512 icon", () => {
    const sizes = manifest.icons.map((icon: { sizes: string }) => icon.sizes);
    expect(sizes).toContain("192x192");
    expect(sizes).toContain("512x512");
  });

  it("has a service worker that handles tile prefetch", () => {
    expect(worker).toContain("PREFETCH_TILES");
    expect(worker).toContain("nearu-tiles-v2");
  });

  it("caches api responses with a network first strategy", () => {
    expect(worker).toContain("networkFirst");
    expect(worker).toContain("/api/");
  });

  it("serves the cached pmtiles file as partial content", () => {
    expect(worker).toContain("sliceRange");
    expect(worker).toContain("206");
    expect(worker).toContain("Content-Range");
    expect(worker).toContain("Accept-Ranges");
  });

  it("asks the service worker for the pmtiles file by url", () => {
    expect(offlineButton).toContain("PREFETCH_TILES");
    expect(offlineButton).not.toContain("tileUrlsForBbox");
  });

  it("saves the small city pack and not the country archive", () => {
    // The map reads the whole country, which is far too big to keep on a
    // phone, so the offline copy is a different file.
    expect(offlineButton).toContain("NEXT_PUBLIC_OFFLINE_PMTILES_URL");
    expect(offlineButton).not.toContain("NEXT_PUBLIC_PMTILES_URL");
  });

  it("throws away the caches of an older build", () => {
    // An archive that changes under the same name leaves a browser holding
    // the old bytes, and the map then reads the new file at the old
    // offsets. The old caches are deleted when the new worker takes over.
    expect(worker).toContain("caches.delete");
    expect(worker).toContain("activate");
  });

  it("links the manifest from the root layout", () => {
    expect(layout).toContain("manifest.webmanifest");
  });

  it("writes real png icons at the sizes the manifest advertises", () => {
    for (const [path, size] of Object.entries(icons)) {
      const bytes = readFileSync(path);
      expect(bytes.subarray(0, 8)).toEqual(PNG_SIGNATURE);
      expect(bytes.readUInt32BE(16)).toBe(size);
      expect(bytes.readUInt32BE(20)).toBe(size);
    }
  });
});
