/**
 * Bring OpenStreetMap places in as Nearu drafts.
 *
 * The importer walks the country one province at a time, because one query
 * for the whole of Zambia times out. Every place it brings in is a draft:
 * nothing reaches the map until the operator has looked at it and published
 * it from the queue.
 *
 * Run it with the environment file that holds the service role key:
 *
 *   node --env-file=.env.local scripts/import-osm.mjs
 *   node --env-file=.env.local scripts/import-osm.mjs --province=lusaka --dry-run
 */

import { createClient } from "@supabase/supabase-js";
import { randomUUID } from "node:crypto";
import { osmPlaceFromElement, placeKey } from "./lib/osm-import.mjs";

const ENDPOINTS = [
  "https://overpass.kumi.systems/api/interpreter",
  "https://overpass-api.de/api/interpreter",
  "https://overpass.osm.ch/api/interpreter",
  "https://overpass.private.coffee/api/interpreter"
];

/** The province boxes, in the order the Overpass wants them. */
const PROVINCES = [
  { id: "lusaka", name: "Lusaka", box: "27.8,-16.1,29.1,-14.8", area: "Lusaka" },
  { id: "central", name: "Central", box: "27.2,-16.3,29.6,-14.0", area: "Central" },
  { id: "copperbelt", name: "Copperbelt", box: "27.0,-14.1,29.6,-11.7", area: "Copperbelt" },
  { id: "eastern", name: "Eastern", box: "30.6,-14.6,33.2,-12.0", area: "Eastern" },
  { id: "luapula", name: "Luapula", box: "28.0,-13.6,30.8,-8.4", area: "Luapula" },
  { id: "muchinga", name: "Muchinga", box: "30.6,-14.2,33.6,-10.6", area: "Muchinga" },
  { id: "northern", name: "Northern", box: "28.0,-12.6,30.8,-8.2", area: "Northern" },
  { id: "north-western", name: "North-Western", box: "24.2,-14.2,28.2,-10.5", area: "North-Western" },
  { id: "southern", name: "Southern", box: "23.8,-18.6,28.6,-16.0", area: "Southern" },
  { id: "western", name: "Western", box: "21.9,-17.8,25.6,-13.4", area: "Western" }
];

/**
 * The tags that are asked for.
 *
 * A regex on the tag keeps the answer small. Asking for every amenity in
 * Lusaka brings back eleven thousand toilets, which cost minutes and say
 * nothing about a place to go to.
 */
const QUERY = (box) => [
  "[out:json][timeout:180];(",
  'node["tourism"~"^(hotel|guest_house|hostel|motel|chalet|camp_site|caravan_site)$"](' + box + ");",
  'node["amenity"~"^(restaurant|fast_food|cafe|bar|pub|nightclub|fuel|bank|pharmacy|clinic|hospital|doctors|school|university|college|marketplace|place_of_worship|car_repair)$"](' + box + ");",
  'node["leisure"~"^(playground|pitch|sports_centre|nightclub)$"](' + box + ");",
  'node["shop"~"^(supermarket|mall|car_repair|car)$"](' + box + ");",
  ");out body;"
].join("\n");

function readArgs(argv) {
  const args = { dryRun: false, province: null, limit: Infinity, batch: 200 };
  for (const arg of argv) {
    if (arg === "--dry-run") args.dryRun = true;
    else if (arg.startsWith("--province=")) args.province = arg.slice(11);
    else if (arg.startsWith("--limit=")) args.limit = Number(arg.slice(8));
    else if (arg.startsWith("--batch=")) args.batch = Number(arg.slice(8));
  }
  return args;
}

async function fetchElements(box, attempts = 3) {
  const query = QUERY(box);
  let lastError = "";
  for (let attempt = 1; attempt <= attempts; attempt++) {
    for (const endpoint of ENDPOINTS) {
      try {
        const res = await fetch(endpoint + "?data=" + encodeURIComponent(query), {
          headers: { "user-agent": "nearu-import/1.0" },
          signal: AbortSignal.timeout(170000)
        });
        const text = await res.text();
        if (!text.trim().startsWith("{")) {
          lastError = text.slice(0, 80);
          continue;
        }
        return JSON.parse(text).elements || [];
      } catch (error) {
        lastError = error.message;
      }
    }
    console.log("  attempt " + attempt + " failed, waiting");
    await new Promise((resolve) => setTimeout(resolve, 5000));
  }
  throw new Error("Overpass would not answer: " + lastError);
}

