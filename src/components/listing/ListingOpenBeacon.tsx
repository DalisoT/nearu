"use client";

import { useEffect } from "react";

interface Props {
  placeId: string;
}

/**
 * Records that a listing was opened.
 *
 * This is the event the spec asks for, and the one the operator needs: a
 * listing with views and no enquiries is a bad listing. It is sent once, when
 * the page mounts, and it never blocks the page.
 */
export function ListingOpenBeacon({ placeId }: Props) {
  useEffect(() => {
    const body = JSON.stringify({ kind: "listing_open", placeId });
    try {
      if (typeof navigator.sendBeacon === "function") {
        navigator.sendBeacon("/api/event", new Blob([body], { type: "application/json" }));
        return;
      }
      void fetch("/api/event", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body,
        keepalive: true
      }).catch(() => undefined);
    } catch {
      // A beacon that fails is not worth an error on the listing page.
    }
  }, [placeId]);
  return null;
}
