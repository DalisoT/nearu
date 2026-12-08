import fs from "node:fs";
const t = fs.readFileSync(".env.local", "utf8");
const lines = t.split(/\r?\n/).filter((l) => l.trim() && !l.trim().startsWith("#"));
const secretKeys = ["SUPABASE_SERVICE_ROLE_KEY", "ADMIN_PASSWORD", "ADMIN_SESSION_SECRET"];
const out = lines.map((l) => {
  const i = l.indexOf("=");
  const k = l.slice(0, i).trim();
  const v = l.slice(i + 1).trim();
  const placeholder = /placeholder|your-|changeme|example|todo|<|xxx/i.test(v);
  let shown;
  if (placeholder) shown = "PLACEHOLDER -> " + v.slice(0, 60);
  else if (secretKeys.includes(k)) shown = "[secret len=" + v.length + "]";
  else shown = v.slice(0, 60);
  return k + " = " + shown;
});
console.log(out.join("\n"));
