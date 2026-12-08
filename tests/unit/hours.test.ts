import { describe, expect, it } from "vitest";
import {
  HOUR_PRESETS,
  isOpenAt,
  lusakaParts,
  nextOpenLabel,
  normaliseWeekHours,
  parseTimeToMinutes,
  readWeekHours,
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
  it("returns null instead of throwing on anything that is not a string", () => {
    expect(parseTimeToMinutes(null)).toBeNull();
    expect(parseTimeToMinutes(undefined)).toBeNull();
    expect(parseTimeToMinutes(42)).toBeNull();
    expect(parseTimeToMinutes({ open: "08:00" })).toBeNull();
    expect(parseTimeToMinutes(["08:00"])).toBeNull();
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

  it("does not throw on a malformed week", () => {
    const at = new Date("2026-12-03T18:00:00Z");
    expect(() => isOpenAt("mon" as never, at)).not.toThrow();
    expect(() => isOpenAt(null as never, at)).not.toThrow();
    expect(() => isOpenAt(["mon"] as never, at)).not.toThrow();
    expect(() => isOpenAt({ thu: ["18:00", "03:00"] } as never, at)).not.toThrow();
    expect(() => isOpenAt({ thu: { open: null, close: null } } as never, at)).not.toThrow();
    expect(() => isOpenAt({ thu: { open: 18, close: 3 } } as never, at)).not.toThrow();
  });

  it("reads a malformed week as unknown rather than closed", () => {
    const at = new Date("2026-12-03T18:00:00Z");
    expect(isOpenAt({ thu: { open: null, close: null } } as never, at)).toBeNull();
    expect(isOpenAt({ thu: ["18:00", "03:00"] } as never, at)).toBeNull();
    expect(isOpenAt("mon" as never, at)).toBeNull();
  });
});

describe("normaliseWeekHours", () => {
  it("accepts a real week", () => {
    expect(normaliseWeekHours({ mon: { open: "08:00", close: "17:00" } })).toEqual({
      mon: { open: "08:00", close: "17:00" }
    });
  });
  it("accepts an empty week as not listed", () => {
    expect(normaliseWeekHours({})).toEqual({});
  });
  it("rejects a malformed week", () => {
    expect(normaliseWeekHours(null)).toBeNull();
    expect(normaliseWeekHours("mon")).toBeNull();
    expect(normaliseWeekHours([{ open: "08:00" }])).toBeNull();
    expect(normaliseWeekHours({ mon: { open: "08:00" } })).toBeNull();
    expect(normaliseWeekHours({ mon: { open: "8am", close: "5pm" } })).toBeNull();
    expect(normaliseWeekHours({ mon: { open: null, close: null } })).toBeNull();
    expect(normaliseWeekHours({ mon: { open: "08:00", close: "17:00" }, funday: { open: "08:00", close: "17:00" } })).toBeNull();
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
  it("does not throw on a malformed week", () => {
    expect(() => nextOpenLabel({ thu: { open: null, close: null } } as never, new Date())).not.toThrow();
    expect(nextOpenLabel("mon" as never, new Date())).toBeNull();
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
  it("only ships weeks that pass the hours validation", () => {
    for (const preset of HOUR_PRESETS) {
      expect(normaliseWeekHours(preset.hours)).toEqual(preset.hours);
    }
  });
});

describe("readWeekHours", () => {
  it("reads a real week", () => {
    const reading = readWeekHours({ mon: { open: "08:00", close: "17:00" } });
    expect(reading?.hours).toEqual({ mon: { open: "08:00", close: "17:00" } });
    expect(reading?.problems).toEqual([]);
  });

  it("keeps the days it can read and leaves out the day it cannot", () => {
    const reading = readWeekHours({
      mon: { open: "08:00", close: "17:00" },
      tue: { open: "eight", close: "five" }
    });
    expect(reading?.hours).toEqual({ mon: { open: "08:00", close: "17:00" } });
    expect(reading?.problems).toHaveLength(1);
    expect(reading?.problems[0].day).toBe("tue");
  });

  it("treats a day with only one time as a day that is not set", () => {
    const reading = readWeekHours({
      mon: { open: "08:00", close: "" },
      tue: { open: "08:00", close: "17:00" }
    });
    expect(reading?.hours).toEqual({ tue: { open: "08:00", close: "17:00" } });
    expect(reading?.problems[0].day).toBe("mon");
  });

  it("treats a day with both times empty as a day that is not set, and says nothing about it", () => {
    const reading = readWeekHours({ mon: { open: "", close: "" } });
    expect(reading?.hours).toEqual({});
    expect(reading?.problems).toEqual([]);
  });

  it("names the day and what was wrong with it", () => {
    const reading = readWeekHours({ mon: { open: "08:00", close: "" } });
    expect(reading?.problems[0].reason).toMatch(/Monday/);
    expect(reading?.problems[0].reason).toMatch(/closing time/i);
  });

  it("names a time it could not read", () => {
    const reading = readWeekHours({ mon: { open: "8am", close: "5pm" } });
    expect(reading?.problems[0].reason).toMatch(/opening time/i);
  });

  it("is null for something that is not a week of hours", () => {
    expect(readWeekHours(null)).toBeNull();
    expect(readWeekHours("mon")).toBeNull();
    expect(readWeekHours([{ open: "08:00" }])).toBeNull();
    expect(readWeekHours({ funday: { open: "08:00", close: "17:00" } })).toBeNull();
  });
});

