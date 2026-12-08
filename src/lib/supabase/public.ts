import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { parsePublicEnv } from "../env";

let cached: SupabaseClient | null = null;

/**
 * The anonymous client, used for everything a visitor can read.
 *
 * The configuration is checked once, when the client is first made, so a
 * missing environment variable fails with a message that names it instead of
 * turning into a strange database error on the first request.
 *
 * The values are read one by one on purpose. Next replaces each
 * process.env.NEXT_PUBLIC_ value at build time, and reading them as one
 * object would lose that and read the runtime environment instead.
 */
export function createPublicClient(): SupabaseClient {
  if (cached) return cached;
  const env = parsePublicEnv({
    NEXT_PUBLIC_SUPABASE_URL: process.env.NEXT_PUBLIC_SUPABASE_URL,
    NEXT_PUBLIC_SUPABASE_ANON_KEY: process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY,
    NEXT_PUBLIC_PMTILES_URL: process.env.NEXT_PUBLIC_PMTILES_URL,
    NEXT_PUBLIC_SITE_URL: process.env.NEXT_PUBLIC_SITE_URL
  });
  cached = createClient(env.NEXT_PUBLIC_SUPABASE_URL, env.NEXT_PUBLIC_SUPABASE_ANON_KEY, {
    auth: { persistSession: false, autoRefreshToken: false }
  });
  return cached;
}
