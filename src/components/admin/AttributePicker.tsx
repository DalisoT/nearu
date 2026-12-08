"use client";

import { ATTRIBUTES } from "../../lib/catalog";

interface Props {
  selected: string[];
  onChange: (selected: string[]) => void;
}

/**
 * The facility chips.
 *
 * These are the same ten attributes the public filter offers, so a listing
 * that says it has a pool is findable by a visitor who ticks "Pool". Before
 * this control existed the filter always returned nothing, because no
 * listing ever carried an attribute.
 */
export function AttributePicker({ selected, onChange }: Props) {
  const toggle = (id: string) => {
    onChange(selected.includes(id) ? selected.filter((value) => value !== id) : [...selected, id]);
  };

  return (
    <section className="attribute-picker">
      <h2>Facilities</h2>
      <div className="filters-row" role="group" aria-label="Facilities">
        {ATTRIBUTES.map((attribute) => (
          <button
            key={attribute.id}
            type="button"
            aria-pressed={selected.includes(attribute.id)}
            onClick={() => toggle(attribute.id)}
          >
            {attribute.label}
          </button>
        ))}
      </div>
      <p className="hint">
        Tick only what is really there. Visitors filter the map on these, and a tick that is not true sends
        them to the wrong door.
      </p>
    </section>
  );
}
