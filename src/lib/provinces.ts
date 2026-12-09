import type { LatLng } from "./geo";

export interface Province {
  id: string;
  name: string;
  /** The provincial capital. It is where the listings will be. */
  center: LatLng;
}

/**
 * The ten provinces, with the capital of each.
 *
 * The capital is the point the map flies to, not the middle of the province,
 * because the capital is where the people and the businesses are. A pin
 * dropped on the geometric centre of the Western Province would land in
 * the bush.
 */
export const PROVINCES: Province[] = [
  { id: "central", name: "Central", center: { lat: -15.2057, lng: 28.2072 } },
  { id: "copperbelt", name: "Copperbelt", center: { lat: -12.9686, lng: 28.2167 } },
  { id: "eastern", name: "Eastern", center: { lat: -13.55, lng: 32.65 } },
  { id: "luapula", name: "Luapula", center: { lat: -11.19, lng: 29.42 } },
  { id: "lusaka", name: "Lusaka", center: { lat: -15.3875, lng: 28.3228 } },
  { id: "muchinga", name: "Muchinga", center: { lat: -13.13, lng: 31.68 } },
  { id: "northern", name: "Northern", center: { lat: -14.1, lng: 29.16 } },
  { id: "north-western", name: "North-Western", center: { lat: -12.17, lng: 26.11 } },
  { id: "southern", name: "Southern", center: { lat: -17.8412, lng: 25.8558 } },
  { id: "western", name: "Western", center: { lat: -15.25, lng: 23.14 } }
];

/**
 * The archive for one province.
 *
 * The country is split into one archive per province, because one archive
 * for the whole country is larger than the storage host will take. The host
 * is the map host with the file name swapped for the province.
 */
export function provinceArchiveUrl(host: string, id: string): string {
  return host.replace(/[^/]+$/, "nearu-" + id + ".pmtiles");
}

/**
 * The radius a search uses when a whole province is chosen.
 *
 * A province is wider than a city, so the search opens up far enough to
 * reach most of one and stops there.
 */
export const PROVINCE_RADIUS_KM = 120;
