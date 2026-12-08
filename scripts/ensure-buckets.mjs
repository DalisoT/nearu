/**
 * Make sure the storage buckets this app needs exist and are public.
 *
 * Two buckets:
 *   place-media  the owner photos and the one clip per listing
 *   basemap      the Greater Lusaka PMTiles file and the map glyph fonts
 *
 * Both are public, because the listing page serves those files straight
 * from the storage CDN without a signed URL.
 *
 *   node --env-file=.env.local scripts/ensure-buckets.mjs
 */

const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;

if (!url || !serviceKey) {
  console.error("Missing NEXT_PUBLIC_SUPABASE_URL or SUPABASE_SERVICE_ROLE_KEY");
  process.exit(1);
}

const BUCKETS = ["place-media", "basemap"];
const serviceHeaders = {
  apikey: serviceKey,
  Authorization: "Bearer " + serviceKey
};

async function main() {
  let failed = false;

  for (const bucket of BUCKETS) {
    const created = await fetch(url + "/storage/v1/bucket", {
      method: "POST",
      headers: { ...serviceHeaders, "content-type": "application/json" },
      body: JSON.stringify({ id: bucket, name: bucket, public: true })
    });

    if (created.ok) {
      console.log("created  " + bucket);
      continue;
    }

    const body = await created.text();
    if (/already exists/i.test(body)) {
      console.log("exists   " + bucket);
      continue;
    }
    console.error("FAILED   " + bucket + ": HTTP " + created.status + " " + body);
    failed = true;
  }

  const listed = await fetch(url + "/storage/v1/bucket", { headers: serviceHeaders });
  const buckets = await listed.json();
  for (const bucket of buckets) {
    console.log((bucket.public ? "public  " : "PRIVATE ") + bucket.name);
    if (BUCKETS.includes(bucket.name) && !bucket.public) {
      console.error("FAILED   " + bucket.name + " is not public");
      failed = true;
    }
  }

  if (failed) process.exit(1);
  console.log("All buckets are ready");
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
