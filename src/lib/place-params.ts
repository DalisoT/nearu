import { LUSAKA_CENTER, MAX_RADIUS_M, ZAMBIA_BBOX } from "./geo";
import { CATEGORIES, PRICE_BANDS, type CategoryId, type PriceBandId } from "./catalog";

const categoryIds = new Set<string>(CATEGORIES.map((c) => c.id));
const priceBandIds = new Set<string>(PRICE_BANDS.map((b) => b.id));

/**
 * The place on the map that a link came back to.
 *
 * A link back from a listing carries the map the reader left. Nothing in
 * the link means no place at all, which is not the same as a place at zero,
 * zero: an absent value reads as a number when it is asked to be one, and
 * the map would sit in the Atlantic.
 */
export interface MapView {
  lat: number;
  lng: number;
  zoom: number | null;
}

export function parseMapView(search: URLSearchParams): MapView | null {
  const rawLat = search.get("lat");
  const rawLng = search.get("lng");
  if (rawLat === null || rawLng === null) return null;
  const lat = Number(rawLat);
  const lng = Number(rawLng);
  if (!Number.isFinite(lat) || !Number.isFinite(lng)) return null;
  if (lat < ZAMBIA_BBOX.minLat || lat > ZAMBIA_BBOX.maxLat) return null;
  if (lng < ZAMBIA_BBOX.minLng || lng > ZAMBIA_BBOX.maxLng) return null;
  const rawZoom = search.get("zoom");
  const zoom = rawZoom === null ? null : Number(rawZoom);
  return { lat, lng, zoom: zoom !== null && Number.isFinite(zoom) ? zoom : null };
}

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
  const lat = Number.isFinite(rawLat) && rawLat >= ZAMBIA_BBOX.minLat && rawLat <= ZAMBIA_BBOX.maxLat ? rawLat : LUSAKA_CENTER.lat;
  const lng = Number.isFinite(rawLng) && rawLng >= ZAMBIA_BBOX.minLng && rawLng <= ZAMBIA_BBOX.maxLng ? rawLng : LUSAKA_CENTER.lng;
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
