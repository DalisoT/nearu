import { NextResponse } from "next/server";
import { createPublicClient } from "../../../lib/supabase/public";
import { createAdminClient } from "../../../lib/supabase/admin";
import { isReportReason, isUuid } from "../../../lib/reports";
import { clientAddressKey } from "../../../lib/client-address";
import { isReportAllowed, recordReport } from "../../../lib/report-rate-limit";

export async function POST(request: Request) {
  // One tap on this button takes a business off the map, so the endpoint is
  // counted per address. The key is built from the address the edge set, so
  // a caller cannot get a fresh allowance by changing a header.
  const key = clientAddressKey(request.headers);
  try {
    const body = await request.json();
    const placeId = typeof body?.placeId === "string" ? body.placeId.trim() : "";
    const reason = typeof body?.reason === "string" ? body.reason.trim() : "";
    const details = typeof body?.details === "string" ? body.details.trim().slice(0, 500) : "";
    const reporterToken = typeof body?.reporterToken === "string" ? body.reporterToken.slice(0, 64) : "";

    if (!isUuid(placeId)) {
      return NextResponse.json({ error: "That listing could not be found" }, { status: 400 });
    }
    if (!isReportReason(reason)) {
      return NextResponse.json({ error: "Tell us what is wrong with the listing" }, { status: 400 });
    }

    if (!isReportAllowed(key)) {
      console.warn("A report was refused, the address has used up its allowance: " + key);
      return NextResponse.json(
        { error: "Too many reports from this connection. Try again later." },
        { status: 429 }
      );
    }
    recordReport(key);

    // The report row goes in through the public client, so the row level
    // security insert policy is what governs it. An anonymous visitor is
    // allowed to add a report and to read nothing back.
    const publicClient = createPublicClient();
    const { error: reportError } = await publicClient.from("reports").insert({
      place_id: placeId,
      reason,
      details: details === "" ? null : details,
      reporter_token: reporterToken === "" ? null : reporterToken
    });
    if (reportError) {
      // The reason is logged here and never sent to the caller. A database
      // error carries the table name and the constraint name, and none of
      // that belongs in a reply to an anonymous visitor.
      console.error("The report could not be written: " + reportError.message);
      // A missing listing is a bad request, not a broken server.
      const missing = reportError.code === "23503";
      return NextResponse.json(
        { error: missing ? "That listing could not be found" : "We could not send that report. Try again later." },
        { status: missing ? 404 : 500 }
      );
    }

    // The listing itself is hidden pending review. That is a write to
    // places, which an anonymous visitor may not do, so the service role
    // client is used here and only here.
    const admin = createAdminClient();
    const { error: statusError } = await admin
      .from("places")
      .update({ status: "reported", updated_at: new Date().toISOString() })
      .eq("id", placeId);
    if (statusError) {
      // The report is already recorded. The listing staying visible is the
      // smaller problem of the two, so it is logged and the report stands.
      console.error("Report recorded but the listing status could not be changed: " + statusError.message);
    }

    return NextResponse.json({ ok: true });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Unknown error";
    console.error("The report endpoint failed: " + message);
    return NextResponse.json({ error: "We could not send that report. Try again later." }, { status: 500 });
  }
}
