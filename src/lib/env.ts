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

/**
 * The offline pack, which is a smaller archive than the one the map reads.
 *
 * The country is far too big to keep on a phone, so the copy that is saved
 * is the city. It is a separate file from the map source, so the map can
 * show the whole country and the offline copy stays small.
 */
const offlineTilesSchema = z.object({
  NEXT_PUBLIC_OFFLINE_PMTILES_URL: z.string().url()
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
export type OfflineTilesEnv = z.infer<typeof offlineTilesSchema>;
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
 * The WhatsApp number the owner messages.
 *
 * It is the number without the plus and without the country code in front,
 * because that is the form a WhatsApp link takes.
 */
const whatsappSchema = z.object({
  NEXT_PUBLIC_NEARU_WHATSAPP: z.string().regex(/^\d{9,15}$/)
});

export type WhatsAppEnv = z.infer<typeof whatsappSchema>;

export function readWhatsAppEnv(
  raw: Record<string, string | undefined>
): { ok: true; env: WhatsAppEnv } | { ok: false; error: string } {
  const result = whatsappSchema.safeParse(raw);
  if (result.success) return { ok: true, env: result.data };
  return { ok: false, error: "The WhatsApp number is missing or is not a number" };
}

/**
 * The map tiles host, as a plain string.
 *
 * The host is a build time public env var and it is not set in every
 * environment, so the read has to survive an undefined process in the
 * browser. A missing tiles host means no basemap. It must not mean no
 * listings.
 *
 * The scheme stays. The pmtiles protocol takes the part after pmtiles://
 * as the archive url and fetches it directly, so a url with no scheme is
 * read as relative to the page and the tiles never load.
 */
export function readTilesHost(raw: Record<string, string | undefined>): string {
  const result = tilesSchema.safeParse(raw);
  if (!result.success) return "";
  return result.data.NEXT_PUBLIC_PMTILES_URL.trim().replace(/\/+$/, "");
}

/**
 * The offline pack host.
 *
 * Read separately from the map host, because they are two different files.
 */
export function readOfflineTilesEnv(
  raw: Record<string, string | undefined>
): { ok: true; env: OfflineTilesEnv } | { ok: false; error: string } {
  const result = offlineTilesSchema.safeParse(raw);
  if (result.success) return { ok: true, env: result.data };
  return { ok: false, error: "The offline map host is missing or is not a url" };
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
