/**
 * Check the Supabase storage buckets this app needs.
 *
 * The place-media bucket holds the owner photos and the one optional clip per
 * listing. It must exist and it must be public, because the listing page
 * serves those images straight from the storage CDN without going through a
 * signed URL.
 *
 * Run it with the project environment loaded:
 *   node --env-file=.env.local scripts/check-storage.mjs
 */

const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
const anonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;

if (!url || !serviceKey || !anonKey) {
  console.error("Missing NEXT_PUBLIC_SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY or NEXT_PUBLIC_SUPABASE_ANON_KEY");
  process.exit(1);
}

const REQUIRED = "place-media";

async function main() {
  const serviceHeaders = { apikey: serviceKey, Authorization: "Bearer " + serviceKey };

  const listed = await fetch(url + "/storage/v1/bucket", { headers: serviceHeaders });
  if (!listed.ok) {
    console.error("Could not list buckets: HTTP " + listed.status + " " + (await listed.text()));
    process.exit(1);
  }
  const buckets = await listed.json();
  console.log("Buckets: " + buckets.map((b) => b.name).join(", "));

  const target = buckets.find((b) => b.name === REQUIRED);
  if (!target) {
    console.error("MISSING  the " + REQUIRED + " bucket. Create it with:");
    console.error("  insert into storage.buckets (id, name, public) values ('" + REQUIRED + "', '" + REQUIRED + "', true) on conflict (id) do nothing;");
    process.exit(1);
  }

  if (!target.public) {
    console.error("NOT PUBLIC  the " + REQUIRED + " bucket is private. The listing page serves these images without a signed URL, so it must be public.");
    process.exit(1);
  }
  console.log("PASS  the " + REQUIRED + " bucket exists and is public");
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
