import { spawn } from "node:child_process";
import { createHash } from "node:crypto";
import { existsSync } from "node:fs";
import path from "node:path";

const WORKER = process.env.NEARU_WORKER_NAME || "nearu";
const ACCOUNT = process.env.CLOUDFLARE_ACCOUNT_ID || "6bd7463feb3248ac5612107ba3ae7fcc";

// The secret that ends up on the worker, and the name of the build
// variable that carries the value for it.
const SECRETS = [
  { binding: "SUPABASE_SERVICE_ROLE_KEY", source: "SUPABASE_SERVICE_ROLE_KEY" },
  { binding: "ADMIN_PASSWORD", source: "NEARU_ADMIN_PASSWORD" },
  { binding: "ADMIN_SESSION_SECRET", source: "NEARU_ADMIN_SESSION_SECRET" }
];

const bin = path.resolve("node_modules/wrangler/bin/wrangler.js");
if (!existsSync(bin)) {
  console.error("[apply-runtime-secret] node_modules/wrangler/bin/wrangler.js is missing.");
  process.exit(1);
}

function put(name, value) {
  return new Promise((resolve) => {
    const child = spawn(process.execPath, [bin, "secret", "put", name, "--name", WORKER], {
      env: { ...process.env, CLOUDFLARE_ACCOUNT_ID: ACCOUNT },
      stdio: ["pipe", "inherit", "inherit"]
    });
    child.stdin.write(value + "\n");
    child.stdin.end();
    child.on("exit", (code) => resolve(code ?? 1));
    child.on("error", () => resolve(1));
  });
}

let failed = false;
for (const secret of SECRETS) {
  const value = process.env[secret.source] ?? process.env[secret.binding];
  if (!value) {
    console.log("[apply-runtime-secret] " + secret.source + " is not in the build environment, leaving " + secret.binding + " alone.");
    continue;
  }
  const fingerprint = createHash("sha256").update(value).digest("hex").slice(0, 12);
  console.log("[apply-runtime-secret] " + secret.binding + " fingerprint " + fingerprint);
  const code = await put(secret.binding, value);
  if (code === 0) console.log("[apply-runtime-secret] " + secret.binding + " is set on " + WORKER + ".");
  else { console.error("[apply-runtime-secret] " + secret.binding + " failed with " + code); failed = true; }
}
process.exit(failed ? 1 : 0);