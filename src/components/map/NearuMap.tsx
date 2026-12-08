"use client";

import maplibregl from "maplibre-gl";
import { Protocol } from "pmtiles";
import { useEffect, useRef } from "react";
import "maplibre-gl/dist/maplibre-gl.css";
import type { NearbyPlace } from "../../lib/supabase/places";
import { categoryById } from "../../lib/catalog";
import { readTilesEnv } from "../../lib/env";
import nearuStyle from "../../../public/styles/nearu.json";

const protocol = new Protocol();
maplibregl.addProtocol("pmtiles", protocol.tile);

const PLACES_SOURCE_ID = "places";
const PLACES_LAYER_ID = "place-dots";

const importedStyle = nearuStyle as unknown as maplibregl.StyleSpecification;

interface Props {
  places: NearbyPlace[];
  center: { lat: number; lng: number };
  onSelect: (place: NearbyPlace) => void;
}

/**
 * The PMTiles host is a build time public env var and it is not set in every
 * environment, so the read has to survive an undefined process in the browser.
 *
 * The host is checked here, where the map uses it, and not in the database
 * client. A missing tiles host means no basemap. It must not mean no
 * listings.
 */
function pmtilesHost(): string {
  try {
    const tiles = readTilesEnv({ NEXT_PUBLIC_PMTILES_URL: process.env.NEXT_PUBLIC_PMTILES_URL });
    if (!tiles.ok) return "";
    // The scheme stays. The pmtiles protocol takes the part after
    // pmtiles:// as the archive url and fetches it directly, so a url with
    // no scheme is read as relative to the page and the tiles never load.
    return tiles.env.NEXT_PUBLIC_PMTILES_URL.trim().replace(/\/+$/, "");
  } catch {
    return "";
  }
}

/**
 * The glyphs live in the same storage bucket as the basemap, under the
 * folder the fonts are uploaded to. The style carries a token so the host
 * only has to be known in one place.
 */
const GLYPHS_TOKEN = "__NEARU_GLYPHS__";

function glyphsBase(host: string): string {
  // The fonts sit next to the archive in the same bucket, so the base is the
  // archive url with its file name replaced by the fonts folder.
  return host.replace(/[^/]+$/, "fonts");
}

/**
 * MapLibre takes a style object as well as a style url. The committed style
 * ships a placeholder source url and a placeholder glyphs token, so the
 * configured host is swapped in before the style is handed over.
 */
function nearuStyleFor(host: string): maplibregl.StyleSpecification {
  const basemap = importedStyle.sources.nearu as maplibregl.VectorSourceSpecification;
  // The glyphs url is optional in the style type, so it is read defensively.
  const glyphs = typeof importedStyle.glyphs === "string" ? importedStyle.glyphs : "";
  return {
    ...importedStyle,
    glyphs: glyphs.replace(GLYPHS_TOKEN, glyphsBase(host)),
    sources: {
      ...importedStyle.sources,
      nearu: {
        ...basemap,
        // MapLibre only knows a fixed set of source types: a PMTiles archive is a vector source.
        type: "vector",
        url: "pmtiles://" + host
      }
    }
  };
}

function placesCollection(places: NearbyPlace[]): GeoJSON.FeatureCollection<GeoJSON.Point> {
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

export function NearuMap({ places, center, onSelect }: Props) {
  const container = useRef<HTMLDivElement | null>(null);
  const map = useRef<maplibregl.Map | null>(null);
  const latest = useRef({ places, onSelect });
  const host = pmtilesHost();

  useEffect(() => {
    latest.current = { places, onSelect };
  }, [places, onSelect]);

  // The map is created once. Filters change the data on the map, never the map itself.
  useEffect(() => {
    if (!container.current || map.current || !host) return;

    const instance = new maplibregl.Map({
      container: container.current,
      style: nearuStyleFor(host),
      center: [center.lng, center.lat],
      zoom: 12.5,
      attributionControl: false
    });
    instance.addControl(new maplibregl.AttributionControl({ compact: true }), "bottom-right");

    // The style loads asynchronously, and only a loaded style accepts new sources and layers.
    instance.on("style.load", () => {
      instance.addSource(PLACES_SOURCE_ID, {
        type: "geojson",
        data: placesCollection(latest.current.places)
      });
      instance.addLayer({
        id: PLACES_LAYER_ID,
        type: "circle",
        source: PLACES_SOURCE_ID,
        paint: {
          "circle-radius": 6,
          "circle-color": [
            "match",
            ["get", "category"],
            "restaurant", "#C2410C",
            "bar", "#9F1239",
            "night_club", "#7E22CE",
            "play_park", "#15803D",
            "lodge", "#0E7C66",
            "#0E7C66"
          ],
          "circle-stroke-width": 1.5,
          "circle-stroke-color": "#FFFFFF"
        }
      });
      instance.on("click", PLACES_LAYER_ID, (event) => {
        const feature = event.features?.[0];
        if (!feature) return;
        const id = feature.properties?.id as string;
        const match = latest.current.places.find((place) => place.id === id);
        if (match) latest.current.onSelect(match);
      });
    });

    map.current = instance;
    return () => {
      instance.remove();
      map.current = null;
    };
  }, []);

  useEffect(() => {
    const instance = map.current;
    if (!instance) return;
    const source = instance.getSource(PLACES_SOURCE_ID) as maplibregl.GeoJSONSource | undefined;
    if (!source) return;
    source.setData(placesCollection(places));
  }, [places]);

  useEffect(() => {
    const instance = map.current;
    if (!instance) return;
    instance.setCenter([center.lng, center.lat]);
  }, [center.lat, center.lng]);

  return (
    <div ref={container} style={{ position: "absolute", inset: 0 }}>
      {host ? null : (
        <p className="map-unavailable">
          The map is not available right now. The places are still listed below.
        </p>
      )}
    </div>
  );
}
