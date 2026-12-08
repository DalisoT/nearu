import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { parseDatabaseEnv } from "../env";

let cached: SupabaseClient | null = null;

/**
 * The anonymous client, used for everything a visitor can read.
 *
 * Only the database configuration is required here, and only the database
 * configuration is asked for. The map tiles host and the site address belong
 * to the map and to the links, and a missing one of those must not be able
 * to take the listing pages down.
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
  const env = parseDatabaseEnv({
    NEXT_PUBLIC_SUPABASE_URL: process.env.NEXT_PUBLIC_SUPABASE_URL,
    NEXT_PUBLIC_SUPABASE_ANON_KEY: process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY
  });
  cached = createClient(env.NEXT_PUBLIC_SUPABASE_URL, env.NEXT_PUBLIC_SUPABASE_ANON_KEY, {
    auth: { persistSession: false, autoRefreshToken: false }
  });
  return cached;
}
