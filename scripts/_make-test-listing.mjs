import fs from "node:fs";
import { createHash, randomBytes } from "node:crypto";

const env = {};
for (const line of fs.readFileSync(".env.local", "utf8").split(/\r?\n/)) {
  const i = line.indexOf("=");
  if (i < 0) continue;
  env[line.slice(0, i).trim()] = line.slice(i + 1).trim();
}

const token = randomBytes(24).toString("base64url");
const hash = createHash("sha256").update(token, "utf8").digest("hex");

const row = {
  name: "TEST - The Example Lodge",
  slug: "test-example-lodge-" + randomBytes(3).toString("hex"),
  category: "lodge",
  lat: -15.4172,
  lng: 28.3745,
  area: "Manda",
  landmark: "after the Manda Road turnoff",
  phone: "+260971234567",
  whatsapp: "+260971234567",
  description: "A test listing used to prove the claim flow works.",
  price_band: "k301_500",
  price_min: 350,
  price_max: 350,
  price_unit: "per_night",
  hours: { thu: { open: "18:00", close: "03:00" } },
  attributes: { parking: true, wifi: true },
  status: "draft",
  owner_claimed: false,
  claim_token_hash: hash
};

const res = await fetch(env.NEXT_PUBLIC_SUPABASE_URL + "/rest/v1/places", {
  method: "POST",
  headers: {
    apikey: env.SUPABASE_SERVICE_ROLE_KEY,
    Authorization: "Bearer " + env.SUPABASE_SERVICE_ROLE_KEY,
    "content-type": "application/json",
    Prefer: "return=representation"
  },
  body: JSON.stringify(row)
});
const j = await res.json();
if (!res.ok) { console.error("FAILED " + res.status + " " + JSON.stringify(j).slice(0, 500)); process.exit(1); }
const id = Array.isArray(j) ? j[0].id : j.id;
fs.writeFileSync("scripts/.test-listing.json", JSON.stringify({ id, token }));
console.log("id=" + id);
console.log("token=" + token);