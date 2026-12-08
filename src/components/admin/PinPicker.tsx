"use client";

import maplibregl from "maplibre-gl";
import { Protocol } from "pmtiles";
import { useEffect, useRef } from "react";
import "maplibre-gl/dist/maplibre-gl.css";
import { readTilesEnv } from "../../lib/env";
import nearuStyle from "../../../public/styles/nearu.json";

const protocol = new Protocol();
maplibregl.addProtocol("pmtiles", protocol.tile);

const importedStyle = nearuStyle as unknown as maplibregl.StyleSpecification;

/**
 * The PMTiles host is a build time public env var and it is not set in every
 * environment, so the read has to survive an undefined process in the browser.
 *
 * The host is checked here, where the pin picker uses it. Without a basemap
 * there is no way to drop the pin on the gate, so the operator is told what
 * is missing rather than shown an empty map.
 */
function pmtilesHost(): string {
  try {
    const tiles = readTilesEnv({ NEXT_PUBLIC_PMTILES_URL: process.env.NEXT_PUBLIC_PMTILES_URL });
    if (!tiles.ok) return "";
    return tiles.env.NEXT_PUBLIC_PMTILES_URL.trim()
      .replace(/^https?:\/\//i, "")
      .replace(/\/+$/, "");
  } catch {
    return "";
  }
}

/**
 * The committed style ships a placeholder source url, so the configured host is
 * swapped in before the style is handed over. The admin map then shows the same
 * basemap as the public map.
 */
function nearuStyleFor(host: string): maplibregl.StyleSpecification {
  const basemap = importedStyle.sources.nearu as maplibregl.VectorSourceSpecification;
  return {
    ...importedStyle,
    sources: {
      ...importedStyle.sources,
      nearu: {
        ...basemap,
        type: "vector",
        url: "pmtiles://" + host
      }
    }
  };
}

interface Props {
  lat: number;
  lng: number;
  onChange: (lat: number, lng: number) => void;
}

export function PinPicker({ lat, lng, onChange }: Props) {
  const container = useRef<HTMLDivElement | null>(null);
  const map = useRef<maplibregl.Map | null>(null);
  const marker = useRef<maplibregl.Marker | null>(null);
  const latest = useRef({ lat, lng, onChange });
  const movedByUser = useRef(false);
  const host = pmtilesHost();

  useEffect(() => {
    latest.current = { lat, lng, onChange };
  }, [lat, lng, onChange]);

  // The map is created once. Moving the pin must not rebuild the map.
  useEffect(() => {
    if (!container.current || map.current || !host) return;
    const instance = new maplibregl.Map({
      container: container.current,
      style: nearuStyleFor(host),
      center: [latest.current.lng, latest.current.lat],
      zoom: 15
    });
    instance.on("click", (event) => {
      movedByUser.current = true;
      latest.current.onChange(event.lngLat.lat, event.lngLat.lng);
    });
    map.current = instance;
    return () => {
      instance.remove();
      map.current = null;
    };
  }, []);

  // The marker follows the pin. When the pin moves from outside, for example
  // from the pasted message, the map moves with it.
  useEffect(() => {
    const instance = map.current;
    if (!instance) return;
    if (!marker.current) {
      marker.current = new maplibregl.Marker({ draggable: true }).setLngLat([lng, lat]).addTo(instance);
      marker.current.on("dragend", () => {
        const position = marker.current?.getLngLat();
        if (!position) return;
        movedByUser.current = true;
        latest.current.onChange(position.lat, position.lng);
      });
    } else {
      marker.current.setLngLat([lng, lat]);
    }
    if (!movedByUser.current) instance.jumpTo({ center: [lng, lat] });
    movedByUser.current = false;
  }, [lat, lng]);

  return (
    <section className="pin-picker">
      <h2>2. Check the pin</h2>
      <div ref={container} style={{ height: 320, borderRadius: 12 }} />
      {host ? null : (
        <p className="hint">
          The basemap is not available, so the pin cannot be placed here. Check NEXT_PUBLIC_PMTILES_URL.
        </p>
      )}
      <p className="hint">
        Drag the pin onto the gate, the door, the exact spot. {lat.toFixed(5)}, {lng.toFixed(5)}
      </p>
    </section>
  );
}
