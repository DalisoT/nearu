"use client";

import { useState } from "react";
import { PROVINCES, type Province } from "../../lib/provinces";

interface Props {
  /** The province the map is looking at, once one has been chosen. */
  current: string | null;
  onPick: (province: Province) => void;
}

/**
 * Choose where on the map to look.
 *
 * The country is too big to show at once and too big to search, so the map
 * opens on Lusaka and the picker moves it to a province. A province is named
 * by its capital, because that is where the businesses are.
 */
export function ProvincePicker({ current, onPick }: Props) {
  const [open, setOpen] = useState(false);

  return (
    <div className="province-picker">
      <button
        type="button"
        className="province-button"
        aria-expanded={open}
        onClick={() => setOpen((value) => !value)}
      >
        {current ?? "Choose a province"}
      </button>
      {open ? (
        <ul className="province-list">
          {PROVINCES.map((province) => (
            <li key={province.id}>
              <button
                type="button"
                onClick={() => {
                  onPick(province);
                  setOpen(false);
                }}
              >
                {province.name}
              </button>
            </li>
          ))}
        </ul>
      ) : null}
    </div>
  );
}
