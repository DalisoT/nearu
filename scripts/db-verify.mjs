import process from "node:process";

const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
const anonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;

if (!url || !anonKey || !serviceKey) {
  console.error("Missing NEXT_PUBLIC_SUPABASE_URL, NEXT_PUBLIC_SUPABASE_ANON_KEY or SUPABASE_SERVICE_ROLE_KEY");
  process.exit(1);
}

async function probe(table, key, expectOk) {
  const response = await fetch(url + "/rest/v1/" + table + "?select=id&limit=1", {
    headers: { apikey: key, Authorization: "Bearer " + key }
  });
  const ok = response.ok;
  const label = table + " (" + (key === serviceKey ? "service" : "anon") + ")";
  if (ok === expectOk) {
    console.log("PASS  " + label + " returned " + response.status);
    return true;
  }
  console.error("FAIL  " + label + " returned " + response.status + ", expected " + (expectOk ? "success" : "denied"));
  return false;
}

const results = [];
results.push(await probe("places", serviceKey, true));
results.push(await probe("events", serviceKey, true));
results.push(await probe("media", serviceKey, true));
results.push(await probe("claims", serviceKey, true));
results.push(await probe("reports", serviceKey, true));
results.push(await probe("analytics_events", serviceKey, true));
results.push(await probe("places", anonKey, true));
results.push(await probe("media", anonKey, true));
results.push(await probe("events", anonKey, true));
results.push(await probe("claims", anonKey, false));
results.push(await probe("reports", anonKey, false));
results.push(await probe("analytics_events", anonKey, false));

if (results.some((ok) => !ok)) {
  console.error("Database verification failed");
  process.exit(1);
}
console.log("Database verification passed");
