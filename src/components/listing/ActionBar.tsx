"use client";

import { claimLink, shareLink } from "../../lib/whatsapp";
import { ReportButton } from "./ReportButton";

interface Props {
  id: string;
  name: string;
  slug: string;
  phone: string | null;
  whatsapp: string | null;
  lat: number;
  lng: number;
}

// Contact actions go through /go so the click is recorded before the redirect.
// The redirector resolves the phone number and the coordinates server side.
export function ActionBar({ id, name, slug, phone, whatsapp }: Props) {
  const url = typeof window === "undefined" ? "" : window.location.origin + "/p/" + slug;
  const contact = whatsapp ?? phone;
  return (
    <div className="action-bar">
      {contact ? (
        <a className="action primary" href={"/go/" + id + "?target=whatsapp"}>
          WhatsApp
        </a>
      ) : null}
      {phone ? (
        <a className="action" href={"/go/" + id + "?target=call"}>Call</a>
      ) : null}
      <a className="action" href={"/go/" + id + "?target=directions"} target="_blank" rel="noreferrer">
        Directions
      </a>
      <a className="action" href={shareLink(url, name + " on Nearu")}>Share</a>
      <a className="action subtle" href={claimLink(id)}>Claim this place</a>
      <ReportButton placeId={id} />
    </div>
  );
}
