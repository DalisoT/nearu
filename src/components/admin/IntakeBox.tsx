"use client";

import { parseIntakeMessage } from "../../lib/intake/parse";

interface Props {
  onDraft: (draft: ReturnType<typeof parseIntakeMessage>) => void;
}

export function IntakeBox({ onDraft }: Props) {
  return (
    <section className="intake-box">
      <h2>1. Paste the owner&apos;s WhatsApp message</h2>
      <textarea
        rows={7}
        placeholder={"Name of my place: Manda Hills Lodge\nhttps://maps.google.com/?q=place/Manda+Hills/@-15.4172,28.3745,17z\nRooms K350 - K600 a night\nWhatsApp 0971234567"}
        onBlur={(event) => {
          if (event.target.value.trim().length > 0) onDraft(parseIntakeMessage(event.target.value));
        }}
      />
      <p className="hint">
        Paste the message the owner sent. Name, phone, pin and price are filled in for you. Then check
        them. If they sent their place as a location, open it, copy the map link from there and
        paste that in as well.
      </p>
    </section>
  );
}
