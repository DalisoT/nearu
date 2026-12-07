"use client";

import { HOUR_PRESETS, type WeekHours } from "../../lib/hours";

interface Props {
  hours: WeekHours;
  onChange: (hours: WeekHours) => void;
}

export function HoursPicker({ hours, onChange }: Props) {
  return (
    <section className="hours-picker">
      <h2>Opening hours</h2>
      <select
        value=""
        onChange={(event) => {
          const preset = HOUR_PRESETS.find((p) => p.id === event.target.value);
          if (preset) onChange(preset.hours);
        }}
      >
        <option value="">Choose a preset…</option>
        {HOUR_PRESETS.map((preset) => (
          <option key={preset.id} value={preset.id}>{preset.label}</option>
        ))}
      </select>
      {Object.entries(hours).length > 0 ? (
        <ul className="hours-summary">
          {Object.entries(hours).map(([day, window]) => (
            <li key={day}>{day}: {window.open} – {window.close}</li>
          ))}
        </ul>
      ) : (
        <p className="hint">No hours yet. Listings with no hours are never filtered out by the Open now filter.</p>
      )}
    </section>
  );
}
