import { createAdminClient } from "../../../lib/supabase/admin";
import { categoryLabel } from "../../../lib/catalog";
import { formatPrice } from "../../../lib/price";
import { ListingActions } from "../../../components/admin/ListingActions";

export const dynamic = "force-dynamic";

export default async function AdminHomePage() {
  const admin = createAdminClient();
  const { data } = await admin
    .from("places")
    .select("id, name, category, status, owner_claimed, price_min, price_max, price_unit, created_at")
    .order("created_at", { ascending: false })
    .limit(50);

  // The queue is the point of this page. A draft is a listing that is done
  // but not on the map yet, so drafts come first and the operator knows
  // exactly what is waiting for them.
  const rows = [...(data ?? [])].sort((a, b) => {
    const rank = (row: { status: string }) => (row.status === "draft" ? 0 : row.status === "live" ? 1 : 2);
    return rank(a) - rank(b);
  });

  const live = rows.filter((row) => row.status === "live").length;
  const claimed = rows.filter((row) => row.owner_claimed).length;

  // How many listings are waiting for a decision. A reported listing is off
  // the map, so this is the number of businesses that are invisible right
  // now because a visitor said something.
  // The drafts are the places that are done but not on the map yet.
  const { count: drafts } = await admin
    .from("places")
    .select("id", { count: "exact", head: true })
    .eq("status", "draft");

  const { count: waiting } = await admin
    .from("reports")
    .select("id", { count: "exact", head: true })
    .is("resolved_at", null);

  const reports = waiting ?? 0;

  return (
    <main className="admin-home">
      <h1>Nearu admin</h1>
      <p>The whole job is in here: take an owner’s message, make a listing, put it on the map.</p>

      <section className="stat-strip">
        <div className="stat">
          <span className="stat-value">{live}</span>
          <span className="stat-label">live listings</span>
        </div>
        <div className="stat">
          <span className="stat-value">{drafts ?? 0}</span>
          <span className="stat-label">drafts to review</span>
        </div>
        <div className="stat">
          <span className="stat-value">{claimed}</span>
          <span className="stat-label">claimed by owners</span>
        </div>
        <div className="stat">
          <span className="stat-value">{reports}</span>
          <span className="stat-label">waiting for a decision</span>
        </div>
      </section>

      <div className="admin-actions">
        <a className="action primary" href="/admin/new">Add a listing</a>
        <a className={"action" + ((drafts ?? 0) ? "" : " subtle")} href="/admin/queue">
          Review the queue
        </a>
        <a className={"action" + (reports ? "" : " subtle")} href="/admin/reports">
          Open the moderation queue
        </a>
      </div>

      {rows.length === 0 ? (
        <div className="empty">
          <p>No listings yet.</p>
          <p>
            The first one comes from a WhatsApp message. Paste it into New listing and the name,
            the phone, the pin and the price fill themselves in.
          </p>
        </div>
      ) : (
        <section>
          <h2>Listings</h2>
          <table>
            <thead>
              <tr>
                <th>Name</th>
                <th>Category</th>
                <th>Price</th>
                <th>Status</th>
                <th>Owner</th>
                <th>Action</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((row) => (
                <tr key={row.id}>
                  <td>{row.name}</td>
                  <td>{categoryLabel(row.category)}</td>
                  <td>{formatPrice(row.price_min, row.price_max, row.price_unit)}</td>
                  <td>{row.status}</td>
                  <td>{row.owner_claimed ? "claimed" : ""}</td>
                  <td>
                    <ListingActions placeId={row.id} status={row.status} />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </section>
      )}
    </main>
  );
}
