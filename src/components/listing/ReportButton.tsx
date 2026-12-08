"use client";

import { useState } from "react";
import { REPORT_REASONS } from "../../lib/reports";

interface Props {
  placeId: string;
}

/**
 * The report action on a listing.
 *
 * A visitor picks what is wrong. The row goes to the reports table through
 * the public client, so the anonymous insert policy governs it, and the
 * listing is marked as reported for review.
 */
export function ReportButton({ placeId }: Props) {
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [status, setStatus] = useState("");

  async function report(reason: string) {
    setBusy(true);
    try {
      const response = await fetch("/api/report", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ placeId, reason, reporterToken: reporterToken() })
      });
      const data = await response.json().catch(() => ({}));
      if (!response.ok) {
        setStatus(data?.error ?? "We could not send that report. Try again later.");
        return;
      }
      setOpen(false);
      setStatus("Thanks. We will look at this listing.");
    } catch {
      setStatus("We could not send that report. Try again later.");
    } finally {
      setBusy(false);
    }
  }

  if (!open) {
    return (
      <div className="report-panel">
        <button type="button" className="action subtle" onClick={() => setOpen(true)}>
          Report this place
        </button>
        {status ? <p role="status">{status}</p> : null}
      </div>
    );
  }

  return (
    <div className="report-panel open">
      <p>What is wrong with this listing?</p>
      <ul className="report-reasons">
        {REPORT_REASONS.map((reason) => (
          <li key={reason.id}>
            <button type="button" disabled={busy} onClick={() => report(reason.id)}>
              {reason.label}
            </button>
          </li>
        ))}
      </ul>
      <button type="button" className="action subtle" onClick={() => setOpen(false)} disabled={busy}>
        Cancel
      </button>
      {status ? <p role="status">{status}</p> : null}
    </div>
  );
}

/**
 * A random id kept on the device, so the moderation queue can tell one
 * visitor from another without knowing who they are.
 */
function reporterToken(): string {
  try {
    const stored = window.localStorage.getItem("nearu_reporter");
    if (stored) return stored;
    const fresh = "r-" + Math.random().toString(36).slice(2) + Date.now().toString(36);
    window.localStorage.setItem("nearu_reporter", fresh);
    return fresh;
  } catch {
    return "";
  }
}
