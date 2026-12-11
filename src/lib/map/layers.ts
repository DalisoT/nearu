import { CATEGORIES } from "../catalog";
import { CLUSTER_BASE_RADIUS, CLUSTER_RADIUS_STEPS } from "./places-collection";

/** The source the places are drawn from. */
export const SOURCE_ID = "places";
/** The bubble around a group of places. */
export const CLUSTER_LAYER_ID = "place-clusters";
/** The number written on the bubble. */
export const CLUSTER_COUNT_LAYER_ID = "place-cluster-count";
/** A place that is not in a bubble. */
export const DOT_LAYER_ID = "place-dots";

/** Above this zoom the places are shown one by one. */
export const CLUSTER_MAX_ZOOM = 13;
/** How near two places have to be to be counted as one, in pixels on the screen. */
export const CLUSTER_RADIUS = 48;

/**
 * A layer as the map takes it.
 *
 * The map's own types are not used, so this module stays free of a library
 * that only runs in the browser.
 */
export interface MapLayer {
  id: string;
  type: "circle" | "symbol";
  source: string;
  filter?: unknown[];
  paint?: Record<string, unknown>;
  layout?: Record<string, unknown>;
}

/**
 * The three layers that draw the places.
 *
 * The bubble grows with the number of places in it, and the number on it is
 * the number of places that were loaded, not of every place in Zambia.
 */
export function clusterLayers(): MapLayer[] {
  return [
    {
      id: CLUSTER_LAYER_ID,
      type: "circle",
      source: SOURCE_ID,
      filter: ["has", "point_count"],
      paint: {
        "circle-color": "#0E7C66",
        "circle-stroke-width": 2,
        "circle-stroke-color": "#FFFFFF",
        "circle-radius": [
          "step",
          ["get", "point_count"],
          CLUSTER_BASE_RADIUS,
          ...CLUSTER_RADIUS_STEPS.flat()
        ]
      }
    },
    {
      id: CLUSTER_COUNT_LAYER_ID,
      type: "symbol",
      source: SOURCE_ID,
      filter: ["has", "point_count"],
      layout: {
        "text-field": ["get", "point_count_abbreviated"],
        "text-font": ["Noto Sans Regular"],
        "text-size": 12,
        // The number on a bubble must not be lost to a label collision with
        // the place names on the basemap underneath it.
        "text-allow-overlap": true
      },
      paint: { "text-color": "#FFFFFF" }
    },
    {
      id: DOT_LAYER_ID,
      type: "circle",
      source: SOURCE_ID,
      filter: ["!", ["has", "point_count"]],
      paint: {
        "circle-radius": 6,
        "circle-color": [
          "match",
          ["get", "category"],
          ...CATEGORIES.flatMap((category) => [category.id, category.color]),
          "#0E7C66"
        ],
        "circle-stroke-width": 1.5,
        "circle-stroke-color": "#FFFFFF"
      }
    }
  ];
}
