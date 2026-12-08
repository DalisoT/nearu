import { z } from "zod";

/**
 * The configuration, one part at a time.
 *
 * The database, the map tiles and the site address are three different
 * things, and they are checked separately on purpose. A missing tiles host
 * must not be able to take the listing pages down: the map is one part of
 * the product, the listings are the product.
 */

const databaseSchema = z.object({
  NEXT_PUBLIC_SUPABASE_URL: z.string().url(),
  NEXT_PUBLIC_SUPABASE_ANON_KEY: z.string().min(20)
});

const tilesSchema = z.object({
  NEXT_PUBLIC_PMTILES_URL: z.string().url()
});

const siteSchema = z.object({
  NEXT_PUBLIC_SITE_URL: z.string().url()
});

const serverSchema = z.object({
  NEXT_PUBLIC_SUPABASE_URL: z.string().url(),
  SUPABASE_SERVICE_ROLE_KEY: z.string().min(20)
});

export type DatabaseEnv = z.infer<typeof databaseSchema>;
export type TilesEnv = z.infer<typeof tilesSchema>;
export type SiteEnv = z.infer<typeof siteSchema>;
export type ServerEnv = z.infer<typeof serverSchema>;

function fail(label: string, error: z.ZodError): never {
  const keys = error.issues.map((i) => i.path.join(".")).join(", ");
  throw new Error("Invalid environment for " + label + ": missing or invalid " + keys);
}

/**
 * The database configuration.
 *
 * This is the only configuration a database backed route needs, so it is the
 * only configuration it insists on.
 */
export function parseDatabaseEnv(raw: Record<string, string | undefined>): DatabaseEnv {
  const result = databaseSchema.safeParse(raw);
  if (!result.success) fail("database", result.error);
  return result.data;
}

/**
 * The server configuration.
 *
 * The service role key stays here, on the server, and is never read by
 * anything that runs in the browser.
 */
export function parseServerEnv(raw: Record<string, string | undefined>): ServerEnv {
  const result = serverSchema.safeParse(raw);
  if (!result.success) fail("server", result.error);
  return result.data;
}

/**
 * The map tiles host.
 *
 * Read where the map is, not where the database is. The map is allowed to
 * fail on its own: a missing tiles host means no basemap, and the listings
 * still have to work.
 */
export function readTilesEnv(raw: Record<string, string | undefined>): { ok: true; env: TilesEnv } | { ok: false; error: string } {
  const result = tilesSchema.safeParse(raw);
  if (result.success) return { ok: true, env: result.data };
  return { ok: false, error: "The map tiles host is missing or is not a url" };
}

/**
 * The site address.
 *
 * Read where the link is built, which is the claim link the operator sends
 * over WhatsApp. A missing site address is not a reason to send a broken
 * link, so the caller is told.
 */
export function readSiteEnv(raw: Record<string, string | undefined>): { ok: true; env: SiteEnv } | { ok: false; error: string } {
  const result = siteSchema.safeParse(raw);
  if (result.success) return { ok: true, env: result.data };
  return { ok: false, error: "The site address is missing or is not a url" };
}