/** The slug a listing gets, built the same way the admin tool builds it. */
function buildSlug(name, id) {
  const cleaned = name
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 60)
    .replace(/-+$/g, "");
  const suffix = id.replace(/-/g, "").slice(0, 6).toLowerCase();
  return (cleaned.length > 0 ? cleaned : "place") + "-" + suffix;
}

async function main() {
  const args = readArgs(process.argv.slice(2));
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !serviceKey) {
    console.error("This importer needs NEXT_PUBLIC_SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY.");
    process.exit(2);
  }
  const admin = createClient(url, serviceKey, {
    auth: { persistSession: false, autoRefreshToken: false }
  });

  const wanted = args.province
    ? PROVINCES.filter((province) => province.id === args.province)
    : PROVINCES;
  if (!wanted.length) {
    console.error("No province by that name. The provinces are: " + PROVINCES.map((p) => p.id).join(", "));
    process.exit(2);
  }

  // What is already in the database, so a second run adds nothing twice.
  const existing = await admin.from("places").select("id, name, category, lat, lng, details");
  if (existing.error) {
    console.error("Could not read the existing listings: " + existing.error.message);
    process.exit(1);
  }
  const seen = new Set();
  for (const row of existing.data || []) {
    seen.add(placeKey({ name: row.name, category: row.category, lat: row.lat, lng: row.lng }));
    const osmId = row.details && row.details.osm_id;
    if (osmId) seen.add("osm:" + osmId);
  }
  console.log("The database holds " + (existing.data || []).length + " listings");

  const totals = { fetched: 0, mapped: 0, duplicate: 0, inserted: 0, refused: 0, skipped: 0 };

  for (const province of wanted) {
    console.log("\n=== " + province.name);
    let elements = [];
    try {
      elements = await fetchElements(province.box);
    } catch (error) {
      // One province being unavailable is not a reason to stop the country.
      console.error("  skipped: " + error.message);
      totals.skipped++;
      continue;
    }
    totals.fetched += elements.length;
    console.log("  fetched " + elements.length + " places from OpenStreetMap");

    const rows = [];
    for (const element of elements) {
      const place = osmPlaceFromElement(element, { area: province.area });
      if (!place) continue;
      totals.mapped++;
      const key = placeKey(place);
      if (seen.has(key) || seen.has("osm:" + place.osmId)) {
        totals.duplicate++;
        continue;
      }
      seen.add(key);
      seen.add("osm:" + place.osmId);
      const id = randomUUID();
      rows.push({
        id,
        slug: buildSlug(place.name, id),
        name: place.name,
        category: place.category,
        lat: place.lat,
        lng: place.lng,
        area: place.area,
        landmark: place.landmark,
        phone: place.phone,
        description: place.description,
        tagline: place.tagline,
        price_band: "unknown",
        hours: place.hours,
        attributes: place.attributes,
        details: { source: "openstreetmap", osm_id: place.osmId },
        status: "draft"
      });
    }

    const limited = rows.slice(0, args.limit);
    console.log("  " + limited.length + " ready, " + totals.duplicate + " duplicates skipped so far");

    if (args.dryRun) {
      const byCategory = {};
      for (const row of limited) byCategory[row.category] = (byCategory[row.category] || 0) + 1;
      console.log("  dry run, nothing written: " + JSON.stringify(byCategory));
      continue;
    }

    for (let index = 0; index < limited.length; index += args.batch) {
      const batch = limited.slice(index, index + args.batch);
      const inserted = await admin.from("places").insert(batch);
      if (inserted.error) {
        // One bad row must not stop the whole country, so the batch is
        // retried one place at a time and the ones that are refused are
        // counted and carried on past.
        console.log("  batch refused (" + inserted.error.message + "), retrying one by one");
        let written = 0;
        for (const row of batch) {
          const one = await admin.from("places").insert(row);
          if (one.error) {
            totals.refused++;
            console.log("    refused " + row.name + ": " + one.error.message);
          } else {
            written++;
          }
        }
        totals.inserted += written;
        continue;
      }
      totals.inserted += batch.length;
      console.log("  inserted " + batch.length + " drafts (" + (index + batch.length) + "/" + limited.length + ")");
    }
  }

  console.log("\nDone. fetched " + totals.fetched + ", mapped " + totals.mapped + ", duplicates " + totals.duplicate + ", drafts written " + totals.inserted + ", refused " + totals.refused + ", provinces skipped " + totals.skipped);
  console.log("Nothing was published. Open the queue in the admin to look at them.");
}

main();
