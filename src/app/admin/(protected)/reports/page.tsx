import { createAdminClient } from "../../../../lib/supabase/admin";
import { reportReasonLabel } from "../../../../lib/reports";
import { reporterLabel, timeAgo } from "../../../../lib/report-moderation";
import { resolveReport } from "./actions";

export const dynamic = "force-dynamic";

interface ReportRow {
  id: string;
  place_id: string;
  reason: string;
  details: string | null;
  reporter_token: string | null;
  created_at: string;
  resolved_at: string | null;
  places: { id: string; name: string; slug: string; status: string } | null;
}

/**
 * The moderation queue.
 *
 * A reported listing is hidden until somebody looks at it. This is where
 * somebody looks at it: the reason, what the reporter said, which device sent
 * it and when it came in, with the two answers that matter. Put the listing
 * back on the map, or keep it off the map.
 */
export default async function AdminReportsPage({
  searchParams
}: {
  searchParams: Promise<{ error?: string }>;
}) {
  const { error } = await searchParams;
  const admin = createAdminClient();
  const { data, error: queryError } = await admin
    .from("reports")
    .select(
      "id, place_id, reason, details, reporter_token, created_at, resolved_at, places(id, name, slug, status)"
    )
    .is("resolved_at", null)
    .order("created_at", { ascending: false })
    .limit(100);

  const rows = (data ?? []) as unknown as ReportRow[];

  return (
    <main className="admin-reports">
      <h1>Reported listings</h1>
      <p>
        {rows.length} report{rows.length === 1 ? "" : "s"} waiting. A reported listing is off the map
        until it is put back or hidden for good.
      </p>
      {error ? <p role="alert">{error}</p> : null}
      {queryError ? <p role="alert">The queue could not be read: {queryError.message}</p> : null}

      {rows.length === 0 ? (
        <p>Nothing is waiting. The map is clean.</p>
      ) : (
        <table>
          <tbody>
            {rows.map((row) => {
              const place = row.places;
              const name = place?.name ?? "a listing that is gone";
              return (
                <tr key={row.id}>
                  <td>
                    {name}
                    {place ? <span className="place-meta"> · {place.status}</span> : null}
                  </td>
                  <td>{reportReasonLabel(row.reason)}</td>
                  <td>{row.details ?? ""}</td>
                  <td>{reporterLabel(row.reporter_token)}</td>
                  <td>{timeAgo(row.created_at)}</td>
                  <td>
                    <div className="report-actions">
                      <form action={resolveReport.bind(null, row.id, row.place_id, "restore")}>
                        <button type="submit">Put back on the map</button>
                      </form>
                      <form action={resolveReport.bind(null, row.id, row.place_id, "hide")}>
                        <button type="submit">Hide this listing</button>
                      </form>
                    </div>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      )}
    </main>
  );
}
