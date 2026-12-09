import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { EVENT_KINDS } from "../../src/lib/analytics";
import { REPORT_REASONS } from "../../src/lib/reports";

const init = readFileSync("supabase/migrations/202612030001_init.sql", "utf8");
const rls = readFileSync("supabase/migrations/202612030002_rls.sql", "utf8");
const checks = readFileSync("supabase/migrations/202612030004_kind_reason_checks.sql", "utf8");
const national = readFileSync("supabase/migrations/202612030006_national.sql", "utf8");

/** The values inside a check constraint in a migration. */
function constraintValues(sql: string, column: string): string[] {
  const match = new RegExp("check\\s*\\(\\s*" + column + "\\s+in\\s*\\(([^)]*)\\)", "i").exec(sql);
  if (!match) return [];
  return (match[1].match(/'[^']+'/g) ?? []).map((value) => value.slice(1, -1));
}

describe("init migration", () => {
  it("creates every table the app depends on", () => {
    for (const table of ["places", "events", "media", "claims", "reports", "analytics_events"]) {
      expect(init).toContain("create table if not exists public." + table);
    }
  });

  it("declares the category enum with every catalog id", () => {
    const ids = [
      "lodge", "hotel", "guest_house", "motel", "locale",
      "restaurant", "bar", "night_club", "play_park", "event",
      "fuel_station", "market", "bank", "pharmacy", "clinic",
      "school", "church", "car_repair", "campsite", "other"
    ];
    // The city categories are in the first migration and the ones a town
    // needs were added later.
    for (const id of ids) {
      expect(init + national).toContain("'" + id + "'");
    }
  });

  it("lets a search reach a province", () => {
    // Fifty kilometres covered a city. A province is wider than that.
    expect(national).toContain("300000");
  });

  it("enables postgis and trigram support", () => {
    expect(init).toContain("create extension if not exists postgis");
    expect(init).toContain("create extension if not exists pg_trgm");
  });

  it("indexes the geography column with the same expression the function uses", () => {
    expect(init).toContain("using gist (((st_setsrid(st_makepoint(lng, lat), 4326))::geography))");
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

describe("the kind and reason checks", () => {
  it("constrains the event kinds to the kinds the app writes", () => {
    expect(constraintValues(checks, "kind")).toEqual([...EVENT_KINDS]);
  });

  it("constrains the report reasons to the reasons the app offers", () => {
    expect(constraintValues(checks, "reason")).toEqual(REPORT_REASONS.map((reason) => reason.id));
  });

  it("adds the constraints the way the other migrations create theirs", () => {
    // The same pattern the enum creation uses, so the migration can be run
    // twice without failing the second time.
    expect(checks).toContain("exception when duplicate_object then null");
    expect(checks).toContain("add constraint analytics_events_kind_check");
    expect(checks).toContain("add constraint reports_reason_check");
  });

  it("does not touch the grants or the policies", () => {
    expect(checks).not.toMatch(/^\s*grant /im);
    expect(checks).not.toMatch(/create policy/i);
  });

  it("does not edit the migrations that were already applied", () => {
    expect(init).not.toContain("kind_check");
    expect(rls).not.toContain("kind_check");
  });
});
