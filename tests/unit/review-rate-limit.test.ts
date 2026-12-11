import { beforeEach, describe, expect, it } from "vitest";
import {
  REVIEW_MAX_PER_PLACE_PER_DAY,
  REVIEW_MAX_PER_WINDOW,
  REVIEW_PLACE_WINDOW_MS,
  REVIEW_WINDOW_MS,
  clearReviews,
  isReviewAllowed,
  placeReviewCount,
  recordReview,
  reviewCount
} from "../../src/lib/review-rate-limit";

describe("the review allowance", () => {
  beforeEach(() => clearReviews());

  it("lets a visitor send a review", () => {
    expect(isReviewAllowed("addr-1", "place-1")).toBe(true);
    recordReview("addr-1", "place-1");
    expect(reviewCount("addr-1")).toBe(1);
    expect(placeReviewCount("addr-1", "place-1")).toBe(1);
  });

  it("stops one connection after the allowance in an hour", () => {
    for (let i = 0; i < REVIEW_MAX_PER_WINDOW; i++) recordReview("addr-1", "place-" + i);
    expect(isReviewAllowed("addr-1", "place-99")).toBe(false);
  });

  it("starts the allowance again after the hour", () => {
    const now = Date.now();
    for (let i = 0; i < REVIEW_MAX_PER_WINDOW; i++) recordReview("addr-1", "place-" + i, now);
    expect(isReviewAllowed("addr-1", "place-99", now)).toBe(false);
    expect(isReviewAllowed("addr-1", "place-99", now + REVIEW_WINDOW_MS + 1)).toBe(true);
    // The allowance that comes back is a full one and not the tail of the
    // window that just ended.
    for (let i = 0; i < REVIEW_MAX_PER_WINDOW; i++) {
      recordReview("addr-1", "fresh-" + i, now + REVIEW_WINDOW_MS + 1);
    }
    expect(reviewCount("addr-1", now + REVIEW_WINDOW_MS + 1)).toBe(REVIEW_MAX_PER_WINDOW);
  });

  it("stops one connection on one place after three a day", () => {
    for (let i = 0; i < REVIEW_MAX_PER_PLACE_PER_DAY; i++) recordReview("addr-1", "place-1");
    expect(isReviewAllowed("addr-1", "place-1")).toBe(false);
  });

  it("still lets the same connection rate another place", () => {
    for (let i = 0; i < REVIEW_MAX_PER_PLACE_PER_DAY; i++) recordReview("addr-1", "place-1");
    expect(isReviewAllowed("addr-1", "place-2")).toBe(true);
  });

  it("starts the day again after the day is over", () => {
    const now = Date.now();
    for (let i = 0; i < REVIEW_MAX_PER_PLACE_PER_DAY; i++) recordReview("addr-1", "place-1", now);
    expect(isReviewAllowed("addr-1", "place-1", now + REVIEW_PLACE_WINDOW_MS + 1)).toBe(true);
  });

  it("does not let one connection spend another one's allowance on a place", () => {
    for (let i = 0; i < REVIEW_MAX_PER_PLACE_PER_DAY; i++) recordReview("addr-1", "place-1");
    expect(isReviewAllowed("addr-2", "place-1")).toBe(true);
  });

  it("pins the allowance", () => {
    expect(REVIEW_MAX_PER_WINDOW).toBe(10);
    expect(REVIEW_MAX_PER_PLACE_PER_DAY).toBe(3);
  });

  it("allows nine and refuses ten in an hour", () => {
    for (let i = 0; i < REVIEW_MAX_PER_WINDOW - 1; i++) recordReview("addr-1", "place-" + i);
    expect(isReviewAllowed("addr-1", "place-99")).toBe(true);
    recordReview("addr-1", "place-99");
    expect(isReviewAllowed("addr-1", "place-98")).toBe(false);
  });

  it("allows two and refuses three on one place", () => {
    for (let i = 0; i < REVIEW_MAX_PER_PLACE_PER_DAY - 1; i++) recordReview("addr-1", "place-1");
    expect(isReviewAllowed("addr-1", "place-1")).toBe(true);
    recordReview("addr-1", "place-1");
    expect(isReviewAllowed("addr-1", "place-1")).toBe(false);
  });

  it("forgets a connection's counters together", () => {
    for (let i = 0; i < REVIEW_MAX_PER_PLACE_PER_DAY; i++) recordReview("addr-1", "place-1");
    clearReviews("addr-1");
    expect(reviewCount("addr-1")).toBe(0);
    expect(placeReviewCount("addr-1", "place-1")).toBe(0);
    expect(isReviewAllowed("addr-1", "place-1")).toBe(true);
  });
});
