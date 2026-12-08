import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { parseServerEnv } from "../env";

let cached: SupabaseClient | null = null;

/**
 * The service role client, used for every write.
 *
 * The configuration is checked once, when the client is first made, so a
 * missing environment variable fails with a message that names it.
 */
export function createAdminClient(): SupabaseClient {
  if (cached) return cached;
  const env = parseServerEnv({
    NEXT_PUBLIC_SUPABASE_URL: process.env.NEXT_PUBLIC_SUPABASE_URL,
    SUPABASE_SERVICE_ROLE_KEY: process.env.SUPABASE_SERVICE_ROLE_KEY
  });
  cached = createClient(env.NEXT_PUBLIC_SUPABASE_URL, env.SUPABASE_SERVICE_ROLE_KEY, {
    auth: { persistSession: false, autoRefreshToken: false }
  });
  return cached;
}
