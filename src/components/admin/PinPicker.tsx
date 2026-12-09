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
    // The scheme stays. The pmtiles protocol takes the part after
    // pmtiles:// as the archive url and fetches it directly, so a url with
    // no scheme is read as relative to the page and the tiles never load.
    return tiles.env.NEXT_PUBLIC_PMTILES_URL.trim().replace(/\/+$/, "");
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
  // The fonts sit next to the archive in the same bucket.
  const glyphs = typeof importedStyle.glyphs === "string" ? importedStyle.glyphs : "";
  return {
    ...importedStyle,
    glyphs: glyphs.replace("__NEARU_GLYPHS__", host.replace(/[^/]+$/, "fonts")),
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
  /** The archive to draw. A listing outside Lusaka needs its own province. */
  archiveUrl?: string;
  /** The heading. The admin calls it a step, the owner does not. */
  title?: string;
  /** Whether a tap on the map moves the pin. Handy for an owner on a phone. */
  clickToMove?: boolean;
}

export function PinPicker({ lat, lng, onChange, archiveUrl, title, clickToMove }: Props) {
  const container = useRef<HTMLDivElement | null>(null);
  const map = useRef<maplibregl.Map | null>(null);
  const marker = useRef<maplibregl.Marker | null>(null);
  const latest = useRef({ lat, lng, onChange });
  const movedByUser = useRef(false);
  const host = archiveUrl ?? pmtilesHost();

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

  // A tap on the map moves the pin, when the caller asks for it.
  //
  // Dragging a small pin is fiddly on a phone, and an owner tapping near
  // their gate should land the pin near their gate. The admin drags, because
  // the admin moves the pin once and means it.
  useEffect(() => {
    const instance = map.current;
    if (!instance || !clickToMove) return;
    const onClick = (event: maplibregl.MapMouseEvent) => {
      movedByUser.current = true;
      latest.current.onChange(event.lngLat.lat, event.lngLat.lng);
    };
    instance.on("click", onClick);
  }, [clickToMove]);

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
      <h2>{title ?? "2. Check the pin"}</h2>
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
