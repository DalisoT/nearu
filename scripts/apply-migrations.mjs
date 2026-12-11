/**
 * Apply the Nearu migrations to a Supabase project and prove the result.
 *
 * DDL cannot be run over PostgREST, so the service role key cannot do this.
 * It needs the Supabase Management API and a personal access token, which is
 * read from SUPABASE_ACCESS_TOKEN.
 *
 *   node --env-file=.env.local scripts/apply-migrations.mjs
 *
 * Create the token at https://supabase.com/dashboard/account/tokens
 */

import { readFile } from "node:fs/promises";
import { spawnSync } from "node:child_process";

const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
const token = process.env.SUPABASE_ACCESS_TOKEN;

if (!url || !token) {
  console.error("Missing NEXT_PUBLIC_SUPABASE_URL or SUPABASE_ACCESS_TOKEN");
  console.error("Create a personal access token at https://supabase.com/dashboard/account/tokens");
  process.exit(1);
}

const ref = new URL(url).hostname.split(".")[0];

const MIGRATIONS = [
  "supabase/migrations/202612030001_init.sql",
  "supabase/migrations/202612030002_rls.sql",
  "supabase/migrations/202612030003_nearby_radius_clamp.sql",
  "supabase/migrations/202612030004_kind_reason_checks.sql",
  "supabase/migrations/202612030005_private_table_revoke.sql",
  "supabase/migrations/202612030006_national.sql",
  "supabase/migrations/202612030007_reviews.sql",
  "supabase/migrations/202612030008_rating_trigger_fix.sql"
];

async function main() {
  for (const file of MIGRATIONS) {
    const sql = await readFile(file, "utf8");
    const response = await fetch("https://api.supabase.com/v1/projects/" + ref + "/database/query", {
      method: "POST",
      headers: {
        Authorization: "Bearer " + token,
        "content-type": "application/json"
      },
      body: JSON.stringify({ query: sql })
    });
    const body = await response.text();
    if (!response.ok) {
      console.error("FAILED  " + file + ": HTTP " + response.status + " " + body.slice(0, 400));
      process.exit(1);
    }
    console.log("applied " + file);
  }

  console.log("\nVerifying the schema and the access rules:\n");
  const verify = spawnSync(process.execPath, ["scripts/db-verify.mjs"], {
    stdio: "inherit",
    env: process.env
  });
  process.exit(verify.status ?? 0);
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
