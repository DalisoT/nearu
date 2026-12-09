/**
 * Owner claim flow.
 *
 * The raw token only ever exists in the link the owner receives. The database
 * stores its SHA-256 hash, so a leaked dump cannot be replayed, and the hash is
 * cleared the moment the claim succeeds, so the link is single use.
 *
 * Both callers of this module - the claim page's server action and
 * POST /api/claim - go through applyClaim, so there is one implementation of
 * the rules and no self-fetch.
 *
 * What an owner may change is exactly what the spec promises: the opening
 * hours, the price, the landmark line and the details. The name and the
 * contact number are not editable here. The claim link travels over WhatsApp,
 * so the token circulates, and a token holder must not be able to rename a
 * listing or repoint its WhatsApp button at another number.
 */

import { CATEGORIES, PRICE_UNITS, type CategoryId } from "./catalog";
import { hashClaimToken, verifyClaimToken } from "./claim-token";
import { bandForRange } from "./price";
import { ZAMBIA_BBOX, isInsideBbox } from "./geo";
import { readWeekHours, type HoursProblem, type WeekHours } from "./hours";
import { createAdminClient } from "./supabase/admin";
import { getPlaceByIdForAdmin, updatePlace } from "./supabase/places";
import type { ClaimNotice } from "./claim-notices";

export const INVALID_CLAIM_LINK = "This link is no longer valid";

/**
 * How much free text a claim may put on a listing.
 *
 * The landmark is one line on a listing card, so it is short. The details are
 * a paragraph. A claim link travels over WhatsApp, so the token circulates and
 * whoever holds it is not always the owner, which makes the text that comes
 * back with it untrusted. Without a cap, one request could put megabytes of
 * text into the description of a live listing.
 */
export const MAX_LANDMARK_LENGTH = 120;
export const MAX_DETAILS_LENGTH = 500;

export interface ClaimPayload {
  token: string;
  landmark?: string | null;
  details?: string | null;
  priceMin?: number | null;
  priceMax?: number | null;
  priceUnit?: string | null;
  /** The pin the owner put on the map themselves. */
  lat?: number | null;
  lng?: number | null;
  /** The category the owner says the place is. */
  category?: string | null;
  /**
   * The week of hours the owner sent.
   *
   * It is typed as unknown on purpose. The claim form posts a JSON string and
   * the API posts an object, and both are checked by normaliseWeekHours
   * before anything is written.
   */
  hours?: unknown;
}

export type ClaimErrorCode = "invalid_token" | "invalid_input" | "server_error";

export type ClaimResult =
  | { ok: true; slug: string; notices: ClaimNotice[] }
  | { ok: false; error: string; code: ClaimErrorCode };

export interface ClaimablePlace {
  id: string;
  name: string;
  slug: string;
  status: string;
  category: CategoryId;
  landmark: string | null;
  description: string | null;
  lat: number;
  lng: number;
  price_min: number | null;
  price_max: number | null;
  price_unit: string | null;
  hours: WeekHours;
}

/**
 * Find the place a claim token unlocks.
 *
 * The lookup matches on the stored hash, then the match is confirmed with the
 * constant time check. A stored hash that is malformed is rejected, never
 * thrown on.
 */
export async function findPlaceByClaimToken(token: string): Promise<ClaimablePlace | null> {
  const admin = createAdminClient();
  const { data, error } = await admin
    .from("places")
    .select(
      "id, name, slug, status, category, landmark, description, lat, lng, price_min, price_max, price_unit, hours, claim_token_hash"
    )
    .eq("claim_token_hash", hashClaimToken(token));
  if (error) throw new Error("Claim lookup failed: " + error.message);
  const rows = (data ?? []) as Array<ClaimablePlace & { claim_token_hash: string | null }>;
  const place = rows[0];
  if (!place) return null;
  if (!verifyClaimToken(token, place.claim_token_hash ?? "")) return null;
  return place;
}

export type ClaimPatchResult =
  | { ok: true; patch: Record<string, unknown>; notices: ClaimNotice[] }
  | { ok: false; code: ClaimErrorCode; error: string };

/**
 * Work out what an owner edit changes.
 *
 * This is pure on purpose: the rules about which fields an owner may touch,
 * what a valid week of hours looks like and where the pin may sit are all
 * decided here, so they can be tested without a database.
 */
