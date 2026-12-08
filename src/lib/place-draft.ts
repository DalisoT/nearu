/**
 * The row the admin publish tool writes.
 *
 * The rules live here, away from the server action, so they can be tested
 * without a database and so the action itself stays a thin wrapper.
 */

import { ATTRIBUTES } from "./catalog";
import { LUSAKA_BBOX, clampToBbox } from "./geo";
import { normaliseWeekHours, type WeekHours } from "./hours";
import { bandForRange } from "./price";

export interface PlacePayload {
  id?: string;
  name: string;
  category: string;
  lat: number;
  lng: number;
  area?: string;
  landmark?: string;
  phone?: string;
  whatsapp?: string;
  description?: string;
  priceMin?: number | null;
  priceMax?: number | null;
  priceUnit?: string | null;
  hours?: WeekHours;
  attributes?: Record<string, boolean>;
}

export interface PlaceDraftRow {
  name: string;
  category: string;
  lat: number;
  lng: number;
  area: string | null;
  landmark: string | null;
  phone: string | null;
  whatsapp: string | null;
  description: string | null;
  price_band: string;
  price_min: number | null;
  price_max: number | null;
  price_unit: string | null;
  hours: WeekHours;
  attributes: Record<string, boolean>;
}

export type PlaceDraftResult =
  | { ok: true; row: PlaceDraftRow; warning: string }
  | { ok: false; error: string };

const attributeIds = new Set<string>(ATTRIBUTES.map((attribute) => attribute.id));

/**
 * Build the row a draft is saved as.
 *
 * Two rules matter here. The pin is clamped to Greater Lusaka, because that is
 * the only place this product covers. And the hours are validated, because
 * hours that cannot be read break the open now filter for everybody nearby.
 */
export function buildPlaceDraftRow(payload: PlacePayload): PlaceDraftResult {
  const name = typeof payload.name === "string" ? payload.name.trim() : "";
  if (name.length < 2) {
    return { ok: false, error: "A name is required" };
  }
  if (typeof payload.lat !== "number" || !Number.isFinite(payload.lat)) {
    return { ok: false, error: "A pin is required" };
  }
  if (typeof payload.lng !== "number" || !Number.isFinite(payload.lng)) {
    return { ok: false, error: "A pin is required" };
  }

  const pin = clampToBbox({ lat: payload.lat, lng: payload.lng }, LUSAKA_BBOX);
  const moved =
    pin.lat !== payload.lat || pin.lng !== payload.lng;

  const hours = normaliseWeekHours(payload.hours ?? {});
  if (!hours) {
    return { ok: false, error: "Those opening hours could not be read" };
  }

  const attributes: Record<string, boolean> = {};
  for (const [key, value] of Object.entries(payload.attributes ?? {})) {
    if (!attributeIds.has(key)) continue;
    if (value) attributes[key] = true;
  }

  const priceMin = typeof payload.priceMin === "number" && Number.isFinite(payload.priceMin) ? Math.round(payload.priceMin) : null;
  const priceMax = typeof payload.priceMax === "number" && Number.isFinite(payload.priceMax) ? Math.round(payload.priceMax) : null;

  return {
    ok: true,
    warning: moved
      ? "That pin was outside Greater Lusaka, so it was moved to the edge of the map area."
      : "",
    row: {
      name,
      category: payload.category,
      lat: pin.lat,
      lng: pin.lng,
      area: payload.area ?? null,
      landmark: payload.landmark ?? null,
      phone: payload.phone ?? null,
      whatsapp: payload.whatsapp ?? null,
      description: payload.description ?? null,
      price_band: bandForRange(priceMin, priceMax),
      price_min: priceMin,
      price_max: priceMax,
      price_unit: payload.priceUnit ?? null,
      hours,
      attributes
    }
  };
}
