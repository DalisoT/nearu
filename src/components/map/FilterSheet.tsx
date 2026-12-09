"use client";

import { ATTRIBUTES, CATEGORIES, PRICE_BANDS, type CategoryId, type PriceBandId } from "../../lib/catalog";

export interface FilterState {
  categories: CategoryId[];
  priceBands: PriceBandId[];
  attributes: string[];
  openNow: boolean;
  radiusKm: number;
}

interface Props {
  filters: FilterState;
  onChange: (filters: FilterState) => void;
}

export function FilterSheet({ filters, onChange }: Props) {
  const toggleCategory = (id: CategoryId) => {
    const next = filters.categories.includes(id)
      ? filters.categories.filter((value) => value !== id)
      : [...filters.categories, id];
    onChange({ ...filters, categories: next });
  };

  const togglePrice = (id: PriceBandId) => {
    const next = filters.priceBands.includes(id)
      ? filters.priceBands.filter((value) => value !== id)
      : [...filters.priceBands, id];
    onChange({ ...filters, priceBands: next });
  };

  const toggleAttribute = (id: string) => {
    const next = filters.attributes.includes(id)
      ? filters.attributes.filter((value) => value !== id)
      : [...filters.attributes, id];
    onChange({ ...filters, attributes: next });
  };

  return (
    <div className="filters">
      <p className="filter-label">Type</p>
      <div className="filters-row" role="group" aria-label="Category">
        {CATEGORIES.map((category) => (
          <button
            key={category.id}
            type="button"
            aria-pressed={filters.categories.includes(category.id)}
            onClick={() => toggleCategory(category.id)}
            style={{
              border: "1px solid #E2E7E5",
              borderRadius: 999,
              padding: "6px 12px",
              background: filters.categories.includes(category.id) ? category.color : "#fff",
              color: filters.categories.includes(category.id) ? "#fff" : "#16211E"
            }}
          >
            {category.label}
          </button>
        ))}
      </div>

      <p className="filter-label">Price</p>
      <div className="filters-row" role="group" aria-label="Price">
        {PRICE_BANDS.filter((band) => band.id !== "unknown").map((band) => (
          <button
            key={band.id}
            type="button"
            aria-pressed={filters.priceBands.includes(band.id)}
            onClick={() => togglePrice(band.id)}
          >
            {band.label}
          </button>
        ))}
      </div>

      <p className="filter-label">Features</p>
      <div className="filters-row" role="group" aria-label="Facilities">
        {ATTRIBUTES.map((attribute) => (
          <button
            key={attribute.id}
            type="button"
            aria-pressed={filters.attributes.includes(attribute.id)}
            onClick={() => toggleAttribute(attribute.id)}
          >
            {attribute.label}
          </button>
        ))}
      </div>

      <div className="filter-toggles">
        <label className="filter-toggle">
          <input
            type="checkbox"
            checked={filters.openNow}
            onChange={(event) => onChange({ ...filters, openNow: event.target.checked })}
          />
          Open now
        </label>

        <label className="filter-toggle">
          Within {filters.radiusKm} km
          <input
            type="range"
            min={1}
            max={150}
            step={1}
            value={filters.radiusKm}
            onChange={(event) => onChange({ ...filters, radiusKm: Number(event.target.value) })}
          />
        </label>
      </div>
    </div>
  );
}
