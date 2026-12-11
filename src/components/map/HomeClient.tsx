"use client";

import { useCallback, useEffect, useState } from "react";
import { LUSAKA_CENTER } from "../../lib/geo";
import { PROVINCE_KEY, PROVINCE_RADIUS_KM, provinceArchiveUrl, type Province } from "../../lib/provinces";
import { readTilesHost } from "../../lib/env";
import { parseMapView } from "../../lib/place-params";
import type { NearbyPlace } from "../../lib/supabase/places";
import { NearuMap } from "./NearuMap";
import { FilterSheet, type FilterState } from "./FilterSheet";
import { PlaceList } from "./PlaceList";
import { ProvincePicker } from "./ProvincePicker";
import { OfflineMapButton } from "../OfflineMapButton";

const initialFilters: FilterState = {
  categories: [],
  priceBands: [],
  attributes: [],
  openNow: false,
  radiusKm: 5
};

export function HomeClient() {
  const [position, setPosition] = useState(LUSAKA_CENTER);
  const [zoom, setZoom] = useState(12.5);
  const [province, setProvince] = useState<string | null>(null);
  const [provinceId, setProvinceId] = useState("lusaka");
  const [filters, setFilters] = useState<FilterState>(initialFilters);
  const [places, setPlaces] = useState<NearbyPlace[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [truncated, setTruncated] = useState(false);

  useEffect(() => {
    // A link back from a listing carries the place on the map, and that
    // beats the device's location.
    const view = parseMapView(new URLSearchParams(window.location.search));
    if (view) {
      setPosition({ lat: view.lat, lng: view.lng });
      if (view.zoom !== null) setZoom(view.zoom);
      return;
    }
    if (!navigator.geolocation) return;
    navigator.geolocation.getCurrentPosition(
      (result) => setPosition({ lat: result.coords.latitude, lng: result.coords.longitude }),
      () => setPosition(LUSAKA_CENTER),
      { enableHighAccuracy: false, timeout: 8000, maximumAge: 300000 }
    );
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    const query = new URLSearchParams({
      lat: String(position.lat),
      lng: String(position.lng),
      radius: String(filters.radiusKm * 1000),
      openNow: String(filters.openNow)
    });
    if (filters.categories.length > 0) query.set("categories", filters.categories.join(","));
    if (filters.priceBands.length > 0) query.set("price", filters.priceBands.join(","));
    if (filters.attributes.length > 0) query.set("attributes", filters.attributes.join(","));

    setLoading(true);
    fetch("/api/places?" + query.toString(), { signal: controller.signal })
      .then((response) => response.json())
      .then((data) => {
        setPlaces(data.places ?? []);
        setTruncated(Boolean(data.truncated));
        setError(null);
      })
      .catch((cause) => {
        if (cause instanceof Error && cause.name === "AbortError") return;
        setError("Could not load places near you.");
      })
      .finally(() => setLoading(false));

    return () => controller.abort();
  }, [position, filters]);

  // The archive the map reads is the one for the province on screen.
  const host = readTilesHost({ NEXT_PUBLIC_PMTILES_URL: process.env.NEXT_PUBLIC_PMTILES_URL });
  const archive = host ? provinceArchiveUrl(host, provinceId) : "";

  const handleSelect = useCallback(
    (place: NearbyPlace) => {
      // The map travels with the link, so the way back lands where the
      // reader left the map.
      const back =
        "?lat=" +
        position.lat.toFixed(5) +
        "&lng=" +
        position.lng.toFixed(5) +
        "&zoom=" +
        zoom;
      window.location.href = "/p/" + place.slug + back;
    },
    [position, zoom]
  );

  const handleMove = useCallback((view: { lat: number; lng: number; zoom: number }) => {
    // A view that has barely moved is not a new view, and saying so keeps
    // the query from running again for nothing.
    setPosition((current) =>
      Math.abs(current.lat - view.lat) < 0.0005 && Math.abs(current.lng - view.lng) < 0.0005
        ? current
        : { lat: view.lat, lng: view.lng }
    );
    setZoom((current) => (Math.abs(current - view.zoom) < 0.01 ? current : view.zoom));
  }, []);

  // A province is chosen instead of a point, so the map flies to the capital
  // and the search opens up far enough to reach most of the province.
  const pickProvince = useCallback((picked: Province) => {
    setPosition(picked.center);
    setZoom(10);
    setProvince(picked.name);
    setProvinceId(picked.id);
    try {
      window.localStorage.setItem(PROVINCE_KEY, picked.id);
    } catch {
      // A browser that will not keep it is still a browser that works.
    }
    setFilters((current) => ({ ...current, radiusKm: PROVINCE_RADIUS_KM }));
  }, []);

  return (
    <main className="home">
      <div className="map-wrap">
        <NearuMap
          places={places}
          center={position}
          zoom={zoom}
          provinceId={provinceId}
          onSelect={handleSelect}
          onMove={handleMove}
        />
      </div>
      <section className="panel">
        <h1>What&apos;s around you</h1>
        <ProvincePicker current={province} onPick={pickProvince} />
        <OfflineMapButton url={archive} />
        <FilterSheet filters={filters} onChange={setFilters} />
        {loading ? <p>Loading places…</p> : null}
        {error ? <p role="alert">{error}</p> : null}
        <PlaceList places={places} onSelect={handleSelect} truncated={truncated} />
      </section>
    </main>
  );
}
