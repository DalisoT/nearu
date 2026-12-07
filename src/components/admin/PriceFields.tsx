"use client";

import { PRICE_UNITS } from "../../lib/catalog";

interface Props {
  priceMin: number | null;
  priceMax: number | null;
  priceUnit: string | null;
  onChange: (priceMin: number | null, priceMax: number | null, priceUnit: string | null) => void;
}

export function PriceFields({ priceMin, priceMax, priceUnit, onChange }: Props) {
  return (
    <section className="price-fields">
      <h2>Price</h2>
      <label>
        From (K)
        <input
          type="number"
          min={0}
          value={priceMin ?? ""}
          onChange={(event) => onChange(event.target.value ? Number(event.target.value) : null, priceMax, priceUnit)}
        />
      </label>
      <label>
        To (K)
        <input
          type="number"
          min={0}
          value={priceMax ?? ""}
          onChange={(event) => onChange(priceMin, event.target.value ? Number(event.target.value) : null, priceUnit)}
        />
      </label>
      <label>
        Per
        <select value={priceUnit ?? ""} onChange={(event) => onChange(priceMin, priceMax, event.target.value || null)}>
          <option value="">Not stated</option>
          {PRICE_UNITS.map((unit) => (
            <option key={unit.id} value={unit.id}>{unit.label}</option>
          ))}
        </select>
      </label>
    </section>
  );
}
