import { afterEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  insertError: null as { message: string; code?: string } | null
}));

vi.mock("../../src/lib/supabase/public", () => ({
  createPublicClient: () => ({
    from: () => ({
      insert: () => Promise.resolve({ error: mocks.insertError })
    })
  })
}));

import { buildEventMeta, EVENT_KINDS, isEventKind, recordEvent } from "../../src/lib/analytics";
import { POST } from "../../src/app/api/event/route";

afterEach(() => {
  mocks.insertError = null;
  vi.restoreAllMocks();
});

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

describe("recordEvent", () => {
  it("says the event was written when it was", async () => {
    const result = await recordEvent("listing_open", "11111111-1111-4111-8111-111111111111");
    expect(result.ok).toBe(true);
  });

  it("reports a write the database refused", async () => {
    // The database client does not throw when a grant or a policy refuses a
    // write, so the error has to be looked at.
    mocks.insertError = { message: "permission denied for table analytics_events" };
    const logged = vi.spyOn(console, "error").mockImplementation(() => undefined);

    const result = await recordEvent("listing_open");

    expect(result.ok).toBe(false);
    if (result.ok) return;
    expect(result.error).toMatch(/permission denied/);
    expect(logged).toHaveBeenCalled();
  });

  it("does not write a kind that is not on the list", async () => {
    const result = await recordEvent("drop table places");
    expect(result.ok).toBe(false);
  });
});

describe("the event endpoint", () => {
  function post(body: unknown): Request {
    return new Request("http://localhost/api/event", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(body)
    });
  }

  it("says ok when the event landed", async () => {
    const response = await POST(post({ kind: "listing_open", placeId: "abc" }));
    expect(response.status).toBe(200);
    const body = await response.json();
    expect(body.ok).toBe(true);
  });

  it("does not claim success when the write was refused", async () => {
    mocks.insertError = { message: "new row violates row-level security policy" };
    vi.spyOn(console, "error").mockImplementation(() => undefined);

    const response = await POST(post({ kind: "listing_open" }));

    expect(response.status).toBe(500);
    const body = await response.json();
    expect(body.ok).toBe(false);
    // The reason belongs in the log, not in the reply.
    expect(JSON.stringify(body)).not.toMatch(/row-level security/);
  });

  it("refuses a kind that is not on the list", async () => {
    const response = await POST(post({ kind: "drop table places" }));
    expect(response.status).toBe(400);
  });
});
