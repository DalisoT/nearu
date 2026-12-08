import { describe, expect, it } from "vitest";
import { buildEventMeta, EVENT_KINDS, isEventKind } from "../../src/lib/analytics";

describe("buildEventMeta", () => {
  it("keeps a trimmed search term", () => {
    expect(buildEventMeta({ q: "  lodge  " })).toEqual({ q: "lodge" });
  });

  it("drops empty values", () => {
    expect(buildEventMeta({ q: "", categories: "" })).toEqual({});
  });

  it("splits a comma separated filter list", () => {
    expect(buildEventMeta({ categories: "bar,restaurant" })).toEqual({ categories: ["bar", "restaurant"] });
  });

  it("never throws on junk input", () => {
    expect(buildEventMeta(null)).toEqual({});
    expect(buildEventMeta({ q: 42 as never })).toEqual({});
  });
});

describe("event kinds", () => {
  it("knows the listing open event", () => {
    expect(EVENT_KINDS).toContain("listing_open");
    expect(isEventKind("listing_open")).toBe(true);
    expect(isEventKind("listing_click")).toBe(true);
  });

  it("refuses a kind that is not on the list", () => {
    expect(isEventKind("drop table places")).toBe(false);
    expect(isEventKind("")).toBe(false);
    expect(isEventKind(null)).toBe(false);
    expect(isEventKind(undefined)).toBe(false);
    expect(isEventKind(42)).toBe(false);
  });
});
