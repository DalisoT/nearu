"use client";

import { callLink, claimLink, directionsLink, shareLink, whatsappLink } from "../../lib/whatsapp";

interface Props {
  id: string;
  name: string;
  slug: string;
  phone: string | null;
  whatsapp: string | null;
  lat: number;
  lng: number;
}

export function ActionBar({ id, name, slug, phone, whatsapp, lat, lng }: Props) {
  const url = typeof window === "undefined" ? "" : window.location.origin + "/p/" + slug;
  const target = whatsapp ?? phone;
  return (
    <div className="action-bar">
      {target ? (
        <a className="action primary" href={whatsappLink(target, "Hi " + name + ", I found you on Nearu.")}>
          WhatsApp
        </a>
      ) : null}
      {phone ? (
        <a className="action" href={callLink(phone)}>Call</a>
      ) : null}
      <a className="action" href={directionsLink(lat, lng)} target="_blank" rel="noreferrer">
        Directions
      </a>
      <a className="action" href={shareLink(url, name + " on Nearu")}>Share</a>
      <a className="action subtle" href={claimLink(id)}>Claim this place</a>
    </div>
  );
}
