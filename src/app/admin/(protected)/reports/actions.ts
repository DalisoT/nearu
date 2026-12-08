"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { requireAdmin } from "../../../../lib/admin-auth";
import { createAdminClient } from "../../../../lib/supabase/admin";
import { isReportResolution, statusForResolution, type ReportResolution } from "../../../../lib/report-moderation";

/**
 * Deal with one report.
 *
 * Two things happen, in this order. The listing goes back on the map, or it
 * stays off the map for good. Then the report is marked as resolved.
 *
 * The order matters. A report that is marked resolved while the listing is
 * still hidden is a queue that clears itself and leaves a business off the
 * map, so the report is only resolved once the listing has been dealt with.
 *
 * Every report against the same listing is resolved together, because the
 * listing itself is what was dealt with. One click, one listing, one answer.
 */
export async function resolveReport(
  reportId: string,
  resolution: ReportResolution
): Promise<void> {
  await requireAdmin();
  if (!isReportResolution(resolution)) {
    redirect("/admin/reports?error=" + encodeURIComponent("That action is not one we know."));
  }

  const admin = createAdminClient();
  const status = statusForResolution(resolution);

  // The report row says which listing it is about, so the listing is taken
  // from there and not from the form. A report and a listing that do not
  // belong together cannot be put in the same request.
  const { data: report, error: lookupError } = await admin
    .from("reports")
    .select("id, place_id, resolved_at")
    .eq("id", reportId)
    .maybeSingle();
  if (lookupError) {
    console.error("Could not read report " + reportId + ": " + lookupError.message);
    redirect("/admin/reports?error=" + encodeURIComponent("The report could not be read. Try again."));
  }
  if (!report) {
    redirect("/admin/reports?error=" + encodeURIComponent("That report could not be found."));
  }
  if (report.resolved_at) {
    redirect("/admin/reports?error=" + encodeURIComponent("That report has already been dealt with."));
  }
  const placeId = report.place_id;

  const { data: updated, error: placeError } = await admin
    .from("places")
    .update({ status, updated_at: new Date().toISOString() })
    .eq("id", placeId)
    .select("id, slug")
    .maybeSingle();
  if (placeError) {
    console.error("Could not resolve report " + reportId + ": " + placeError.message);
    redirect("/admin/reports?error=" + encodeURIComponent("The listing could not be changed. The report is still open."));
  }
  if (!updated) {
    redirect("/admin/reports?error=" + encodeURIComponent("That listing could not be found. The report is still open."));
  }

  const { error: reportError } = await admin
    .from("reports")
    .update({ resolved_at: new Date().toISOString() })
    .eq("place_id", placeId)
    .is("resolved_at", null);
  if (reportError) {
    console.error("The listing was changed but the report could not be marked resolved: " + reportError.message);
    redirect(
      "/admin/reports?error=" +
        encodeURIComponent("The listing was changed, but the report could not be marked as resolved.")
    );
  }

  revalidatePath("/admin/reports");
  revalidatePath("/admin");
  revalidatePath("/");
  redirect("/admin/reports");
}
