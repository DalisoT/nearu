"use client";

import { useState } from "react";
import { claimLink } from "../../lib/whatsapp";

interface Props {
  placeId: string;
  claimed: boolean;
}

export function ClaimPanel({ placeId, claimed }: Props) {
  const [open, setOpen] = useState(false);
  if (claimed) {
    return <p className="claim-panel">Listed by the owner ✓</p>;
  }
  if (!open) {
    return (
      <button type="button" className="claim-panel" onClick={() => setOpen(true)}>
        Are you the owner? Claim this listing
      </button>
    );
  }
  return (
    <div className="claim-panel open">
      <p>
        Send us a message and we will send you a link to update your hours, prices and photos.
        No app, no account.
      </p>
      <a href={claimLink(placeId)}>Message us on WhatsApp</a>
    </div>
  );
}
