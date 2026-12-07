import { describe, expect, it } from "vitest";
import {
  HOUR_PRESETS,
  isOpenAt,
  lusakaParts,
  nextOpenLabel,
  parseTimeToMinutes,
  type WeekHours
} from "../../src/lib/hours";

describe("parseTimeToMinutes", () => {
  it("parses a normal time", () => {
    expect(parseTimeToMinutes("07:05")).toBe(425);
    expect(parseTimeToMinutes("18:00")).toBe(1080);
  });
  it("allows 24:00 as end of day", () => {
    expect(parseTimeToMinutes("24:00")).toBe(1440);
  });
  it("rejects invalid values", () => {
    expect(parseTimeToMinutes("25:00")).toBeNull();
    expect(parseTimeToMinutes("12:60")).toBeNull();
    expect(parseTimeToMinutes("noon")).toBeNull();
    expect(parseTimeToMinutes("7")).toBeNull();
  });
});

describe("lusakaParts", () => {
  it("converts a UTC instant into Lusaka wall clock time", () => {
    const parts = lusakaParts(new Date("2026-12-03T18:00:00Z"));
    expect(parts.day).toBe("thu");
    expect(parts.minutes).toBe(1200);
  });
  it("rolls over midnight into the next day", () => {
    const parts = lusakaParts(new Date("2026-12-03T22:30:00Z"));
    expect(parts.day).toBe("fri");
    expect(parts.minutes).toBe(30);
  });
});

describe("isOpenAt", () => {
  const overnight: WeekHours = { thu: { open: "18:00", close: "03:00" } };

  it("is open during the same-day part of an overnight window", () => {
    expect(isOpenAt(overnight, new Date("2026-12-03T18:00:00Z"))).toBe(true);
  });
  it("stays open past midnight", () => {
    expect(isOpenAt(overnight, new Date("2026-12-03T22:30:00Z"))).toBe(true);
  });
  it("closes once the overnight window ends", () => {
    expect(isOpenAt(overnight, new Date("2026-12-04T02:00:00Z"))).toBe(false);
  });
  it("is closed before an overnight window opens", () => {
    expect(isOpenAt(overnight, new Date("2026-12-03T08:00:00Z"))).toBe(false);
  });
  it("treats no hours as unknown, not closed", () => {
    expect(isOpenAt({}, new Date("2026-12-03T18:00:00Z"))).toBeNull();
  });
  it("treats 00:00 to 24:00 as always open", () => {
    const allDay: WeekHours = {
      mon: { open: "00:00", close: "24:00" },
      tue: { open: "00:00", close: "24:00" },
      wed: { open: "00:00", close: "24:00" },
      thu: { open: "00:00", close: "24:00" },
      fri: { open: "00:00", close: "24:00" },
      sat: { open: "00:00", close: "24:00" },
      sun: { open: "00:00", close: "24:00" }
    };
    expect(isOpenAt(allDay, new Date("2026-12-04T02:00:00Z"))).toBe(true);
  });
  it("is closed on a day with no window", () => {
    const saturdayOnly: WeekHours = { sat: { open: "10:00", close: "22:00" } };
    expect(isOpenAt(saturdayOnly, new Date("2026-12-03T18:00:00Z"))).toBe(false);
  });
});

describe("nextOpenLabel", () => {
  it("says it opens later today", () => {
    const hours: WeekHours = { thu: { open: "18:00", close: "23:00" } };
    expect(nextOpenLabel(hours, new Date("2026-12-03T08:00:00Z"))).toBe("Opens 18:00");
  });
  it("says it opens tomorrow", () => {
    const hours: WeekHours = { fri: { open: "18:00", close: "23:00" } };
    expect(nextOpenLabel(hours, new Date("2026-12-03T18:00:00Z"))).toBe("Opens tomorrow 18:00");
  });
  it("returns null when nothing is scheduled in the next week", () => {
    expect(nextOpenLabel({}, new Date("2026-12-03T18:00:00Z"))).toBeNull();
  });
});

describe("presets", () => {
  it("ships an open 24 hours preset", () => {
    const preset = HOUR_PRESETS.find((p) => p.id === "open_24h");
    expect(preset).toBeDefined();
    expect(isOpenAt(preset!.hours, new Date("2026-12-04T02:00:00Z"))).toBe(true);
  });
  it("ships a fri to sat night preset", () => {
    const preset = HOUR_PRESETS.find((p) => p.id === "fri_sat_night");
    expect(preset).toBeDefined();
    expect(preset!.hours.fri).toEqual({ open: "18:00", close: "03:00" });
  });
});
