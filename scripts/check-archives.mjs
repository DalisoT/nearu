import fs from "node:fs";
import { execFileSync } from "node:child_process";
const env = {};
for (const line of fs.readFileSync(".env.local","utf8").split(/\r?\n/)) { const i = line.indexOf("="); if (i<0) continue; env[line.slice(0,i).trim()] = line.slice(i+1).trim(); }
const base = env.NEXT_PUBLIC_SUPABASE_URL;
const key = env.SUPABASE_SERVICE_ROLE_KEY;
const names = ["central","copperbelt","eastern","luapula","lusaka","muchinga","northern","north-western","southern","western"];
const out = [];
for (const n of names) {
  const url = base + "/storage/v1/object/public/basemap/nearu-" + n + ".pmtiles";
  const r = await fetch(url, { method: "HEAD" });
  out.push(n + " " + r.status + " " + (r.headers.get("content-length") || 0));
}
console.log(out.join("\n"));