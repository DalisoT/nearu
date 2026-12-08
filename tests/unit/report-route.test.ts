import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  reportError: null as { message: string; code?: string } | null,
  reportInsert: null as Record<string, unknown> | null,
  placeUpdate: null as Record<string, unknown> | null,
  placeUpdateError: null as { message: string } | null
}));

vi.mock("../../src/lib/supabase/public", () => ({
  createPublicClient: () => ({
    from: () => ({
      insert: (payload: Record<string, unknown>) => {
        mocks.reportInsert = payload;
        return Promise.resolve({ error: mocks.reportError });
      }
    })
  })
}));

vi.mock("../../src/lib/supabase/admin", () => ({
  createAdminClient: () => ({
    from: () => ({
      update: (payload: Record<string, unknown>) => {
        mocks.placeUpdate = payload;
        return { eq: () => Promise.resolve({ error: mocks.placeUpdateError }) };
      }
    })
  })
}));

import { POST } from "../../src/app/api/report/route";
import { clearReports, REPORT_MAX_PER_WINDOW } from "../../src/lib/report-rate-limit";

const PLACE = "11111111-1111-4111-8111-111111111111";

function reportRequest(body: unknown, ip?: string): Request {
  const headers: Record<string, string> = { "content-type": "application/json" };
  if (ip) headers["cf-connecting-ip"] = ip;
  return new Request("http://localhost/api/report", {
    method: "POST",
    headers,
    body: JSON.stringify(body)
  });
}

beforeEach(() => {
  clearReports();
  mocks.reportError = null;
  mocks.reportInsert = null;
  mocks.placeUpdate = null;
  mocks.placeUpdateError = null;
});

afterEach(() => {
  vi.restoreAllMocks();
});

describe("the report endpoint", () => {
  it("records the report and hides the listing", async () => {
    const response = await POST(
      reportRequest({ placeId: PLACE, reason: "wrong_pin", reporterToken: "r-abc" }, "102.16.24.5")
    );

    expect(response.status).toBe(200);
    const body = await response.json();
    expect(body.ok).toBe(true);
    expect(mocks.reportInsert?.reason).toBe("wrong_pin");
    expect(mocks.placeUpdate?.status).toBe("reported");
  });

  it("does not tell an anonymous caller what the database said", async () => {
    mocks.reportError = {
      message: 'insert or update on table "reports" violates foreign key constraint "reports_place_id_fkey"',
      code: "23503"
    };

    const response = await POST(reportRequest({ placeId: PLACE, reason: "closed" }, "102.16.24.5"));

    expect(response.status).toBe(404);
    const body = await response.json();
    expect(JSON.stringify(body)).not.toMatch(/constraint/i);
    expect(JSON.stringify(body)).not.toMatch(/reports/);
  });

  it("logs the reason the write failed", async () => {
    mocks.reportError = { message: "permission denied for table reports" };
    const logged = vi.spyOn(console, "error").mockImplementation(() => undefined);

    await POST(reportRequest({ placeId: PLACE, reason: "closed" }, "102.16.24.5"));

    expect(logged).toHaveBeenCalled();
  });

  it("refuses a reason that is not on the list", async () => {
    const response = await POST(reportRequest({ placeId: PLACE, reason: "because" }, "102.16.24.5"));
    expect(response.status).toBe(400);
    expect(mocks.reportInsert).toBeNull();
  });

  it("stops an address that has used up its allowance", async () => {
    for (let i = 0; i < REPORT_MAX_PER_WINDOW; i++) {
      const response = await POST(reportRequest({ placeId: PLACE, reason: "closed" }, "102.16.24.5"));
      expect(response.status).toBe(200);
    }

    const response = await POST(reportRequest({ placeId: PLACE, reason: "closed" }, "102.16.24.5"));
    expect(response.status).toBe(429);
    const body = await response.json();
    expect(JSON.stringify(body)).not.toMatch(/102\.16\.24\.5/);
  });

  it("counts each address on its own", async () => {
    for (let i = 0; i < REPORT_MAX_PER_WINDOW; i++) {
      await POST(reportRequest({ placeId: PLACE, reason: "closed" }, "102.16.24.5"));
    }

    const other = await POST(reportRequest({ placeId: PLACE, reason: "closed" }, "198.51.100.7"));
    expect(other.status).toBe(200);
  });
});
