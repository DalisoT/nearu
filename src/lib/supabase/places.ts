import type { SupabaseClient } from "@supabase/supabase-js";
import { isOpenAt, normaliseWeekHours } from "../hours";
import { priceMatchesSelection } from "../price";
import type { CategoryId, PriceBandId } from "../catalog";

export interface NearbyPlace {
  id: string;
  slug: string;
  name: string;
  tagline: string | null;
  category: CategoryId;
  lat: number;
  lng: number;
  price_band: PriceBandId;
  price_min: number | null;
  price_max: number | null;
  price_unit: string | null;
  price_note: string | null;
  area: string | null;
  landmark: string | null;
  owner_claimed: boolean;
  hours: Record<string, { open: string; close: string }>;
  attributes: Record<string, boolean>;
  distance_m: number;
}

/**
 * A place row as it comes back from the database.
 *
 * The column list is a runtime string, so the row type is written out here
 * rather than inferred. It has to match PLACE_COLUMNS.
 */
export interface PlaceRow {
  id: string;
  slug: string;
  category: CategoryId;
  name: string;
  tagline: string | null;
  description: string | null;
  lat: number;
  lng: number;
  accuracy_m: number | null;
  area: string | null;
  landmark: string | null;
  address_text: string | null;
  phone: string | null;
  whatsapp: string | null;
  price_band: PriceBandId;
  price_min: number | null;
  price_max: number | null;
  price_note: string | null;
  price_unit: string | null;
  hours: Record<string, { open: string; close: string }>;
  attributes: Record<string, boolean>;
  details: Record<string, unknown>;
  owner_claimed: boolean;
  claimed_at: string | null;
  status: string;
  published_at: string | null;
  created_at: string;
  updated_at: string;
}

export interface PlaceFilters {
  categories: CategoryId[];
  priceBands: PriceBandId[];
  openNow: boolean;
  attributes: string[];
}

/**
 * The columns a place row may expose.
 *
 * The list is explicit on purpose. A select * would hand out the claim token
 * hash, and the anon key is allowed to read live places, so that hash would be
 * readable over an unauthenticated endpoint for every live listing. It is not
 * a takeover path - the hash is a SHA-256 of a 192 bit random token - but it
 * is a security relevant field that has no business in a public read.
 */
export const PLACE_COLUMNS = [
  "id",
  "slug",
  "category",
  "name",
  "tagline",
  "description",
  "lat",
  "lng",
  "accuracy_m",
  "area",
  "landmark",
  "address_text",
  "phone",
  "whatsapp",
  "price_band",
  "price_min",
  "price_max",
  "price_note",
  "price_unit",
  "hours",
  "attributes",
  "details",
  "owner_claimed",
  "claimed_at",
  "status",
  "published_at",
  "created_at",
  "updated_at"
].join(", ");

/**
 * Apply the filters a visitor has set.
 *
 * The clock comes in with the arguments so that a test can ask about a
 * particular moment instead of about whenever the suite happens to run.
 */
export function applyPlaceFilters(
  places: NearbyPlace[],
  filters: PlaceFilters,
  now: Date = new Date()
): NearbyPlace[] {
  return places.filter((place) => {
    if (filters.categories.length > 0 && !filters.categories.includes(place.category)) return false;
    if (!priceMatchesSelection(place.price_min, place.price_max, filters.priceBands)) return false;
    if (filters.openNow && isOpenAt(place.hours, now) === false) return false;
    for (const attribute of filters.attributes) {
      if (place.attributes[attribute] !== true) return false;
    }
    return true;
  });
}

/** The most places one query brings back. The database's default is the same number. */
export const NEARBY_PLACE_LIMIT = 400;

export async function listNearbyPlaces(
  client: SupabaseClient,
  options: { lat: number; lng: number; radiusM: number; categories?: string[]; query?: string; limit?: number }
): Promise<NearbyPlace[]> {
  const { data, error } = await client.rpc("nearby_places", {
    p_lat: options.lat,
    p_lng: options.lng,
    p_radius_m: options.radiusM,
    p_categories: options.categories && options.categories.length > 0 ? options.categories : null,
    p_query: options.query && options.query.length > 0 ? options.query : null,
    p_limit: options.limit ?? NEARBY_PLACE_LIMIT
  });
  if (error) throw new Error("nearby_places failed: " + error.message);
  return (data ?? []) as NearbyPlace[];
}

export async function getPlaceBySlug(client: SupabaseClient, slug: string): Promise<PlaceRow | null> {
  const { data, error } = await client.from("places").select(PLACE_COLUMNS).eq("slug", slug).maybeSingle();
  if (error) throw new Error("getPlaceBySlug failed: " + error.message);
  return (data as unknown as PlaceRow | null) ?? null;
}

export async function getPlaceById(client: SupabaseClient, id: string): Promise<PlaceRow | null> {
  const { data, error } = await client.from("places").select(PLACE_COLUMNS).eq("id", id).maybeSingle();
  if (error) throw new Error("getPlaceById failed: " + error.message);
  return (data as unknown as PlaceRow | null) ?? null;
}

/**
 * The same row, plus the claim token hash.
 *
 * Only ever called with the service role client, and only by the claim flow,
 * which needs the hash to confirm the token a second time before it spends it.
 */
export async function getPlaceByIdForAdmin(
  client: SupabaseClient,
  id: string
): Promise<(PlaceRow & { claim_token_hash: string | null }) | null> {
  const { data, error } = await client
    .from("places")
    .select(PLACE_COLUMNS + ", claim_token_hash")
    .eq("id", id)
    .maybeSingle();
  if (error) throw new Error("getPlaceByIdForAdmin failed: " + error.message);
  return (data as unknown as (PlaceRow & { claim_token_hash: string | null }) | null) ?? null;
}

export async function insertPlace(client: SupabaseClient, place: Record<string, unknown>): Promise<PlaceRow> {
  // The hours are checked here as well, so no write path can store a week
  // that the open now filter cannot read.
  const hours = normaliseWeekHours(place.hours ?? {});
  if (!hours) throw new Error("insertPlace failed: the opening hours could not be read");
  const { data, error } = await client
    .from("places")
    .insert({ ...place, hours })
    .select(PLACE_COLUMNS)
    .single();
  if (error) throw new Error("insertPlace failed: " + error.message);
  return data as unknown as PlaceRow;
}

export async function updatePlace(
  client: SupabaseClient,
  id: string,
  patch: Record<string, unknown>
): Promise<PlaceRow> {
  const { data, error } = await client
    .from("places")
    .update({ ...patch, updated_at: new Date().toISOString() })
    .eq("id", id)
    .select(PLACE_COLUMNS)
    .single();
  if (error) throw new Error("updatePlace failed: " + error.message);
  return data as unknown as PlaceRow;
}

export async function setPlaceClaimToken(client: SupabaseClient, id: string, hash: string) {
  return updatePlace(client, id, { claim_token_hash: hash });
}

export async function markPlaceClaimed(client: SupabaseClient, id: string) {
  return updatePlace(client, id, { owner_claimed: true, claimed_at: new Date().toISOString() });
}
