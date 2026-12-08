import fs from "node:fs";
const subdomain = process.argv[2];
if (!subdomain) { console.error("usage: node scripts/set-env-site-url.mjs <subdomain>"); process.exit(1); }
const url = "https://nearu." + subdomain + ".workers.dev";
const p = ".env.local";
const t = fs.readFileSync(p, "utf8");
const re = /^NEXT_PUBLIC_SITE_URL=.*$/m;
if (!re.test(t)) { console.error("NEXT_PUBLIC_SITE_URL not found in .env.local"); process.exit(1); }
fs.writeFileSync(p, t.replace(re, "NEXT_PUBLIC_SITE_URL=" + url));
console.log("NEXT_PUBLIC_SITE_URL = " + url);
