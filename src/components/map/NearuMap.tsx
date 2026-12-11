"use client";

import maplibregl from "maplibre-gl";
import { Protocol } from "pmtiles";
import { useEffect, useRef } from "react";
import "maplibre-gl/dist/maplibre-gl.css";
import type { NearbyPlace } from "../../lib/supabase/places";
import { readTilesHost } from "../../lib/env";
import { placesCollection } from "../../lib/map/places-collection";
import {
  CLUSTER_LAYER_ID,
  CLUSTER_MAX_ZOOM,
  CLUSTER_RADIUS,
  DOT_LAYER_ID,
  SOURCE_ID,
  clusterLayers
} from "../../lib/map/layers";
import { provinceArchiveUrl } from "../../lib/provinces";
import nearuStyle from "../../../public/styles/nearu.json";

const protocol = new Protocol();
maplibregl.addProtocol("pmtiles", protocol.tile);

const importedStyle = nearuStyle as unknown as maplibregl.StyleSpecification;

interface Props {
  places: NearbyPlace[];
  center: { lat: number; lng: number };
  /** The zoom to move to with the centre. Without one the zoom is left alone. */
  zoom?: number;
  /** The province the map is showing. The country is split into one archive per province. */
  provinceId: string;
  onSelect: (place: NearbyPlace) => void;
  /**
   * Called once the map has settled, so the query can follow it.
   *
   * The zoom comes with the centre. A map that is not asked for its zoom
   * keeps a stale one, and a stale zoom yanks the map back to where it was
   * every time the visitor pans.
   */
  onMove?: (view: { lat: number; lng: number; zoom: number }) => void;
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

export function NearuMap({ places, center, zoom, provinceId, onSelect, onMove }: Props) {
  const container = useRef<HTMLDivElement | null>(null);
  const map = useRef<maplibregl.Map | null>(null);
  const latest = useRef({ places, onSelect });
  const host = readTilesHost({ NEXT_PUBLIC_PMTILES_URL: process.env.NEXT_PUBLIC_PMTILES_URL });
  const archive = host ? provinceArchiveUrl(host, provinceId) : "";

  useEffect(() => {
    latest.current = { places, onSelect };
  }, [places, onSelect]);

  const onMoveRef = useRef(onMove);
  useEffect(() => {
    onMoveRef.current = onMove;
  }, [onMove]);

  // The map is made for one province.
  //
  // The country is split into one archive per province, because one archive
  // for the whole country is larger than the storage host will take. So the
  // map is built again when the province changes, with that province's
  // archive behind it. Filters change the data on the map, never the map
  // itself.
  useEffect(() => {
    if (!container.current || !archive) return;

    const instance = new maplibregl.Map({
      container: container.current,
      style: nearuStyleFor(archive),
      center: [center.lng, center.lat],
      zoom: zoom ?? 12.5,
      attributionControl: false
    });
    instance.addControl(new maplibregl.AttributionControl({ compact: true }), "bottom-right");

    // The map says where it settled, so the places that are fetched are the
    // places around where the visitor is looking.
    instance.on("moveend", () => {
      const centre = instance.getCenter();
      onMoveRef.current?.({
        lat: centre.lat,
        lng: centre.lng,
        zoom: instance.getZoom()
      });
    });

    // The style loads asynchronously, and only a loaded style accepts new sources and layers.
    instance.on("style.load", () => {
      instance.addSource(SOURCE_ID, {
        type: "geojson",
        data: placesCollection(latest.current.places),
        // The places are grouped, so two thousand of them read as a map
        // instead of a pile of overlapping dots.
        cluster: true,
        clusterMaxZoom: CLUSTER_MAX_ZOOM,
        clusterRadius: CLUSTER_RADIUS
      });
      for (const layer of clusterLayers()) {
        instance.addLayer(layer as unknown as maplibregl.LayerSpecification);
      }
      instance.on("click", DOT_LAYER_ID, (event) => {
        const feature = event.features?.[0];
        if (!feature) return;
        const id = feature.properties?.id as string;
        const match = latest.current.places.find((place) => place.id === id);
        if (match) latest.current.onSelect(match);
      });
      instance.on("click", CLUSTER_LAYER_ID, (event) => {
        const feature = event.features?.[0];
        if (!feature) return;
        const clusterId = feature.properties?.cluster_id as number | undefined;
        const source = instance.getSource(SOURCE_ID) as maplibregl.GeoJSONSource | undefined;
        if (clusterId === undefined || !source) return;
        const geometry = feature.geometry as GeoJSON.Point;
        // The bubble opens up into the places inside it.
        //
        // The promise can be refused. The data behind the map changes when
        // the filters or the radius change, and that rebuilds the clusters
        // with new ids, so a click on a bubble that is still on screen can
        // ask for a cluster that no longer exists. A refusal is logged and
        // nothing else: the visitor clicks again and the click lands on a
        // bubble that is still there.
        void source
          .getClusterExpansionZoom(clusterId)
          .then((zoom) => {
            // The map may have gone while the answer was on its way.
            // MapLibre 4 has no isRemoved(), so the flag the map sets
            // when it is removed is read instead.
            if (instance._removed) return;
            instance.easeTo({ center: geometry.coordinates as [number, number], zoom });
          })
          .catch((error: unknown) => {
            console.warn(
              "The bubble could not be opened: " +
                (error instanceof Error ? error.message : "unknown reason")
            );
          });
      });
    });

    map.current = instance;
    return () => {
      instance.remove();
      map.current = null;
    };
  }, [archive]);

  useEffect(() => {
    const instance = map.current;
    if (!instance) return;
    const source = instance.getSource(SOURCE_ID) as maplibregl.GeoJSONSource | undefined;
    if (!source) return;
    source.setData(placesCollection(places));
  }, [places]);

  useEffect(() => {
    const instance = map.current;
    if (!instance) return;
    // The map reports where it is looking, so a view that is already the view
    // is not a place to fly to. Without this the map and the query chase
    // each other.
    const current = instance.getCenter();
    const sameCentre =
      Math.abs(current.lat - center.lat) < 0.0005 &&
      Math.abs(current.lng - center.lng) < 0.0005;
    const wantedZoom = zoom ?? instance.getZoom();
    const sameZoom = Math.abs(instance.getZoom() - wantedZoom) < 0.01;
    if (sameCentre && sameZoom) return;
    // The map moves to a place, so it flies there rather than jumping. A
    // province is wide and a city is not, so the zoom travels with it.
    instance.flyTo({
      center: [center.lng, center.lat],
      zoom: wantedZoom,
      duration: 900
    });
  }, [center.lat, center.lng, zoom]);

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
