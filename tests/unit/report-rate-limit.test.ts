import { afterEach, describe, expect, it } from "vitest";
import {
  clearReports,
  isReportAllowed,
  recordReport,
  reportCount,
  REPORT_MAX_PER_WINDOW,
  REPORT_WINDOW_MS
} from "../../src/lib/report-rate-limit";

const NOW = 1800000000000;

afterEach(() => {
  clearReports();
});

describe("the report rate limit", () => {
  it("lets the first reports through", () => {
    expect(isReportAllowed("cf:1.1.1.1", NOW)).toBe(true);
    recordReport("cf:1.1.1.1", NOW);
    expect(reportCount("cf:1.1.1.1", NOW)).toBe(1);
    expect(isReportAllowed("cf:1.1.1.1", NOW)).toBe(true);
  });

  it("stops an address once it has used up its allowance", () => {
    for (let i = 0; i < REPORT_MAX_PER_WINDOW; i++) recordReport("cf:2.2.2.2", NOW);
    expect(isReportAllowed("cf:2.2.2.2", NOW)).toBe(false);
  });

  it("counts each address on its own", () => {
    for (let i = 0; i < REPORT_MAX_PER_WINDOW; i++) recordReport("cf:3.3.3.3", NOW);
    expect(isReportAllowed("cf:3.3.3.3", NOW)).toBe(false);
    expect(isReportAllowed("cf:4.4.4.4", NOW)).toBe(true);
  });

  it("starts the allowance again once the window is over", () => {
    for (let i = 0; i < REPORT_MAX_PER_WINDOW; i++) recordReport("cf:5.5.5.5", NOW);
    expect(isReportAllowed("cf:5.5.5.5", NOW)).toBe(false);
    expect(isReportAllowed("cf:5.5.5.5", NOW + REPORT_WINDOW_MS)).toBe(true);
    expect(reportCount("cf:5.5.5.5", NOW + REPORT_WINDOW_MS)).toBe(0);
  });

  it("allows enough for a shared address behind a mobile carrier", () => {
    // A carrier puts many phones behind one address, so the allowance has to
    // be more than a handful.
    expect(REPORT_MAX_PER_WINDOW).toBeGreaterThanOrEqual(20);
    expect(REPORT_WINDOW_MS).toBeGreaterThanOrEqual(15 * 60 * 1000);
  });
});
