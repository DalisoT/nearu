import type { SupabaseClient } from "@supabase/supabase-js";
import { isOpenAt } from "../hours";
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

export interface PlaceFilters {
  categories: CategoryId[];
  priceBands: PriceBandId[];
  openNow: boolean;
  attributes: string[];
}

export function applyPlaceFilters(places: NearbyPlace[], filters: PlaceFilters): NearbyPlace[] {
  return places.filter((place) => {
    if (filters.categories.length > 0 && !filters.categories.includes(place.category)) return false;
    if (!priceMatchesSelection(place.price_min, place.price_max, filters.priceBands)) return false;
    if (filters.openNow && isOpenAt(place.hours, new Date()) === false) return false;
    for (const attribute of filters.attributes) {
      if (place.attributes[attribute] !== true) return false;
    }
    return true;
  });
}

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
    p_limit: options.limit ?? 400
  });
  if (error) throw new Error("nearby_places failed: " + error.message);
  return (data ?? []) as NearbyPlace[];
}

export async function getPlaceBySlug(client: SupabaseClient, slug: string) {
  const { data, error } = await client.from("places").select("*").eq("slug", slug).maybeSingle();
  if (error) throw new Error("getPlaceBySlug failed: " + error.message);
  return data;
}

export async function getPlaceById(client: SupabaseClient, id: string) {
  const { data, error } = await client.from("places").select("*").eq("id", id).maybeSingle();
  if (error) throw new Error("getPlaceById failed: " + error.message);
  return data;
}

export async function insertPlace(client: SupabaseClient, place: Record<string, unknown>) {
  const { data, error } = await client.from("places").insert(place).select().single();
  if (error) throw new Error("insertPlace failed: " + error.message);
  return data;
}

export async function updatePlace(client: SupabaseClient, id: string, patch: Record<string, unknown>) {
  const { data, error } = await client
    .from("places")
    .update({ ...patch, updated_at: new Date().toISOString() })
    .eq("id", id)
    .select()
    .single();
  if (error) throw new Error("updatePlace failed: " + error.message);
  return data;
}

export async function setPlaceClaimToken(client: SupabaseClient, id: string, hash: string) {
  return updatePlace(client, id, { claim_token_hash: hash });
}

export async function markPlaceClaimed(client: SupabaseClient, id: string) {
  return updatePlace(client, id, { owner_claimed: true, claimed_at: new Date().toISOString() });
}
