"use client";

import { useEffect, useState } from "react";

// The offline pack is the same archive the map reads through the pmtiles
// protocol, so the copy the service worker caches is the copy the map asks
// for with its range requests.
const ARCHIVE_URL = (process.env.NEXT_PUBLIC_PMTILES_URL ?? "").trim();

function archiveUrl(): string {
  if (!ARCHIVE_URL) return "";
  return /^https?:\/\//i.test(ARCHIVE_URL) ? ARCHIVE_URL : "https://" + ARCHIVE_URL;
}

export function OfflineMapButton() {
  const [status, setStatus] = useState("");

  // The service worker reports back when the download has finished, so the
  // status line never claims a map that is not saved yet.
  useEffect(() => {
    if (!("serviceWorker" in navigator)) return;
    const onMessage = (event: MessageEvent) => {
      const data = event.data;
      if (!data || data.type !== "PREFETCH_TILES_DONE") return;
      if (data.url !== archiveUrl()) return;
      setStatus(data.ok ? "Map saved for offline use" : "The map could not be downloaded");
    };
    navigator.serviceWorker.addEventListener("message", onMessage);
    return () => navigator.serviceWorker.removeEventListener("message", onMessage);
  }, []);

  async function download() {
    const url = archiveUrl();
    if (!url) {
      setStatus("Offline maps are not available yet");
      return;
    }

    setStatus("Downloading the map…");
    const registration = await navigator.serviceWorker?.ready;
    if (!registration || !registration.active) {
      setStatus("Offline maps are not available in this browser");
      return;
    }
    registration.active.postMessage({ type: "PREFETCH_TILES", url });
  }

  return (
    <div className="offline-map">
      <button type="button" onClick={download}>Download offline map</button>
      {status ? <p role="status">{status}</p> : null}
    </div>
  );
}
