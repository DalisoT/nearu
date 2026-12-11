import type { NearbyPlace } from "../supabase/places";
import { categoryById } from "../catalog";

/**
 * What every pin carries.
 *
 * The id is what a click is matched on, and the category is what gives the
 * pin its colour and its name.
 */
export interface PlaceProperties {
  id: string;
  category: string;
  label: string;
}

/**
 * The pins, as the map wants them.
 *
 * The coordinates are longitude first, because that is the order the map
 * reads them in.
 */
export function placesCollection(
  places: NearbyPlace[]
): GeoJSON.FeatureCollection<GeoJSON.Point, PlaceProperties> {
  return {
    type: "FeatureCollection",
    features: places.map((place) => ({
      type: "Feature",
      geometry: { type: "Point", coordinates: [place.lng, place.lat] },
      properties: {
        id: place.id,
        category: place.category,
        label: categoryById(place.category).label
      }
    }))
  };
}

/** The size of a bubble with fewer than ten places in it. */
export const CLUSTER_BASE_RADIUS = 16;

/**
 * Where the bubble grows, and how big it gets.
 *
 * The bubble grows with the number of places in it, but it stops growing. A
 * bubble for three hundred places would cover half the screen, and the number
 * on it would be too small to read.
 *
 * The map reads the same table, so there is one answer to how big a bubble
 * is and not two that can drift apart.
 */
export const CLUSTER_RADIUS_STEPS: [number, number][] = [
  [10, 22],
  [50, 28],
  [200, 34]
];

/** The radius of a bubble. */
export function clusterRadius(count: number): number {
  let radius = CLUSTER_BASE_RADIUS;
  for (const [cut, size] of CLUSTER_RADIUS_STEPS) {
    if (count >= cut) radius = size;
  }
  return radius;
}
