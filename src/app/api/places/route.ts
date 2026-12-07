import { NextResponse } from "next/server";
import { LUSAKA_CENTER, MAX_RADIUS_M } from "../../../lib/geo";
import { CATEGORIES, PRICE_BANDS, type CategoryId, type PriceBandId } from "../../../lib/catalog";
import { applyPlaceFilters, listNearbyPlaces } from "../../../lib/supabase/places";
import { createPublicClient } from "../../../lib/supabase/public";

const categoryIds = new Set<string>(CATEGORIES.map((c) => c.id));
const priceBandIds = new Set<string>(PRICE_BANDS.map((b) => b.id));

export interface PlaceParams {
  lat: number;
  lng: number;
  radiusM: number;
  categories: CategoryId[];
  priceBands: PriceBandId[];
  attributes: string[];
  openNow: boolean;
  query?: string;
}

export function parsePlaceParams(search: URLSearchParams): PlaceParams {
  const rawLat = Number(search.get("lat"));
  const rawLng = Number(search.get("lng"));
  const lat = Number.isFinite(rawLat) && rawLat >= -18.6 && rawLat <= -8 ? rawLat : LUSAKA_CENTER.lat;
  const lng = Number.isFinite(rawLng) && rawLng >= 21.9 && rawLng <= 34.1 ? rawLng : LUSAKA_CENTER.lng;
  const rawRadius = Number(search.get("radius"));
  const radiusM = Number.isFinite(rawRadius) && rawRadius > 0 ? Math.min(rawRadius, MAX_RADIUS_M) : 5000;

  const categories = (search.get("categories") ?? "")
    .split(",")
    .map((value) => value.trim())
    .filter((value) => categoryIds.has(value)) as CategoryId[];

  const priceBands = (search.get("price") ?? "")
    .split(",")
    .map((value) => value.trim())
    .filter((value) => priceBandIds.has(value)) as PriceBandId[];

  const attributes = (search.get("attributes") ?? "")
    .split(",")
    .map((value) => value.trim())
    .filter((value) => value.length > 0);

  const query = search.get("q")?.trim();

  return {
    lat,
    lng,
    radiusM,
    categories,
    priceBands,
    attributes,
    openNow: search.get("openNow") === "true",
    query: query && query.length > 0 ? query : undefined
  };
}

export async function GET(request: Request) {
  const search = new URL(request.url).searchParams;
  const params = parsePlaceParams(search);
  try {
    const client = createPublicClient();
    const places = await listNearbyPlaces(client, {
      lat: params.lat,
      lng: params.lng,
      radiusM: params.radiusM,
      categories: params.categories,
      query: params.query
    });
    const filtered = applyPlaceFilters(places, {
      categories: params.categories,
      priceBands: params.priceBands,
      openNow: params.openNow,
      attributes: params.attributes
    });
    return NextResponse.json({ places: filtered, count: filtered.length });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Unknown error";
    return NextResponse.json({ error: message, places: [], count: 0 }, { status: 500 });
  }
}
