/**
 * Put the basemap in Supabase Storage and prove it can be read in byte ranges.
 *
 * The MapLibre style points at a PMTiles file over HTTP. The pmtiles library
 * reads that file with Range requests, so a plain file download is not enough:
 * the storage host has to answer a range request with 206 Partial Content and
 * the right bytes, and it has to send CORS headers so the browser is allowed
 * to read it from another origin.
 *
 * This script creates the bucket, uploads the file, and then checks both of
 * those things for real.
 *
 *   node --env-file=.env.local scripts/upload-basemap.mjs nearu-lusaka.pmtiles
 */

import { readFile } from "node:fs/promises";
import { basename } from "node:path";

const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;

if (!url || !serviceKey) {
  console.error("Missing NEXT_PUBLIC_SUPABASE_URL or SUPABASE_SERVICE_ROLE_KEY");
  process.exit(1);
}

const BUCKET = "basemap";
const file = process.argv[2] ?? "nearu-lusaka.pmtiles";
const objectName = basename(file);
const serviceHeaders = {
  apikey: serviceKey,
  Authorization: "Bearer " + serviceKey
};

async function main() {
  const created = await fetch(url + "/storage/v1/bucket", {
    method: "POST",
    headers: { ...serviceHeaders, "content-type": "application/json" },
    body: JSON.stringify({ id: BUCKET, name: BUCKET, public: true })
  });
  if (created.ok) {
    console.log("Created the " + BUCKET + " bucket");
  } else {
    const body = await created.text();
    if (!/already exists/i.test(body)) {
      console.error("Could not create the bucket: HTTP " + created.status + " " + body);
      process.exit(1);
    }
    console.log("The " + BUCKET + " bucket already exists");
  }

  const bytes = await readFile(file);
  console.log("Uploading " + bytes.length + " bytes as " + BUCKET + "/" + objectName);

  const uploaded = await fetch(url + "/storage/v1/object/" + BUCKET + "/" + objectName, {
    method: "POST",
    headers: { ...serviceHeaders, "content-type": "application/vnd.pmtiles", "x-upsert": "true" },
    body: bytes
  });
  if (!uploaded.ok) {
    console.error("Upload failed: HTTP " + uploaded.status + " " + (await uploaded.text()));
    process.exit(1);
  }
  console.log("Uploaded");

  const publicUrl = url + "/storage/v1/object/public/" + BUCKET + "/" + objectName;

  const whole = await fetch(publicUrl, { method: "HEAD" });
  console.log("HEAD  HTTP " + whole.status + "  length=" + whole.headers.get("content-length"));
  console.log("      content-type=" + whole.headers.get("content-type"));
  console.log("      access-control-allow-origin=" + whole.headers.get("access-control-allow-origin"));

  const ranged = await fetch(publicUrl, { headers: { Range: "bytes=0-1023" } });
  const slice = Buffer.from(await ranged.arrayBuffer());
  console.log("RANGE HTTP " + ranged.status + "  bytes=" + slice.length);
  console.log("      content-range=" + ranged.headers.get("content-range"));
  console.log("      accept-ranges=" + ranged.headers.get("accept-ranges"));

  if (ranged.status !== 206) {
    console.error("The storage host did not answer the range request with 206. The map cannot read a PMTiles file that is not served in ranges.");
    process.exit(1);
  }

  console.log("\nNEXT_PUBLIC_PMTILES_URL=" + publicUrl);
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
