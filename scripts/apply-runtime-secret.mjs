import { spawn } from "node:child_process";
import { existsSync } from "node:fs";
import path from "node:path";

const WORKER = process.env.NEARU_WORKER_NAME || "nearu";
const ACCOUNT = process.env.CLOUDFLARE_ACCOUNT_ID || "6bd7463feb3248ac5612107ba3ae7fcc";
const SECRET_NAME = process.env.NEARU_RUNTIME_SECRET_NAME || "SUPABASE_SERVICE_ROLE_KEY";

const value = process.env[SECRET_NAME];
if (!value) {
  console.error("[apply-runtime-secret] " + SECRET_NAME + " is not in the build environment.");
  process.exit(1);
}

const bin = path.resolve("node_modules/wrangler/bin/wrangler.js");
if (!existsSync(bin)) {
  console.error("[apply-runtime-secret] node_modules/wrangler/bin/wrangler.js is missing.");
  process.exit(1);
}

console.log("[apply-runtime-secret] setting " + SECRET_NAME + " on " + WORKER + " as a secret binding.");

const child = spawn(process.execPath, [bin, "secret", "put", SECRET_NAME, "--name", WORKER], {
  env: { ...process.env, CLOUDFLARE_ACCOUNT_ID: ACCOUNT },
  stdio: ["pipe", "inherit", "inherit"]
});

child.stdin.write(value + "\n");
child.stdin.end();

child.on("exit", (code) => {
  if (code === 0) console.log("[apply-runtime-secret] done.");
  else console.error("[apply-runtime-secret] wrangler secret put exited with " + code);
  process.exit(code ?? 1);
});

child.on("error", (err) => {
  console.error("[apply-runtime-secret] could not run wrangler: " + err.message);
  process.exit(1);
});
