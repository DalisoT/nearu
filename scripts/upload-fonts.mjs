/**
 * Put the map glyph fonts in Supabase Storage next to the basemap.
 *
 * MapLibre asks the glyphs host for a font range whenever it draws a label.
 * Hosting the fonts ourselves rather than calling out to a public CDN means
 * the labels still draw when the map is offline, which is the whole point of
 * the offline pack.
 *
 *   node --env-file=.env.local scripts/upload-fonts.mjs
 */

import { writeFile, mkdir } from "node:fs/promises";

const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;

if (!url || !serviceKey) {
  console.error("Missing NEXT_PUBLIC_SUPABASE_URL or SUPABASE_SERVICE_ROLE_KEY");
  process.exit(1);
}

const BUCKET = "basemap";
const STACK = "Noto Sans Regular";
const SOURCE = "https://protomaps.github.io/basemaps-assets/fonts/";
const RANGES = ["0-255", "256-511"];
const serviceHeaders = {
  apikey: serviceKey,
  Authorization: "Bearer " + serviceKey
};

async function main() {
  for (const range of RANGES) {
    const sourceUrl = SOURCE + encodeURIComponent(STACK) + "/" + range + ".pbf";
    const response = await fetch(sourceUrl);
    if (!response.ok) {
      console.error("Could not fetch " + sourceUrl + ": HTTP " + response.status);
      process.exit(1);
    }
    const bytes = Buffer.from(await response.arrayBuffer());
    const objectName = "fonts/" + STACK + "/" + range + ".pbf";

    const uploaded = await fetch(url + "/storage/v1/object/" + BUCKET + "/" + encodeURIComponent(objectName), {
      method: "POST",
      headers: { ...serviceHeaders, "content-type": "application/octet-stream", "x-upsert": "true" },
      body: bytes
    });
    if (!uploaded.ok) {
      console.error("Upload failed for " + objectName + ": HTTP " + uploaded.status + " " + (await uploaded.text()));
      process.exit(1);
    }
    console.log("uploaded " + objectName + " (" + bytes.length + " bytes)");

    const publicUrl = url + "/storage/v1/object/public/" + BUCKET + "/" + encodeURIComponent(objectName);
    const ranged = await fetch(publicUrl, { headers: { Range: "bytes=0-255" } });
    console.log("  range check: HTTP " + ranged.status + " bytes=" + (await ranged.arrayBuffer()).byteLength);
  }
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
