import fs from "node:fs";
import { execFileSync } from "node:child_process";
const env = {};
for (const line of fs.readFileSync(".env.local","utf8").split(/\r?\n/)) { const i = line.indexOf("="); if (i<0) continue; env[line.slice(0,i).trim()] = line.slice(i+1).trim(); }
const base = env.NEXT_PUBLIC_SUPABASE_URL;
const names = ["central","copperbelt","eastern","luapula","lusaka","muchinga","northern","north-western","southern","western"];
for (const n of names) {
  const url = base + "/storage/v1/object/public/basemap/nearu-" + n + ".pmtiles";
  const head = await fetch(url, { method: "HEAD" });
  if (head.status === 200) { console.log("have " + n); continue; }
  console.log("uploading " + n);
  for (let i = 1; i <= 4; i++) {
    try {
      execFileSync(process.execPath, ["--env-file=.env.local", "scripts/upload-basemap.mjs", "tools/nearu-" + n + ".pmtiles"], { stdio: "ignore" });
      console.log("OK " + n);
      break;
    } catch (err) {
      console.log("retry " + n + " " + i);
      await new Promise((r) => setTimeout(r, 8000));
    }
  }
}