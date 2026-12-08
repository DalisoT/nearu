"use client";

import { useState } from "react";
import { CATEGORIES } from "../../../../lib/catalog";
import { parseIntakeMessage } from "../../../../lib/intake/parse";
import { saveDraft } from "../actions";
import { IntakeBox } from "../../../../components/admin/IntakeBox";
import { PinPicker } from "../../../../components/admin/PinPicker";
import { PriceFields } from "../../../../components/admin/PriceFields";
import { HoursPicker } from "../../../../components/admin/HoursPicker";
import { AttributePicker } from "../../../../components/admin/AttributePicker";
import { PhotoUploader } from "../../../../components/admin/PhotoUploader";
import { PublishBar } from "../../../../components/admin/PublishBar";
import { EventForm } from "../../../../components/admin/EventForm";
import type { WeekHours } from "../../../../lib/hours";

export default function NewPlacePage() {
  const [placeId, setPlaceId] = useState<string | null>(null);
  const [status, setStatus] = useState("draft");
  const [name, setName] = useState("");
  const [category, setCategory] = useState("other");
  const [lat, setLat] = useState(-15.3875);
  const [lng, setLng] = useState(28.3228);
  const [landmark, setLandmark] = useState("");
  const [area, setArea] = useState("");
  const [phone, setPhone] = useState("");
  const [priceMin, setPriceMin] = useState<number | null>(null);
  const [priceMax, setPriceMax] = useState<number | null>(null);
  const [priceUnit, setPriceUnit] = useState<string | null>(null);
  const [hours, setHours] = useState<WeekHours>({});
  const [attributes, setAttributes] = useState<string[]>([]);
  const [error, setError] = useState("");
  const [warning, setWarning] = useState("");

  async function persist() {
    const result = await saveDraft({
      id: placeId ?? undefined,
      name,
      category,
      lat,
      lng,
      area,
      landmark,
      phone,
      whatsapp: phone,
      priceMin,
      priceMax,
      priceUnit,
      hours,
      attributes: Object.fromEntries(attributes.map((id) => [id, true]))
    });
    if (!result.ok) {
      setError(result.error ?? "Could not save");
      return;
    }
    setPlaceId(result.id ?? null);
    setStatus("draft");
    setError("");
    setWarning(result.warning ?? "");
  }

  return (
    <main className="publish-tool">
      <h1>New listing</h1>
      <IntakeBox
        onDraft={(draft) => {
          if (draft.name) setName(draft.name);
          if (draft.phone) setPhone(draft.phone);
          if (draft.lat !== undefined) setLat(draft.lat);
          if (draft.lng !== undefined) setLng(draft.lng);
          if (draft.priceMin !== undefined) setPriceMin(draft.priceMin);
          if (draft.priceMax !== undefined) setPriceMax(draft.priceMax);
        }}
      />

      <section className="basics">
        <h2>Basics</h2>
        <label>
          Name
          <input value={name} onChange={(event) => setName(event.target.value)} />
        </label>
        <label>
          Category
          <select value={category} onChange={(event) => setCategory(event.target.value)}>
            {CATEGORIES.map((item) => (
              <option key={item.id} value={item.id}>{item.label}</option>
            ))}
          </select>
        </label>
        <label>
          Area
          <input value={area} onChange={(event) => setArea(event.target.value)} placeholder="Kabulonga" />
        </label>
        <label>
          Landmark
          <input value={landmark} onChange={(event) => setLandmark(event.target.value)} placeholder="after the Manda Road turnoff" />
        </label>
        <label>
          Phone
          <input value={phone} onChange={(event) => setPhone(event.target.value)} placeholder="0971234567" />
        </label>
      </section>

      <PinPicker lat={lat} lng={lng} onChange={(nextLat, nextLng) => { setLat(nextLat); setLng(nextLng); }} />
      <PriceFields
        priceMin={priceMin}
        priceMax={priceMax}
        priceUnit={priceUnit}
        onChange={(min, max, unit) => { setPriceMin(min); setPriceMax(max); setPriceUnit(unit); }}
      />
      <HoursPicker hours={hours} onChange={setHours} />
      <AttributePicker selected={attributes} onChange={setAttributes} />

      <section className="save-bar">
        <button type="button" onClick={persist}>Save draft</button>
        {error ? <p role="alert">{error}</p> : null}
        {warning ? <p role="status">{warning}</p> : null}
      </section>

      {placeId ? (
        <>
          <PhotoUploader placeId={placeId} />
          <PublishBar placeId={placeId} status={status} />
          <EventForm placeId={placeId} />
        </>
      ) : (
        <p className="hint">Save the draft first, then add photos and publish.</p>
      )}
    </main>
  );
}