export function buildClaimPatch(payload: ClaimPayload, current: ClaimablePlace): ClaimPatchResult {
  const hours = resolveHours(payload.hours, current.hours);
  if (!hours.ok) {
    return {
      ok: false,
      code: "invalid_input",
      error: hours.error
    };
  }

  const price = normalisePrices(
    payload.priceMin,
    payload.priceMax,
    current.price_min ?? null,
    current.price_max ?? null
  );

  // The owner may put the pin on their own gate and say what kind of place
  // it is. A pin outside the country is refused, because a listing that is
  // not in Zambia cannot be on a map of Zambia, and a category that is not
  // one of ours is refused, because the filter has to know what to look for.
  const ownerPin = readOwnerPin(payload);
  const ownerCategory = readOwnerCategory(payload);

  const notices: ClaimNotice[] = [];

  // The pin never moves because of a claim. The owner is not moving it and
  // the operator is not either, so a listing that sits outside Greater
  // Lusaka keeps the pin it has. Putting it back on the edge of the box
  // would move a business to a place nobody chose, and the owner would be
  // told their listing changed when it did not.
  // The pin is only left where it was if the owner did not move it. A pin
  // they put on the gate themselves is the answer, not a problem.
  if (!ownerPin && !isInsideBbox({ lat: current.lat, lng: current.lng }, ZAMBIA_BBOX)) {
    notices.push({ code: "pin_outside_map" });
  }

  // A day of hours that could not be read is left out of the week. The
  // other days are kept. The owner is told which day was left out, so a
  // missing Monday is not a mystery.
  if (hours.problems.length > 0) {
    notices.push({ code: "hours_left_out", days: hours.problems.map((problem) => problem.day) });
  }

  return {
    ok: true,
    notices,
    patch: {
      ...(ownerPin ? { lat: ownerPin.lat, lng: ownerPin.lng } : {}),
      ...(ownerCategory ? { category: ownerCategory } : {}),
      landmark:
        typeof payload.landmark === "string" ? capText(payload.landmark, MAX_LANDMARK_LENGTH) : current.landmark,
      description:
        typeof payload.details === "string" ? capText(payload.details, MAX_DETAILS_LENGTH) : current.description,
      price_min: price.min,
      price_max: price.max,
      price_band: bandForRange(price.min, price.max),
      price_unit: normalisePriceUnit(payload.priceUnit, current.price_unit ?? null),
      hours: hours.hours,
      owner_claimed: true,
      claimed_at: new Date().toISOString(),
      claim_token_hash: null
    }
  };
}

/**
 * Hours are read before they are stored.
 *
 * An owner is not an operator. They type one time and forget the other, and
 * one half filled day must not throw away the other six, so a day that
 * cannot be read is treated as a day that is not set and the days that can
 * be read are kept. The days that were left out are reported back so the
 * owner can be told which one it was.
 *
 * When nothing usable is left there is nothing to save, and the owner is
 * told exactly what was wrong.
 */
function resolveHours(
  value: unknown,
  current: WeekHours
): { ok: true; hours: WeekHours; problems: HoursProblem[] } | { ok: false; error: string } {
  if (value === undefined || value === null || (typeof value === "string" && value.trim() === "")) {
    const reading = readWeekHours(current);
    return { ok: true, hours: reading ? reading.hours : {}, problems: [] };
  }
  const candidate = typeof value === "string" ? parseJson(value) : value;
  const reading = readWeekHours(candidate);
  if (!reading) {
    return {
      ok: false,
      error: "Those opening hours could not be read. Pick a preset or type the hours again."
    };
  }
  if (reading.problems.length > 0 && Object.keys(reading.hours).length === 0) {
    return {
      ok: false,
      error:
        "We could not read the opening hours: " +
        reading.problems.map((problem) => problem.reason).join("; ") +
        ". Pick a preset or type the hours again."
    };
  }
  return { ok: true, hours: reading.hours, problems: reading.problems };
}

/**
 * The claim form posts the week as a JSON string. A string that is not JSON
 * is not a week of hours, and is refused like any other malformed value.
 */
function parseJson(value: string): unknown {
  try {
    return JSON.parse(value);
  } catch {
    return undefined;
  }
}

/**
 * Apply an owner edit to the place behind a claim token.
 *
 * On success the place is marked owner claimed and the stored token hash is
 * cleared, so the link cannot be used a second time.
 */
