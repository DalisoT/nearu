/**
 * Remove the places whose own tag puts them outside Zambia.
 *
 * OpenStreetMap carries a number of European chains and resorts that were
 * mapped with the address of the head office, so their records landed in the
 * wrong country. They are not places to show a Zambian visitor.
 */
import { createClient } from "@supabase/supabase-js";
import { ZAMBIA_TOWNS, ZAMBIA_PROVINCES } from "./lib/osm-import.mjs";

const admin = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL, process.env.SUPABASE_SERVICE_ROLE_KEY, {
  auth: { persistSession: false }
});

const keep = new Set([...ZAMBIA_TOWNS, ...ZAMBIA_PROVINCES]);
const junk = [];
for (let from = 0; ; from += 1000) {
  const page = await admin.from("places").select("id, area").range(from, from + 999);
  if (page.error) { console.error(page.error.message); break; }
  if (!page.data || !page.data.length) break;
  for (const row of page.data) {
    if (row.area && !keep.has(row.area)) junk.push(row.id);
  }
  if (page.data.length < 1000) break;
}

console.log("removing " + junk.length + " places that belong to another country");
for (let index = 0; index < junk.length; index += 200) {
  const slice = junk.slice(index, index + 200);
  const { error } = await admin.from("places").delete().in("id", slice);
  if (error) { console.error("delete failed: " + error.message); process.exit(1); }
}
const left = await admin.from("places").select("id", { count: "exact", head: true });
console.log("the database holds " + left.count + " listings now");
