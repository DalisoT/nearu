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
 */

import { PRICE_UNITS } from "./catalog";
import { hashClaimToken, verifyClaimToken } from "./claim-token";
import { bandForRange } from "./price";
import type { WeekHours } from "./hours";
import { createAdminClient } from "./supabase/admin";
import { getPlaceById, updatePlace } from "./supabase/places";

export const INVALID_CLAIM_LINK = "This link is no longer valid";

export interface ClaimPayload {
  token: string;
  name?: string | null;
  landmark?: string | null;
  phone?: string | null;
  priceMin?: number | null;
  priceMax?: number | null;
  priceUnit?: string | null;
  hours?: WeekHours | null;
}

export type ClaimErrorCode = "invalid_token" | "invalid_input" | "server_error";

export type ClaimResult =
  | { ok: true; slug: string }
  | { ok: false; error: string; code: ClaimErrorCode };

export interface ClaimablePlace {
  id: string;
  name: string;
  slug: string;
  status: string;
  landmark: string | null;
  phone: string | null;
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
    .select("id, name, slug, status, landmark, phone, price_min, price_max, price_unit, hours, claim_token_hash")
    .eq("claim_token_hash", hashClaimToken(token));
  if (error) throw new Error("Claim lookup failed: " + error.message);
  const rows = (data ?? []) as Array<ClaimablePlace & { claim_token_hash: string | null }>;
  const place = rows[0];
  if (!place) return null;
  if (!verifyClaimToken(token, place.claim_token_hash ?? "")) return null;
  return place;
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

    const current = await getPlaceById(admin, place.id);
    if (!current) return { ok: false, code: "invalid_token", error: INVALID_CLAIM_LINK };
    if (!verifyClaimToken(token, current.claim_token_hash ?? "")) {
      return { ok: false, code: "invalid_token", error: INVALID_CLAIM_LINK };
    }

    const price = normalisePrices(
      payload.priceMin,
      payload.priceMax,
      current.price_min ?? null,
      current.price_max ?? null
    );
    const phone = cleanPhone(payload.phone);

    await updatePlace(admin, place.id, {
      name: typeof payload.name === "string" && payload.name.trim().length > 1 ? payload.name.trim() : current.name,
      landmark: typeof payload.landmark === "string" ? payload.landmark : current.landmark,
      phone: phone ?? current.phone,
      whatsapp: phone ?? current.whatsapp,
      price_min: price.min,
      price_max: price.max,
      price_band: bandForRange(price.min, price.max),
      price_unit: normalisePriceUnit(payload.priceUnit, current.price_unit ?? null),
      hours: payload.hours && typeof payload.hours === "object" ? payload.hours : current.hours,
      owner_claimed: true,
      claimed_at: new Date().toISOString(),
      claim_token_hash: null
    });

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

    return { ok: true, slug: current.slug };
  } catch (error) {
    const message = error instanceof Error ? error.message : "Unknown error";
    return { ok: false, code: "server_error", error: message };
  }
}

function cleanPhone(value: string | null | undefined): string | null {
  if (typeof value !== "string") return null;
  const trimmed = value.trim();
  return trimmed.length > 0 ? trimmed : null;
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
