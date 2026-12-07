import { describe, expect, it } from "vitest";
import { buildEventMeta } from "../../src/lib/analytics";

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
