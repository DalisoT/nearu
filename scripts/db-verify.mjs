/**
 * Check the Nearu schema and the access rules against a live project.
 *
 * Row level security is a filter, not a switch. A table with RLS on and no
 * select policy for the role answers 200 with an empty array, not a 403. So
 * what matters is that no rows come back, and that is what this checks.
 *
 *   node --env-file=.env.local scripts/db-verify.mjs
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

async function read(table, key) {
  const response = await fetch(url + "/rest/v1/" + table + "?select=*&limit=100", { headers: key });
  const text = await response.text();
  let body = null;
  try { body = JSON.parse(text); } catch { body = text; }
  return { status: response.status, rows: Array.isArray(body) ? body : null };
}

const TABLES = ["places", "events", "media", "claims", "reports", "analytics_events"];
const PUBLIC_TABLES = ["places", "events", "media"];
const PRIVATE_TABLES = ["claims", "reports", "analytics_events"];

async function main() {
  console.log("Every table answers with the service role:");
  for (const table of TABLES) {
    const r = await read(table, service);
    check("  " + table, r.status === 200, "HTTP " + r.status);
  }

  console.log("\nAnonymous reads the public tables:");
  for (const table of PUBLIC_TABLES) {
    const r = await read(table, anon);
    check("  read " + table, r.status === 200, "HTTP " + r.status);
  }

  console.log("\nAnonymous reads the private tables and sees no rows:");
  for (const table of PRIVATE_TABLES) {
    const r = await read(table, anon);
    const denied = r.status === 401 || r.status === 403;
    const empty = r.rows !== null && r.rows.length === 0;
    check("  read " + table + " exposes nothing", denied || empty, "HTTP " + r.status + ", " + (r.rows === null ? "no rows" : r.rows.length + " rows"));
  }

  console.log("\nThe nearby_places function answers:");
  const rpc = await fetch(
    url + "/rest/v1/rpc/nearby_places?p_lat=-15.3875&p_lng=28.3228&p_radius_m=5000&p_limit=10",
    { headers: anon }
  );
  check("  nearby_places answers the anon role", rpc.status === 200, "HTTP " + rpc.status);

  console.log(failures === 0 ? "\nDatabase verification passed." : "\nDatabase verification failed: " + failures + " check(s).");
  process.exit(failures === 0 ? 0 : 1);
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
