import { describe, expect, it } from "vitest";
import {
  claimNoticeText,
  formatClaimNotices,
  parseClaimNotices
} from "../../src/lib/claim-notices";

describe("claim notices", () => {
  it("carries the days that were left out", () => {
    const encoded = formatClaimNotices([{ code: "hours_left_out", days: ["mon", "tue"] }]);
    expect(parseClaimNotices(encoded)).toEqual([{ code: "hours_left_out", days: ["mon", "tue"] }]);
  });

  it("carries a pin that is outside the map area", () => {
    const encoded = formatClaimNotices([{ code: "pin_outside_map" }]);
    expect(parseClaimNotices(encoded)).toEqual([{ code: "pin_outside_map" }]);
  });

  it("carries more than one notice", () => {
    const encoded = formatClaimNotices([
      { code: "hours_left_out", days: ["fri"] },
      { code: "pin_outside_map" }
    ]);
    expect(parseClaimNotices(encoded)).toHaveLength(2);
  });

  it("drops anything it does not know", () => {
    expect(parseClaimNotices("something else")).toEqual([]);
    expect(parseClaimNotices("hours_left_out:funday")).toEqual([]);
    expect(parseClaimNotices(undefined)).toEqual([]);
    expect(parseClaimNotices("")).toEqual([]);
  });

  it("names the day in the sentence the owner reads", () => {
    const notice = { code: "hours_left_out" as const, days: ["mon" as const] };
    expect(claimNoticeText(notice)).toMatch(/Monday/);
  });

  it("says the listing was not moved", () => {
    expect(claimNoticeText({ code: "pin_outside_map" })).toMatch(/left it where it was/i);
  });
});
