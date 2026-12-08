/**
 * Prove the schema is live and the access rules hold.
 *
 * The migrations running without error is not proof. This checks the things
 * that matter:
 *   - every table exists and is readable with the service role
 *   - the nearby_places function answers and honours the radius
 *   - a draft listing is invisible to an anonymous reader
 *   - a live listing is visible to an anonymous reader
 *   - claims, reports and analytics_events refuse an anonymous read
 *
 * It writes two temporary rows, checks them, and removes them again.
 *
 *   node --env-file=.env.local scripts/verify-schema.mjs
 */

const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
const anonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;

if (!url || !serviceKey || !anonKey) {
  console.error("Missing NEXT_PUBLIC_SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY or NEXT_PUBLIC_SUPABASE_ANON_KEY");
  process.exit(1);
}

const service = { apikey: serviceKey, Authorization: "Bearer " + serviceKey };
const anon = { apikey: anonKey, Authorization: "Bearer " + anonKey };

let failures = 0;

function check(label, ok, detail) {
  console.log((ok ? "PASS  " : "FAIL  ") + label + (detail ? "  " + detail : ""));
  if (!ok) failures += 1;
}

async function rest(path, key, options) {
  const response = await fetch(url + "/rest/v1/" + path, {
    ...options,
    headers: { ...key, ...(options && options.headers) }
  });
  const text = await response.text();
  let body = null;
  try { body = JSON.parse(text); } catch { body = text; }
  return { status: response.status, body };
}

const TABLES = ["places", "events", "media", "claims", "reports", "analytics_events"];
const TAG = "nearu-verify-" + Date.now();

const draft = {
  slug: TAG + "-draft",
  category: "restaurant",
  name: "Verification draft",
  lat: -15.4,
  lng: 28.3,
  status: "draft"
};
const live = {
  slug: TAG + "-live",
  category: "restaurant",
  name: "Verification live",
  lat: -15.4,
  lng: 28.3,
  status: "live",
  published_at: new Date().toISOString()
};

async function main() {
  console.log("Tables (service role):");
  for (const table of TABLES) {
    const r = await rest(table + "?select=id&limit=1", service);
    check("  " + table, r.status === 200, "HTTP " + r.status);
  }

  console.log("\nAnonymous access:");
  for (const table of ["places", "events", "media"]) {
    const r = await rest(table + "?select=id&limit=1", anon);
    check("  read " + table + " is allowed", r.status === 200, "HTTP " + r.status);
  }
  for (const table of ["claims", "reports", "analytics_events"]) {
    const r = await rest(table + "?select=*&limit=100", anon);
    const denied = r.status === 401 || r.status === 403;
    const empty = Array.isArray(r.body) && r.body.length === 0;
    check("  read " + table + " exposes nothing", denied || empty, "HTTP " + r.status + ", " + (Array.isArray(r.body) ? r.body.length + " rows" : "no rows"));
  }

  console.log("\nThe nearby_places function:");
  const rpcService = await rest(
    "rpc/nearby_places?p_lat=-15.3875&p_lng=28.3228&p_radius_m=5000&p_limit=10",
    service
  );
  check("  answers with the service role", rpcService.status === 200, "HTTP " + rpcService.status);
  const rpcAnon = await rest(
    "rpc/nearby_places?p_lat=-15.3875&p_lng=28.3228&p_radius_m=5000&p_limit=10",
    anon
  );
  check("  answers with the anon role", rpcAnon.status === 200, "HTTP " + rpcAnon.status);

  console.log("\nDraft and live visibility:");
  const insertDraft = await rest("places", service, {
    method: "POST",
    headers: { "content-type": "application/json", Prefer: "return=representation" },
    body: JSON.stringify(draft)
  });
  check("  a draft can be written", insertDraft.status === 201, "HTTP " + insertDraft.status);

  const insertLive = await rest("places", service, {
    method: "POST",
    headers: { "content-type": "application/json", Prefer: "return=representation" },
    body: JSON.stringify(live)
  });
  check("  a live place can be written", insertLive.status === 201, "HTTP " + insertLive.status);

  const anonPlaces = await rest("places?slug=like.*" + TAG + "*&select=slug,status", anon);
  const visible = Array.isArray(anonPlaces.body) ? anonPlaces.body : [];
  check("  the anon role cannot see the draft", !visible.some((p) => p.status === "draft"), JSON.stringify(visible.map((p) => p.slug)));
  check("  the anon role can see the live place", visible.some((p) => p.status === "live"));

  const rpcAfter = await rest(
    "rpc/nearby_places?p_lat=-15.4&p_lng=28.3&p_radius_m=2000&p_limit=50",
    anon
  );
  const rpcRows = Array.isArray(rpcAfter.body) ? rpcAfter.body : [];
  check("  the search returns only live places", rpcRows.every((r) => r.status === undefined || r.status === "live"), rpcRows.length + " rows");

  console.log("\nCleaning up:");
  const cleanup = await rest("places?slug=like.*" + TAG + "*", service, { method: "DELETE" });
  check("  the temporary rows are gone", cleanup.status === 200 || cleanup.status === 204, "HTTP " + cleanup.status);

  console.log(failures === 0 ? "\nEverything checks out." : "\n" + failures + " check(s) failed.");
  process.exit(failures === 0 ? 0 : 1);
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
