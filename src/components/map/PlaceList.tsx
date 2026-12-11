"use client";

import { NEARBY_PLACE_LIMIT, type NearbyPlace } from "../../lib/supabase/places";
import { categoryById, categoryLabel } from "../../lib/catalog";
import { formatPrice } from "../../lib/price";
import { isOpenAt, nextOpenLabel } from "../../lib/hours";

interface Props {
  places: NearbyPlace[];
  onSelect: (place: NearbyPlace) => void;
  /** The query ran out of places, so this is the nearest of them. */
  truncated?: boolean;
}

export function PlaceList({ places, onSelect, truncated }: Props) {
  return (
    <>
      {truncated ? (
        <p className="place-list-note">
          We looked at the nearest {NEARBY_PLACE_LIMIT.toLocaleString()} places. Narrow the
          filters to see the ones that match.
        </p>
      ) : null}
      {places.length === 0 ? (
        <div className="place-list empty">
          <p>Nothing here yet.</p>
          <p>Are you the owner of a place in this area? Send us a message and we will put it on the map.</p>
        </div>
      ) : (
        <ul className="place-list">
          {places.map((place) => {
            const open = isOpenAt(place.hours, new Date());
            const status = open === null ? null : open ? "Open now" : nextOpenLabel(place.hours, new Date());
            return (
              <li key={place.id}>
                <button type="button" onClick={() => onSelect(place)}>
                  <span className="place-name">
                    <span
                      className="place-dot"
                      style={{ background: categoryById(place.category).color }}
                      aria-hidden="true"
                    />
                    {place.name}
                    {place.owner_claimed ? <span title="Listed by owner">✓</span> : null}
                  </span>
                  <span className="place-meta">
                    {categoryLabel(place.category)} · {formatPrice(place.price_min, place.price_max, place.price_unit)}
                  </span>
                  <span className="place-meta">
                    {status ?? ""}
                    {place.distance_m != null ? " · " + (place.distance_m / 1000).toFixed(1) + " km" : ""}
                  </span>
                  {place.landmark ? <span className="place-meta">{place.landmark}</span> : null}
                </button>
              </li>
            );
          })}
        </ul>
      )}
    </>
  );
}
