import { describe, expect, it } from "vitest";
import { REPORT_REASONS, isReportReason, isUuid } from "../../src/lib/reports";

describe("report reasons", () => {
  it("offers the problems a visitor can report", () => {
    expect(REPORT_REASONS.map((reason) => reason.id)).toEqual([
      "wrong_pin",
      "closed",
      "not_what_it_claims",
      "duplicate",
      "other"
    ]);
  });

  it("accepts only a reason on the list", () => {
    expect(isReportReason("wrong_pin")).toBe(true);
    expect(isReportReason("duplicate")).toBe(true);
    expect(isReportReason("something made up")).toBe(false);
    expect(isReportReason("")).toBe(false);
    expect(isReportReason(null)).toBe(false);
    expect(isReportReason(42)).toBe(false);
  });
});

describe("isUuid", () => {
  it("accepts a uuid", () => {
    expect(isUuid("11111111-1111-4111-8111-111111111111")).toBe(true);
  });

  it("rejects anything that is not a uuid", () => {
    expect(isUuid("nope")).toBe(false);
    expect(isUuid("11111111-1111-4111-8111-111111111111'; drop table places; --")).toBe(false);
    expect(isUuid("")).toBe(false);
    expect(isUuid(undefined)).toBe(false);
  });
});
