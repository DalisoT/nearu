import { requireAdmin } from "../../../lib/admin-auth";

export default async function AdminLayout({ children }: { children: React.ReactNode }) {
  await requireAdmin();
  return (
    <div className="admin">
      <nav className="admin-bar">
        <a href="/admin">Listings</a>
        <a href="/admin/queue">Queue</a>
        <a href="/admin/reports">Reports</a>
        <a href="/admin/new">New listing</a>
        <form action="/admin/logout" method="post">
          <button type="submit">Sign out</button>
        </form>
      </nav>
      {children}
    </div>
  );
}
