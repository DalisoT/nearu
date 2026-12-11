import { describe, expect, it } from "vitest";
import {
  MAX_REVIEW_AUTHOR,
  MAX_REVIEW_BODY,
  ratingAverage,
  reviewAuthorKey,
  validateReview
} from "../../src/lib/reviews";

const placeId = "38d706bf-da45-41ad-9a7d-e5edbf4cc827";

describe("validateReview", () => {
  it("takes a rating and the line that goes with it", () => {
    const result = validateReview({ placeId, rating: 4, body: " Good food ", author: " Ada " });
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.value).toEqual({ placeId, rating: 4, body: "Good food", author: "Ada" });
  });

  it("refuses a rating that is not a number from one to five", () => {
    expect(validateReview({ placeId, rating: 0 }).ok).toBe(false);
    expect(validateReview({ placeId, rating: 6 }).ok).toBe(false);
    expect(validateReview({ placeId, rating: 4.5 }).ok).toBe(false);
    expect(validateReview({ placeId, rating: "4" }).ok).toBe(false);
    expect(validateReview({ placeId, rating: undefined }).ok).toBe(false);
  });

  it("refuses a listing that is not a listing", () => {
    expect(validateReview({ placeId: "nope", rating: 4 }).ok).toBe(false);
    expect(validateReview({ rating: 4 }).ok).toBe(false);
  });

  it("cuts a line that is too long and a name that is too long", () => {
    const result = validateReview({ placeId, rating: 5, body: "x".repeat(900), author: "y".repeat(120) });
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.value.body).toHaveLength(MAX_REVIEW_BODY);
    expect(result.value.author).toHaveLength(MAX_REVIEW_AUTHOR);
  });

  it("does not cut a character in half", () => {
    // The last character is an emoji, which takes two bytes to write. Cutting
    // by bytes would leave half of it behind and the reader would see a
    // character that is not there.
    const result = validateReview({ placeId, rating: 5, body: "x".repeat(599) + "😀" });
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.value.body).toBe("x".repeat(599) + "😀");
  });

  it("leaves an empty line and an empty name out", () => {
    const result = validateReview({ placeId, rating: 3, body: "   ", author: "" });
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.value.body).toBeNull();
    expect(result.value.author).toBeNull();
  });
});

describe("reviewAuthorKey", () => {
  it("gives the same connection and the same place the same key", () => {
    expect(reviewAuthorKey("addr-1", placeId, "secret")).toBe(reviewAuthorKey("addr-1", placeId, "secret"));
  });

  it("gives a different connection a different key", () => {
    expect(reviewAuthorKey("addr-1", placeId, "secret")).not.toBe(reviewAuthorKey("addr-2", placeId, "secret"));
  });

  it("gives a different place a different key", () => {
    expect(reviewAuthorKey("addr-1", placeId, "secret")).not.toBe(reviewAuthorKey("addr-1", placeId, "other"));
  });

  it("does not carry the address or the secret in it", () => {
    const key = reviewAuthorKey("addr-1", placeId, "secret");
    expect(key).toMatch(/^[0-9a-f]{64}$/);
    expect(key).not.toContain("addr-1");
    expect(key).not.toContain("secret");
  });

  it("refuses to work without a secret", () => {
    expect(() => reviewAuthorKey("addr-1", placeId, "")).toThrow(/secret/i);
  });
});

describe("ratingAverage", () => {
  it("is the average to one decimal place", () => {
    expect(ratingAverage(17, 4)).toBe(4.3);
    expect(ratingAverage(20, 4)).toBe(5);
  });

  it("is nothing when there are no reviews", () => {
    expect(ratingAverage(0, 0)).toBeNull();
  });
});
