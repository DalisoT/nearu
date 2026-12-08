/**
 * Does the anonymous role actually SEE rows in the private tables?
 *
 * Row level security is a filter, not a switch: a table with RLS on and no
 * select policy for the role answers 200 with an empty array. So the check
 * that matters is whether rows come back, not the status code.
 *
 * This writes one real row into each private table and then looks for it.
 *
 *   node --env-file=.env.local scripts/probe-leak.mjs
 */

const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
const anonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;

const service = { apikey: serviceKey, Authorization: "Bearer " + serviceKey };
const anon = { apikey: anonKey, Authorization: "Bearer " + anonKey };
const marker = "nearu-leak-probe-" + Date.now();

async function post(path, body) {
  const response = await fetch(url + "/rest/v1/" + path, {
    method: "POST",
    headers: { ...service, "content-type": "application/json", Prefer: "return=representation" },
    body: JSON.stringify(body)
  });
  const text = await response.text();
  let parsed = null;
  try { parsed = JSON.parse(text); } catch { parsed = text; }
  return { status: response.status, body: parsed };
}

async function read(path, key) {
  const response = await fetch(url + "/rest/v1/" + path, { headers: key });
  const text = await response.text();
  let parsed = null;
  try { parsed = JSON.parse(text); } catch { parsed = text; }
  return { status: response.status, body: parsed };
}

async function main() {
  const place = await post("places", {
    slug: marker,
    category: "restaurant",
    name: "Leak probe place",
    lat: -15.4,
    lng: 28.3,
    status: "live",
    published_at: new Date().toISOString()
  });
  if (place.status !== 201) {
    console.log("could not create the probe place: HTTP " + place.status + " " + JSON.stringify(place.body));
    process.exit(1);
  }
  const placeId = Array.isArray(place.body) ? place.body[0].id : place.body.id;
  console.log("probe place created: " + placeId);

  const seeded = {};
  seeded.claims = await post("claims", { place_id: placeId, method: marker, evidence: marker });
  seeded.reports = await post("reports", { place_id: placeId, reason: "duplicate", details: marker });
  seeded.analytics_events = await post("analytics_events", { kind: "listing_open", place_id: placeId, meta: { marker } });

  let leaks = 0;
  console.log("");
  for (const table of ["claims", "reports", "analytics_events"]) {
    const svc = await read(table + "?select=*&limit=100", service);
    const ano = await read(table + "?select=*&limit=100", anon);
    const svcRows = Array.isArray(svc.body) ? svc.body.length : "?";
    const anoRows = Array.isArray(ano.body) ? ano.body.length : "?";
    const leaked = Array.isArray(ano.body) && ano.body.some((row) => JSON.stringify(row).includes(marker));
    if (leaked) leaks += 1;
    console.log(
      table.padEnd(19) +
      " seeded=" + seeded[table].status +
      "  service sees " + svcRows +
      "  anon sees " + anoRows +
      "  anon HTTP " + ano.status +
      (leaked ? "   <-- LEAKED" : "   clean")
    );
  }

  await fetch(url + "/rest/v1/analytics_events?meta=cs." + JSON.stringify({ marker }), { method: "DELETE", headers: service });
  await fetch(url + "/rest/v1/reports?details=eq." + marker, { method: "DELETE", headers: service });
  await fetch(url + "/rest/v1/claims?evidence=eq." + marker, { method: "DELETE", headers: service });
  await fetch(url + "/rest/v1/places?slug=eq." + marker, { method: "DELETE", headers: service });
  console.log("\nprobe rows removed");

  console.log(leaks === 0 ? "\nNo leak. The private tables are empty to an anonymous reader." : "\nLEAK FOUND: " + leaks + " table(s) exposed.");
  process.exit(leaks === 0 ? 0 : 1);
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
