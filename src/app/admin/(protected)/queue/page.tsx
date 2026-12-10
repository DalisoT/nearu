import { createAdminClient } from "../../../../lib/supabase/admin";
import { CATEGORIES } from "../../../../lib/catalog";
import { QueueTable, type QueueRow } from "../../../../components/admin/QueueTable";

export const dynamic = "force-dynamic";

/** How many drafts are on one page of the queue. */
const PAGE_SIZE = 100;

/** The link to a page of the queue, with the filters kept in it. */
function pageHref(page: number, filter: { category: string; area: string; q: string }): string {
  const params = new URLSearchParams();
  if (filter.category) params.set("category", filter.category);
  if (filter.area) params.set("area", filter.area);
  if (filter.q) params.set("q", filter.q);
  if (page > 1) params.set("page", String(page));
  const query = params.toString();
  return "/admin/queue" + (query ? "?" + query : "");
}

export default async function AdminQueuePage({
  searchParams
}: {
  searchParams: Promise<{ category?: string; area?: string; q?: string; page?: string }>;
}) {
  const admin = createAdminClient();
  const params = await searchParams;
  const category = CATEGORIES.some((entry) => entry.id === params.category) ? String(params.category) : "";
  const area = typeof params.area === "string" ? params.area : "";
  const q = typeof params.q === "string" ? params.q.trim() : "";
  const page = Math.max(1, Number(params.page) || 1);

  let query = admin
    .from("places")
    .select("id, name, category, area, lat, lng", { count: "exact" })
    .eq("status", "draft");
  if (category) query = query.eq("category", category);
  if (area) query = query.eq("area", area);
  if (q) query = query.ilike("name", "%" + q + "%");
  const { data, count, error } = await query
    .order("name")
    .range((page - 1) * PAGE_SIZE, page * PAGE_SIZE - 1);

  // The areas in the filter come from the drafts themselves, so the list is
  // never out of date with what is waiting. The read is paged, because the
  // server hands back a thousand rows at a time and there are thousands of
  // drafts now.
  const areaNames = new Set<string>();
  for (let from = 0; ; from += 1000) {
    const page = await admin
      .from("places")
      .select("area")
      .eq("status", "draft")
      .range(from, from + 999);
    if (page.error || !page.data || !page.data.length) break;
    for (const row of page.data) {
      if (row.area) areaNames.add(row.area);
    }
    if (page.data.length < 1000) break;
  }
  const areas = [...areaNames].sort();

  const rows: QueueRow[] = (data ?? []).map((row) => ({
    id: row.id,
    name: row.name,
    category: row.category,
    area: row.area
  }));
  const total = count ?? rows.length;

  return (
    <main className="admin-queue">
      <h1>Review queue</h1>
      <p>
        {total} draft{total === 1 ? "" : "s"} waiting. Nothing here is on the map until it is published.
      </p>

      <form className="queue-filters" method="get">
        <label>
          Search
          <input type="search" name="q" defaultValue={q} placeholder="Name of the place" />
        </label>
        <label>
          Category
          <select name="category" defaultValue={category}>
            <option value="">Every category</option>
            {CATEGORIES.map((entry) => (
              <option key={entry.id} value={entry.id}>{entry.label}</option>
            ))}
          </select>
        </label>
        <label>
          Area
          <select name="area" defaultValue={area}>
            <option value="">Every area</option>
            {areas.map((value) => (
              <option key={value} value={value}>{value}</option>
            ))}
          </select>
        </label>
        <button type="submit">Filter</button>
      </form>

      <QueueTable rows={rows} total={total} filter={{ category, area, q }} />

      <nav className="queue-pages">
        {page > 1 ? <a href={pageHref(page - 1, { category, area, q })}>Previous</a> : null}
        <span>
          Page {page} of {Math.max(1, Math.ceil(total / PAGE_SIZE))}
        </span>
        {page * PAGE_SIZE < total ? (
          <a href={pageHref(page + 1, { category, area, q })}>Next</a>
        ) : null}
      </nav>
    </main>
  );
}
