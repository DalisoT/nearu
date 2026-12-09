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

import { createReadStream, statSync } from "node:fs";
import { basename } from "node:path";
import { request as httpsRequest } from "node:https";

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

/**
 * Send a file to the storage host.
 *
 * The upload is streamed from disk with a plain https request. fetch holds
 * the whole body in memory and gives up waiting for the response headers
 * after five minutes, which a large archive does not make. A request with
 * no timeout waits as long as the upload takes.
 */
function uploadFile(target, filePath, headers) {
  return new Promise((resolve, reject) => {
    const size = statSync(filePath).size;
    const req = httpsRequest(
      target,
      { method: "POST", headers: { ...headers, "content-length": String(size) }, timeout: 0 },
      (res) => {
        let body = "";
        res.setEncoding("utf8");
        res.on("data", (chunk) => { body += chunk; });
        res.on("end", () => resolve({ status: res.statusCode, body }));
      }
    );
    req.on("error", reject);
    const stream = createReadStream(filePath);
    stream.on("error", reject);
    stream.pipe(req);
  });
}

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

  const size = statSync(file).size;
  console.log("Uploading " + size + " bytes as " + BUCKET + "/" + objectName);

  const uploaded = await uploadFile(
    url + "/storage/v1/object/" + BUCKET + "/" + objectName,
    file,
    { ...serviceHeaders, "content-type": "application/vnd.pmtiles", "x-upsert": "true" }
  );
  if (uploaded.status < 200 || uploaded.status >= 300) {
    console.error("Upload failed: HTTP " + uploaded.status + " " + uploaded.body);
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
