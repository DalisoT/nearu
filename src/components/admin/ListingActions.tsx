"use client";

import { useState } from "react";
import { publishPlace, hidePlace } from "../../app/admin/(protected)/actions";

/**
 * The one thing the operator does to a finished listing: put it on the map.
 *
 * Everything else was decided before the listing was saved, so the button
 * says what it does and then says what happened. A listing without a pin
 * is refused by the server, because a pin is what makes a listing useful.
 */
export function ListingActions({ placeId, status }: { placeId: string; status: string }) {
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState("");

  async function run(
    action: () => Promise<{ ok: boolean; error?: string }>,
    label: string
  ) {
    setBusy(true);
    setNote("");
    try {
      const result = await action();
      setNote(result.ok ? label : (result.error ?? "Failed"));
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="row-actions">
      {status === "live" ? (
        <button
          type="button"
          className="hide"
          disabled={busy}
          onClick={() => run(() => hidePlace(placeId), "Hidden")}
        >
          Hide
        </button>
      ) : (
        <button
          type="button"
          className="publish"
          disabled={busy}
          onClick={() => run(() => publishPlace(placeId), "Published")}
        >
          Publish
        </button>
      )}
      {note ? <span className="note">{note}</span> : null}
    </div>
  );
}
