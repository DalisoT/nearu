import { createHmac } from "node:crypto";
import { isUuid } from "./reports";

export const MIN_RATING = 1;
export const MAX_RATING = 5;
export const MAX_REVIEW_BODY = 600;
export const MAX_REVIEW_AUTHOR = 40;
export const MAX_OWNER_REPLY = 500;

/** A review that has been read and found fit to keep. */
export interface CleanReview {
  placeId: string;
  rating: number;
  body: string | null;
  author: string | null;
}

export type ReviewValidation =
  | { ok: true; value: CleanReview }
  | { ok: false; error: string };

/**
 * Read a review that a visitor has sent.
 *
 * The rating has to be a number from one to five, because a rating that is
 * a string or a half is a rating nobody can average. The line and the name
 * are cut to what a listing card can carry.
 */
export function validateReview(input: unknown): ReviewValidation {
  const raw = (input ?? {}) as Record<string, unknown>;

  const placeId = typeof raw.placeId === "string" ? raw.placeId.trim() : "";
  if (!isUuid(placeId)) return { ok: false, error: "That listing could not be found" };

  const rating = raw.rating;
  if (
    typeof rating !== "number" ||
    !Number.isInteger(rating) ||
    rating < MIN_RATING ||
    rating > MAX_RATING
  ) {
    return { ok: false, error: "Give the place a rating from one to five" };
  }

  const text = typeof raw.body === "string" ? raw.body.trim() : "";
  const name = typeof raw.author === "string" ? raw.author.trim() : "";

  return {
    ok: true,
    value: {
      placeId,
      rating,
      body: text === "" ? null : cut(text, MAX_REVIEW_BODY),
      author: name === "" ? null : cut(name, MAX_REVIEW_AUTHOR)
    }
  };
}

/**
 * Cut a piece of text to a length without splitting a character in half.
 *
 * The length is in characters, not in bytes, so a piece of text that ends in
 * an emoji keeps the emoji.
 */
function cut(value: string, length: number): string {
  return Array.from(value).slice(0, length).join("");
}

/**
 * The key that says a review belongs to this connection on this place.
 *
 * The address is never stored and the key cannot be walked back to it. The
 * secret is the one the worker already holds, and the prefix keeps it away
 * from every other use of that key.
 */
export function reviewAuthorKey(address: string, placeId: string, secret: string): string {
  // A missing secret would make the key a plain hash of the address, and
  // the addresses of the world are a small space to search. The worker holds
  // one secret and it has to be there.
  if (!secret) throw new Error("Missing review secret");
  return createHmac("sha256", secret)
    .update("nearu-review-v1:" + address + ":" + placeId, "utf8")
    .digest("hex");
}

/**
 * The rating a place shows, to one decimal place.
 *
 * A place with no reviews has no rating, and null says that where zero
 * would say the place is the worst thing anyone has been to.
 */
export function ratingAverage(sum: number, count: number): number | null {
  if (!Number.isFinite(sum) || !Number.isFinite(count) || count <= 0) return null;
  return Math.round((sum / count) * 10) / 10;
}