export async function applyClaim(payload: ClaimPayload): Promise<ClaimResult> {
  const token = typeof payload.token === "string" ? payload.token.trim() : "";
  if (!token) return { ok: false, code: "invalid_input", error: "Missing token" };

  try {
    const admin = createAdminClient();
    const place = await findPlaceByClaimToken(token);
    if (!place) return { ok: false, code: "invalid_token", error: INVALID_CLAIM_LINK };

    const current = await getPlaceByIdForAdmin(admin, place.id);
    if (!current) return { ok: false, code: "invalid_token", error: INVALID_CLAIM_LINK };
    if (!verifyClaimToken(token, current.claim_token_hash ?? "")) {
      return { ok: false, code: "invalid_token", error: INVALID_CLAIM_LINK };
    }

    const built = buildClaimPatch(payload, {
      id: current.id,
      name: current.name,
      slug: current.slug,
      status: current.status,
      category: current.category,
      landmark: current.landmark,
      description: current.description,
      lat: current.lat,
      lng: current.lng,
      price_min: current.price_min,
      price_max: current.price_max,
      price_unit: current.price_unit,
      hours: current.hours
    });
    if (!built.ok) {
      return { ok: false, code: built.code, error: built.error };
    }

    await updatePlace(admin, place.id, built.patch);

    // The claim itself is done and the token is spent. The audit row is a
    // record of that, not part of the security model, so a failure to write it
    // is logged rather than reported back as a failed claim.
    const { error: auditError } = await admin.from("claims").insert({
      place_id: place.id,
      method: "token",
      evidence: hashClaimToken(token).slice(0, 8)
    });
    if (auditError) {
      console.error("Claim saved but the claims row could not be written: " + auditError.message);
    }

    return { ok: true, slug: current.slug, notices: built.notices };
  } catch (error) {
    const message = error instanceof Error ? error.message : "Unknown error";
    return { ok: false, code: "server_error", error: message };
  }
}

/**
 * Free text from the claim is trimmed and cut to the length the listing can
 * carry. An owner who types nothing but spaces has said nothing, and that
 * clears the line instead of storing the spaces.
 */
function capText(value: string, max: number): string {
  const trimmed = value.trim();
  return trimmed.length > max ? trimmed.slice(0, max) : trimmed;
}

/**
 * The pin the owner put on the map, if they put one.
 *
 * A pin outside Zambia is refused rather than moved. The owner knows where
 * their gate is, and the country is the edge of the map.
 */
function readOwnerPin(payload: ClaimPayload): { lat: number; lng: number } | null {
  const lat = typeof payload.lat === "number" ? payload.lat : Number.NaN;
  const lng = typeof payload.lng === "number" ? payload.lng : Number.NaN;
  if (!Number.isFinite(lat) || !Number.isFinite(lng)) return null;
  if (lat < ZAMBIA_BBOX.minLat || lat > ZAMBIA_BBOX.maxLat) return null;
  if (lng < ZAMBIA_BBOX.minLng || lng > ZAMBIA_BBOX.maxLng) return null;
  return { lat, lng };
}

/**
 * The category the owner says the place is, if it is one of ours.
 */
function readOwnerCategory(payload: ClaimPayload): CategoryId | null {
  const value = typeof payload.category === "string" ? payload.category.trim() : "";
  if (value === "") return null;
  const found = CATEGORIES.find((category) => category.id === value);
  return found ? found.id : null;
}

/**
 * Prices are stored as integers. A missing value clears the price, an
 * unusable value keeps the price the listing already had.
 */
function normalisePrice(value: number | null | undefined, fallback: number | null): number | null {
  if (value === undefined) return fallback;
  if (value === null) return null;
  if (!Number.isFinite(value) || value < 0) return fallback;
  return Math.round(value);
}

function normalisePrices(
  min: number | null | undefined,
  max: number | null | undefined,
  currentMin: number | null,
  currentMax: number | null
): { min: number | null; max: number | null } {
  const lo = normalisePrice(min, currentMin);
  const hi = normalisePrice(max, currentMax);
  if (lo !== null && hi !== null && lo > hi) return { min: hi, max: lo };
  return { min: lo, max: hi };
}

/**
 * The price unit column is an enum, so an owner may type either the stored id
 * or the label shown to them. Anything else keeps the unit already listed.
 */
function normalisePriceUnit(value: string | null | undefined, fallback: string | null): string | null {
  if (value === undefined) return fallback;
  if (value === null) return null;
  const trimmed = value.trim().toLowerCase();
  if (trimmed === "") return null;
  const byId = PRICE_UNITS.find((unit) => unit.id === trimmed);
  if (byId) return byId.id;
  const byLabel = PRICE_UNITS.find((unit) => unit.label.toLowerCase() === trimmed);
  if (byLabel) return byLabel.id;
  return fallback;
}
