"use client";

import { useState } from "react";
import { publishPlace, hidePlace, sendClaimLink } from "../../app/admin/(protected)/actions";

interface Props {
  placeId: string;
  status: string;
}

export function PublishBar({ placeId, status }: Props) {
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);
  const [current, setCurrent] = useState(status);

  async function run(
    action: () => Promise<{ ok: boolean; error?: string; link?: string }>,
    label: string,
    nextStatus?: string
  ) {
    setBusy(true);
    try {
      const result = await action();
      setMessage(result.ok ? label + " done" : (result.error ?? "Failed"));
      if (result.ok && nextStatus) setCurrent(nextStatus);
      if (result.link) setMessage(result.link);
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="publish-bar">
      <h2>Publish</h2>
      <p className="hint">
        Save the draft first. Publish only after the owner confirms the pin on WhatsApp.
      </p>
      <div className="publish-actions">
        <button type="button" disabled={busy} onClick={() => run(() => publishPlace(placeId), "Published", "live")}>
          Publish now
        </button>
        <button type="button" disabled={busy} onClick={() => run(() => hidePlace(placeId), "Hidden", "hidden")}>
          Hide
        </button>
        <button type="button" disabled={busy} onClick={() => run(() => sendClaimLink(placeId), "Claim link created")}>
          Create claim link
        </button>
      </div>
      <p role="status">{message}</p>
      <p className="hint">Current status: {current}</p>
    </section>
  );
}
