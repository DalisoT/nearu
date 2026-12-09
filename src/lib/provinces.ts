import { haversineKm, type LatLng } from "./geo";

export interface Province {
  id: string;
  name: string;
  /** The capital, because that is the town people know the province by. */
  capital: string;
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
  { id: "central", name: "Central", capital: "Kabwe", center: { lat: -15.2057, lng: 28.2072 } },
  { id: "copperbelt", name: "Copperbelt", capital: "Ndola", center: { lat: -12.9686, lng: 28.2167 } },
  { id: "eastern", name: "Eastern", capital: "Chipata", center: { lat: -13.55, lng: 32.65 } },
  { id: "luapula", name: "Luapula", capital: "Mansa", center: { lat: -11.19, lng: 29.42 } },
  { id: "lusaka", name: "Lusaka", capital: "Lusaka", center: { lat: -15.3875, lng: 28.3228 } },
  { id: "muchinga", name: "Muchinga", capital: "Mpika", center: { lat: -13.13, lng: 31.68 } },
  { id: "northern", name: "Northern", capital: "Manda", center: { lat: -14.1, lng: 29.16 } },
  { id: "north-western", name: "North-Western", capital: "Solwezi", center: { lat: -12.17, lng: 26.11 } },
  { id: "southern", name: "Southern", capital: "Livingstone", center: { lat: -17.8412, lng: 25.8558 } },
  { id: "western", name: "Western", capital: "Mongu", center: { lat: -15.25, lng: 23.14 } }
];

/**
 * The province a point belongs to, the nearest capital to it.
 *
 * The capitals are used because they are where the people are, and a point
 * in the middle of the Western Province is nearer Mongu than Lusaka.
 */
export function nearestProvince(point: LatLng): Province {
  let best = PROVINCES[0];
  let bestDistance = Number.POSITIVE_INFINITY;
  for (const province of PROVINCES) {
    const distance = haversineKm(point, province.center);
    if (distance < bestDistance) {
      bestDistance = distance;
      best = province;
    }
  }
  return best;
}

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
 * Where the chosen province is kept between screens.
 *
 * It is a preference, not a secret, so it lives in the browser rather than
 * in a cookie that has to be sent with every request.
 */
export const PROVINCE_KEY = "nearu_province";

/**
 * The radius a search uses when a whole province is chosen.
 *
 * A province is wider than a city, so the search opens up far enough to
 * reach most of one and stops there.
 */
export const PROVINCE_RADIUS_KM = 120;
