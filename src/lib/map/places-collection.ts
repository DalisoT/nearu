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

/**
 * The radius of a bubble.
 *
 * The bubble grows with the number of places in it, but it stops growing.
 * A bubble for three hundred places would cover half the screen, and the
 * number on it would be too small to read.
 */
export function clusterRadius(count: number): number {
  if (count < 10) return 16;
  if (count < 50) return 22;
  if (count < 200) return 28;
  return 34;
}
