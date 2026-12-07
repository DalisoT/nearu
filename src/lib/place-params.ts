import { LUSAKA_CENTER, MAX_RADIUS_M } from "./geo";
import { CATEGORIES, PRICE_BANDS, type CategoryId, type PriceBandId } from "./catalog";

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

/**
 * Parse and validate the query string of the nearby search.
 *
 * Every value here arrives from a browser, so nothing is trusted. A
 * coordinate outside Zambia falls back to the Lusaka centre, the radius is
 * clamped, and unknown category and price band ids are dropped rather than
 * passed through to the database.
 */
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
