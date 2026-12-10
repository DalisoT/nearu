"use client";

import { useState } from "react";
import { deleteSelected, publishDrafts, publishSelected } from "../../app/admin/(protected)/actions";
import { categoryLabel } from "../../lib/catalog";

export interface QueueRow {
  id: string;
  name: string;
  category: string;
  area: string | null;
}

interface Props {
  rows: QueueRow[];
  total: number;
  filter: { category: string; area: string; q: string };
}

/**
 * The queue of places waiting to be looked at.
 *
 * The operator can tick the rows they are happy with, or publish everything
 * the filter is showing. The second one asks twice, because it puts a
 * thousand places on the map at once and that cannot be undone by hand.
 */
export function QueueTable({ rows, total, filter }: Props) {
  const [selected, setSelected] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState("");
  const [confirming, setConfirming] = useState(false);

  const allChecked = rows.length > 0 && selected.length === rows.length;

  function toggle(id: string) {
    setSelected((current) =>
      current.includes(id) ? current.filter((value) => value !== id) : [...current, id]
    );
  }

  async function run(
    action: () => Promise<{ ok: boolean; count?: number; error?: string }>,
    label: string
  ) {
    setBusy(true);
    setNote("");
    try {
      const result = await action();
      if (!result.ok) {
        setNote(result.error ?? "That did not work");
        return;
      }
      setNote(label + " " + (result.count ?? 0));
      setSelected([]);
      setConfirming(false);
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="queue-box">
      <div className="queue-actions">
        <button
          type="button"
          className="primary"
          disabled={busy || !selected.length}
          onClick={() => run(() => publishSelected(selected), "Published")}
        >
          Publish selected ({selected.length})
        </button>
        <button
          type="button"
          className="danger"
          disabled={busy || !selected.length}
          onClick={() => run(() => deleteSelected(selected), "Deleted")}
        >
          Delete selected ({selected.length})
        </button>
        {confirming ? (
          <>
            <button
              type="button"
              className="primary"
              disabled={busy}
              onClick={() => run(() => publishDrafts(filter), "Published")}
            >
              Yes, publish all {total}
            </button>
            <button type="button" disabled={busy} onClick={() => setConfirming(false)}>
              Cancel
            </button>
          </>
        ) : (
          <button type="button" disabled={busy} onClick={() => setConfirming(true)}>
            Publish everything in this filter ({total})
          </button>
        )}
      </div>

      {rows.length === 0 ? (
        <div className="empty">
          <p>Nothing is waiting.</p>
          <p>The queue is empty. That is a good thing.</p>
        </div>
      ) : (
        <table>
          <thead>
            <tr>
              <th className="tick">
                <input
                  type="checkbox"
                  checked={allChecked}
                  onChange={() =>
                    setSelected(allChecked ? [] : rows.map((row) => row.id))
                  }
                  aria-label="Select every row on this page"
                />
              </th>
              <th>Name</th>
              <th>Category</th>
              <th>Area</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((row) => (
              <tr key={row.id}>
                <td className="tick">
                  <input
                    type="checkbox"
                    checked={selected.includes(row.id)}
                    onChange={() => toggle(row.id)}
                    aria-label={"Select " + row.name}
                  />
                </td>
                <td>{row.name}</td>
                <td>{categoryLabel(row.category)}</td>
                <td>{row.area ?? ""}</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}

      <p role="status">{note}</p>
    </section>
  );
}
