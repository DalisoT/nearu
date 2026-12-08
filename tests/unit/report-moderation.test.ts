import { describe, expect, it } from "vitest";
import {
  isReportResolution,
  reporterLabel,
  statusForResolution,
  timeAgo
} from "../../src/lib/report-moderation";

const NOW = Date.parse("2026-12-08T12:00:00Z");

describe("resolving a report", () => {
  it("puts the listing back on the map when it is restored", () => {
    expect(statusForResolution("restore")).toBe("live");
  });

  it("keeps the listing off the map when it is hidden", () => {
    expect(statusForResolution("hide")).toBe("hidden");
  });

  it("knows only the two actions there are", () => {
    expect(isReportResolution("restore")).toBe(true);
    expect(isReportResolution("hide")).toBe(true);
    expect(isReportResolution("delete")).toBe(false);
    expect(isReportResolution("")).toBe(false);
    expect(isReportResolution(null)).toBe(false);
  });
});

describe("the reporter label", () => {
  it("shows a short version of the device id", () => {
    expect(reporterLabel("r-lx3k9jabc0123456789")).toBe("r-lx3k9jabc0\u2026");
  });

  it("shows the whole id when it is short", () => {
    expect(reporterLabel("r-abc")).toBe("r-abc");
  });

  it("says so when there is no device id", () => {
    expect(reporterLabel(null)).toBe("no device id");
    expect(reporterLabel("  ")).toBe("no device id");
  });
});

describe("how long ago", () => {
  it("reads in minutes, hours and days", () => {
    expect(timeAgo("2026-12-08T11:59:30Z", NOW)).toBe("just now");
    expect(timeAgo("2026-12-08T11:55:00Z", NOW)).toBe("5 minutes ago");
    expect(timeAgo("2026-12-08T11:00:00Z", NOW)).toBe("1 hour ago");
    expect(timeAgo("2026-12-06T12:00:00Z", NOW)).toBe("2 days ago");
  });

  it("does not throw on a value it cannot read", () => {
    expect(timeAgo("not a date", NOW)).toBe("unknown");
    expect(timeAgo(null, NOW)).toBe("unknown");
  });
});
