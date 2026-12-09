export interface LatLng {
  lat: number;
  lng: number;
}

export interface BBox {
  minLat: number;
  maxLat: number;
  minLng: number;
  maxLng: number;
}

export const LUSAKA_CENTER: LatLng = { lat: -15.3875, lng: 28.3228 };

export const LUSAKA_BBOX: BBox = {
  minLat: -15.75,
  maxLat: -15.15,
  minLng: 28.05,
  maxLng: 28.8
};

/**
 * The whole country.
 *
 * Lusaka is where the listings are, so the map opens there and the radius
 * slider starts small. A listing can still sit anywhere in Zambia, so the
 * box that decides whether a pin belongs on the map is the country and not
 * the city.
 */
export const ZAMBIA_BBOX: BBox = {
  minLat: -18.6,
  maxLat: -8,
  minLng: 21.9,
  maxLng: 34.1
};

/**
 * The middle of the country, used when a place is asked for without a
 * coordinate of its own.
 */
export const ZAMBIA_CENTER: LatLng = { lat: -13.5, lng: 28 };

/**
 * How far a search may reach.
 *
 * Fifty kilometres covered a city. A province needs three hundred, and the
 * database clamps the same way so the two agree.
 */
export const MAX_RADIUS_M = 300000;

const EARTH_RADIUS_KM = 6371;

function toRadians(value: number): number {
  return (value * Math.PI) / 180;
}

export function haversineKm(a: LatLng, b: LatLng): number {
  const dLat = toRadians(b.lat - a.lat);
  const dLng = toRadians(b.lng - a.lng);
  const h =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(toRadians(a.lat)) * Math.cos(toRadians(b.lat)) * Math.sin(dLng / 2) * Math.sin(dLng / 2);
  return 2 * EARTH_RADIUS_KM * Math.asin(Math.min(1, Math.sqrt(h)));
}

/**
 * Whether a point sits inside the box.
 *
 * A point on the edge counts as inside. The map draws the edge of the area,
 * so a pin exactly on the edge is still on the map.
 */
export function isInsideBbox(point: LatLng, bbox: BBox): boolean {
  return (
    point.lat >= bbox.minLat &&
    point.lat <= bbox.maxLat &&
    point.lng >= bbox.minLng &&
    point.lng <= bbox.maxLng
  );
}

export function clampToBbox(point: LatLng, bbox: BBox): LatLng {
  return {
    lat: Math.min(Math.max(point.lat, bbox.minLat), bbox.maxLat),
    lng: Math.min(Math.max(point.lng, bbox.minLng), bbox.maxLng)
  };
}

export function lngToTileX(lng: number, zoom: number): number {
  const scale = Math.pow(2, zoom);
  return ((lng + 180) / 360) * scale;
}

export function latToTileY(lat: number, zoom: number): number {
  const scale = Math.pow(2, zoom);
  const clamped = Math.min(Math.max(lat, -85.05112878), 85.05112878);
  const rad = toRadians(clamped);
  return ((1 - Math.log(Math.tan(rad) + 1 / Math.cos(rad)) / Math.PI) / 2) * scale;
}

export function tileCountForBbox(bbox: BBox, zoom: number): number {
  const minX = Math.floor(lngToTileX(bbox.minLng, zoom));
  const maxX = Math.floor(lngToTileX(bbox.maxLng, zoom));
  const minY = Math.floor(latToTileY(bbox.maxLat, zoom));
  const maxY = Math.floor(latToTileY(bbox.minLat, zoom));
  return (maxX - minX + 1) * (maxY - minY + 1);
}

export function tileUrlsForBbox(
  bbox: BBox,
  minZoom: number,
  maxZoom: number,
  template: string
): string[] {
  const urls: string[] = [];
  for (let zoom = minZoom; zoom <= maxZoom; zoom++) {
    const minX = Math.floor(lngToTileX(bbox.minLng, zoom));
    const maxX = Math.floor(lngToTileX(bbox.maxLng, zoom));
    const minY = Math.floor(latToTileY(bbox.maxLat, zoom));
    const maxY = Math.floor(latToTileY(bbox.minLat, zoom));
    for (let x = minX; x <= maxX; x++) {
      for (let y = minY; y <= maxY; y++) {
        urls.push(
          template
            .replace("{z}", String(zoom))
            .replace("{x}", String(x))
            .replace("{y}", String(y))
        );
      }
    }
  }
  return urls;
}
