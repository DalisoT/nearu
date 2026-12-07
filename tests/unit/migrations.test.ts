import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

const init = readFileSync("supabase/migrations/202612030001_init.sql", "utf8");
const rls = readFileSync("supabase/migrations/202612030002_rls.sql", "utf8");

describe("init migration", () => {
  it("creates every table the app depends on", () => {
    for (const table of ["places", "events", "media", "claims", "reports", "analytics_events"]) {
      expect(init).toContain("create table if not exists public." + table);
    }
  });

  it("declares the category enum with every catalog id", () => {
    const ids = [
      "lodge", "hotel", "guest_house", "motel", "locale",
      "restaurant", "bar", "night_club", "play_park", "event", "other"
    ];
    for (const id of ids) {
      expect(init).toContain("'" + id + "'");
    }
  });

  it("enables postgis and trigram support", () => {
    expect(init).toContain("create extension if not exists postgis");
    expect(init).toContain("create extension if not exists pg_trgm");
  });

  it("indexes the geography column with the same expression the function uses", () => {
    expect(init).toContain("using gist ((st_setsrid(st_makepoint(lng, lat), 4326))::geography)");
  });

  it("exposes nearby_places as a stable function", () => {
    expect(init).toContain("create or replace function public.nearby_places");
    expect(init).toContain("language sql");
  });
});

describe("rls migration", () => {
  it("enables row level security on every table", () => {
    for (const table of ["places", "events", "media", "claims", "reports", "analytics_events"]) {
      expect(rls).toContain("alter table public." + table + " enable row level security");
    }
  });

  it("lets anonymous visitors read only live places", () => {
    expect(rls).toContain("live places are public");
    expect(rls).toContain("using (status = 'live')");
  });

  it("never grants anonymous users read access to claims", () => {
    expect(rls).not.toMatch(/grant select on[^;]*claims[^;]*to anon/);
  });
});
