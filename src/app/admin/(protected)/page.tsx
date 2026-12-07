import { createAdminClient } from "../../../lib/supabase/admin";
import { categoryLabel } from "../../../lib/catalog";
import { formatPrice } from "../../../lib/price";

export const dynamic = "force-dynamic";

export default async function AdminHomePage() {
  const admin = createAdminClient();
  const { data } = await admin
    .from("places")
    .select("id, name, category, status, owner_claimed, price_min, price_max, price_unit, created_at")
    .order("created_at", { ascending: false })
    .limit(50);

  const rows = data ?? [];
  const live = rows.filter((row) => row.status === "live").length;
  const claimed = rows.filter((row) => row.owner_claimed).length;

  return (
    <main className="admin-home">
      <h1>Nearu admin</h1>
      <p>{live} live of {rows.length} recent listings, {claimed} claimed by owners.</p>
      <p><a href="/admin/new">Add a listing</a></p>
      <table>
        <tbody>
          {rows.map((row) => (
            <tr key={row.id}>
              <td>{row.name}</td>
              <td>{categoryLabel(row.category)}</td>
              <td>{formatPrice(row.price_min, row.price_max, row.price_unit)}</td>
              <td>{row.status}</td>
              <td>{row.owner_claimed ? "claimed" : ""}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </main>
  );
}
