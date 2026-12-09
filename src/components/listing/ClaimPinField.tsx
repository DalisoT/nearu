"use client";

import { useState } from "react";
import { PinPicker } from "../admin/PinPicker";

interface Props {
  lat: number;
  lng: number;
  /** The archive to draw. A listing outside Lusaka needs its own province. */
  archiveUrl?: string;
}

/**
 * The pin the owner puts on their own gate.
 *
 * The owner knows where their door is and the map does not. A WhatsApp
 * location is a fix from the phone, which at a lodge can be a hundred metres
 * from the gate, so the owner is asked to move it once. Nobody else can do
 * it better than they can.
 */
export function ClaimPinField({ lat, lng, archiveUrl }: Props) {
  const [position, setPosition] = useState({ lat, lng });
  const [moved, setMoved] = useState(false);

  return (
    <div className="claim-pin">
      <input type="hidden" name="lat" value={position.lat} />
      <input type="hidden" name="lng" value={position.lng} />
      <PinPicker
        lat={position.lat}
        lng={position.lng}
        archiveUrl={archiveUrl}
        title="Move the pin to your gate"
        clickToMove
        onChange={(nextLat, nextLng) => {
          setPosition({ lat: nextLat, lng: nextLng });
          setMoved(true);
        }}
      />
      <p className="hint">
        {moved
          ? "Thank you. The pin is where you put it."
          : "Drag the pin onto the gate or the door. If you leave it where it is, we keep the one we have."}
      </p>
    </div>
  );
}
