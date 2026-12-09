"use client";

import { useEffect, useState } from "react";

// The offline pack is the archive the map is reading. The country is split
// into one archive per province, and the one that is saved is the province
// on screen, because that is the one the reader is standing in.
interface Props {
  /** The archive to save. Without one the default pack is saved. */
  url?: string;
}

const DEFAULT_ARCHIVE = (process.env.NEXT_PUBLIC_OFFLINE_PMTILES_URL ?? "").trim();

export function OfflineMapButton({ url }: Props) {
  const [status, setStatus] = useState("");

  // The pack that is saved is the province the map is showing, because that is
  // the one the reader is standing in.
  function archiveUrl(): string {
    const value = (url ?? DEFAULT_ARCHIVE).trim();
    if (!value) return "";
    return /^https?:\/\//i.test(value) ? value : "https://" + value;
  }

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
  }, [url]);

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
      <button type="button" onClick={download}>Save this province for offline use</button>
      {status ? <p role="status">{status}</p> : null}
    </div>
  );
}
