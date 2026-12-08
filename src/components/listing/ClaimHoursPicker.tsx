"use client";

import { useState } from "react";
import { DAY_ORDER, HOUR_PRESETS, type DayKey, type WeekHours } from "../../lib/hours";

const DAY_LABELS: Record<DayKey, string> = {
  mon: "Monday",
  tue: "Tuesday",
  wed: "Wednesday",
  thu: "Thursday",
  fri: "Friday",
  sat: "Saturday",
  sun: "Sunday"
};

interface Props {
  initialHours: WeekHours;
}

/**
 * The hours control on the owner claim form.
 *
 * The owner picks one of the presets the rest of the app uses, or overrides
 * any single day. The week is serialised into a hidden field and validated on
 * the server before it is stored, so what the owner types here can never
 * break the open now filter.
 *
 * The times are plain text rather than a time picker because "24:00" means
 * midnight and a browser time input does not accept it.
 */
export function ClaimHoursPicker({ initialHours }: Props) {
  const [hours, setHours] = useState<WeekHours>(initialHours);
  const [presetId, setPresetId] = useState("");

  function applyPreset(id: string) {
    setPresetId(id);
    const preset = HOUR_PRESETS.find((candidate) => candidate.id === id);
    if (preset) setHours(preset.hours);
  }

  function setDay(day: DayKey, open: string, close: string) {
    setPresetId("");
    setHours((current) => {
      const next: WeekHours = { ...current };
      if (open === "" && close === "") {
        delete next[day];
        return next;
      }
      next[day] = { open, close };
      return next;
    });
  }

  return (
    <div className="claim-hours">
      <label>
        Opening hours
        <select value={presetId} onChange={(event) => applyPreset(event.target.value)}>
          <option value="">Choose a preset…</option>
          {HOUR_PRESETS.map((preset) => (
            <option key={preset.id} value={preset.id}>{preset.label}</option>
          ))}
        </select>
      </label>

      <input type="hidden" name="hours" value={JSON.stringify(hours)} />

      <div className="claim-hours-days">
        {DAY_ORDER.map((day) => {
          const entry = hours[day];
          return (
            <div className="claim-hours-day" key={day}>
              <span className="claim-hours-label">{DAY_LABELS[day]}</span>
              <input
                type="text"
                inputMode="numeric"
                pattern="[0-9]{1,2}:[0-9]{2}"
                placeholder="08:00"
                aria-label={DAY_LABELS[day] + " opening time"}
                value={entry?.open ?? ""}
                onChange={(event) => setDay(day, event.target.value, entry?.close ?? "")}
              />
              <input
                type="text"
                inputMode="numeric"
                pattern="[0-9]{1,2}:[0-9]{2}"
                placeholder="22:00"
                aria-label={DAY_LABELS[day] + " closing time"}
                value={entry?.close ?? ""}
                onChange={(event) => setDay(day, entry?.open ?? "", event.target.value)}
              />
            </div>
          );
        })}
      </div>

      <p className="hint">
        Pick a preset, or set each day yourself. Leave a day empty if you are closed then. Use 24:00 for
        midnight.
      </p>
    </div>
  );
}
