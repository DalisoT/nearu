/**
 * Turning an OpenStreetMap place into a Nearu listing.
 *
 * The rules live here, away from the importer, so they can be tested without
 * a network and so a bad tag never reaches the database.
 *
 * The mapping is deliberately narrow. A place is only brought in when the
 * tag says the same thing the Nearu category says, because a wrong category
 * sends a visitor to the wrong door, and a listing nobody can vouch for is
 * worse than no listing at all.
 */

/**
 * What each tag maps to.
 *
 * Only the tags that name a place Nearu can show are here. Everything else,
 * which in Lusaka alone is a few thousand toilets and water points, is left
 * out on purpose.
 */
const CATEGORY_RULES = {
  tourism: {
    hotel: "hotel",
    guest_house: "guest_house",
    hostel: "guest_house",
    motel: "motel",
    chalet: "lodge",
    camp_site: "campsite",
    caravan_site: "campsite"
  },
  amenity: {
    restaurant: "restaurant",
    fast_food: "restaurant",
    cafe: "restaurant",
    bar: "bar",
    pub: "bar",
    nightclub: "night_club",
    fuel: "fuel_station",
    bank: "bank",
    pharmacy: "pharmacy",
    clinic: "clinic",
    hospital: "clinic",
    doctors: "clinic",
    school: "school",
    university: "school",
    college: "school",
    marketplace: "market",
    car_repair: "car_repair"
  },
  leisure: {
    playground: "play_park",
    pitch: "play_park",
    sports_centre: "play_park",
    nightclub: "night_club"
  },
  shop: {
    supermarket: "market",
    mall: "market",
    car_repair: "car_repair",
    car: "car_repair"
  }
};

/** The order the tags are read in. A place can carry more than one. */
const TAG_ORDER = ["tourism", "amenity", "leisure", "shop"];

/** Names that carry no information, so they are not a name. */
const GENERIC_NAMES = new Set([
  "restaurant", "hotel", "bar", "cafe", "shop", "mall", "market", "motel",
  "guest house", "guesthouse", "lodge", "clinic", "pharmacy", "bank",
  "fuel station", "playground", "night club", "nightclub", "pub", "cafe"
]);

const DAY_KEYS = ["mon", "tue", "wed", "thu", "fri", "sat", "sun"];
const OSM_DAYS = {
  Mo: "mon", Tu: "tue", We: "wed", Th: "thu",
  Fr: "fri", Sa: "sat", Su: "sun"
};

/**
 * The towns of Zambia.
 *
 * Used to keep out the places whose own tag says they are somewhere else.
 * OpenStreetMap carries a number of European chains that were mapped with
 * the address of the head office, so a place tagged with a Canary island or a
 * Spanish city is not a place in Zambia whatever its coordinates say.
 */
export const ZAMBIA_TOWNS = new Set([
  "Lusaka", "Kabulonga", "Kafue", "Chisamba", "Chongwe", "Chilanga",
  "Kabwe", "Kapiri Mushi", "Mkushi", "Mumbwa", "Serenje", "Nachikufu",
  "Ndola", "Kitwe", "Chingola", "Mufulira", "Luanshya", "Kalulushi",
  "Chambishi", "Kansenshi", "Chililabombwe", "Nchanga", "Roan Antelope",
  "Mindolo", "Mpongwe",
  "Livingstone", "Choma", "Monze", "Kalomo", "Gwembe", "Siavonga",
  "Namwala", "Kazungula", "Chiawa", "Chirundu", "Kariba", "Mwimba",
  "Mulobezi", "Zumbo", "Sinazongwe", "Ngonye",
  "Mongu", "Senanga", "Kaoma", "Kalabo", "Sesheke", "Shanyeke", "Lukango",
  "Chipata", "Mfuwe", "Katete", "Lundazi", "Petauke", "Sinda", "Chama",
  "Mansa", "Samfya", "Kapata", "Chiluba", "Kawambwa", "Lubwa", "Mwamosa",
  "Mpika", "Nakonde", "Chinsali", "Muyu", "Mwashinga", "Kataba",
  "Manda", "Kasama", "Kaputa", "Mbala", "Isoka", "Chingika", "Mwimbi",
  "Solwezi", "Mwinilunga", "Zambezi", "Kamina", "Mufumbwe", "Konkola",
  "Shifwe", "Nkoma", "Manyinga", "Chingula"
]);

/** The provinces, which are areas in their own right. */
export const ZAMBIA_PROVINCES = new Set([
  "Central", "Copperbelt", "Eastern", "Luapula", "Lusaka",
  "Muchinga", "Northern", "North-Western", "Southern", "Western"
]);

/**
 * Whether the place's own tag puts it outside Zambia.
 *
 * A tag that names a city which is not a Zambian city means the record is
 * about somewhere else, so the place is left out rather than shown in the
 * wrong town.
 */
export function osmAreaIsForeign(tags) {
  for (const key of ["addr:city", "addr:town"]) {
    const value = tags[key];
    if (typeof value === "string" && value.trim()) {
      return !ZAMBIA_TOWNS.has(value.trim());
    }
  }
  return false;
}

/**
 * The capital of each province.
 *
 * The capital is the point a place is judged against, because it is the town
 * people know the province by. The same list lives in src/lib/provinces.ts.
 */
export const PROVINCE_CAPITALS = [
  { name: "Central", lat: -15.2057, lng: 28.2072 },
  { name: "Copperbelt", lat: -12.9686, lng: 28.2167 },
  { name: "Eastern", lat: -13.55, lng: 32.65 },
  { name: "Luapula", lat: -11.19, lng: 29.42 },
  { name: "Lusaka", lat: -15.3875, lng: 28.3228 },
  { name: "Muchinga", lat: -13.13, lng: 31.68 },
  { name: "Northern", lat: -14.1, lng: 29.16 },
  { name: "North-Western", lat: -12.17, lng: 26.11 },
  { name: "Southern", lat: -17.8412, lng: 25.8558 },
  { name: "Western", lat: -15.25, lng: 23.14 }
];

/** The distance between two points, in kilometres. */
function haversineKm(aLat, aLng, bLat, bLng) {
  const toRadians = (value) => (value * Math.PI) / 180;
  const dLat = toRadians(bLat - aLat);
  const dLng = toRadians(bLng - aLng);
  const h =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(toRadians(aLat)) * Math.cos(toRadians(bLat)) * Math.sin(dLng / 2) * Math.sin(dLng / 2);
  return 2 * 6371 * Math.asin(Math.min(1, Math.sqrt(h)));
}

/**
 * The province a point belongs to, by the capital that is nearest.
 *
 * The boxes the provinces were fetched in overlap, so the box a place came
 * in is not a safe answer. The nearest capital is.
 */
export function nearestProvinceName(lat, lng) {
  let best = PROVINCE_CAPITALS[0];
  let bestDistance = Number.POSITIVE_INFINITY;
  for (const province of PROVINCE_CAPITALS) {
    const distance = haversineKm(lat, lng, province.lat, province.lng);
    if (distance < bestDistance) {
      bestDistance = distance;
      best = province;
    }
  }
  return best.name;
}

/**
 * The country.
 *
 * A place whose pin is outside it is not a place here. The guard matters
 * because a bounding box written in the wrong order reads a box somewhere
 * else entirely, and the records that come back are real businesses in the
 * wrong country.
 */
export const ZAMBIA_BBOX = {
  minLat: -18.6,
  maxLat: -8,
  minLng: 21.9,
  maxLng: 34.1
};

/** Whether a point sits inside the country. */
export function isInsideZambia(lat, lng) {
  return (
    lat >= ZAMBIA_BBOX.minLat &&
    lat <= ZAMBIA_BBOX.maxLat &&
    lng >= ZAMBIA_BBOX.minLng &&
    lng <= ZAMBIA_BBOX.maxLng
  );
}

/**
 * The Nearu category for an OSM place, or null when there is no honest one.
 *
 * A place of worship is only brought in when the tag says it is a church.
 * Zambia has a lot of mosques and Nearu has no category for them, and a
 * mosque labelled as a church is a lie on a map.
 */
export function mapOsmCategory(tags) {
  if (!tags) return null;
  for (const key of TAG_ORDER) {
    const value = tags[key];
    if (!value) continue;
    if (key === "amenity" && value === "place_of_worship") {
      return (tags.religion || "").toLowerCase() === "christian" ? "church" : null;
    }
    const rules = CATEGORY_RULES[key];
    const mapped = rules ? rules[value] : null;
    if (mapped) return mapped;
  }
  return null;
}

/**
 * Read the OSM opening hours, but only when they are simple enough to be sure of.
 *
 * Anything with two rules, a closed day or a strange hour is left out. An
 * opening time that is wrong is worse than no opening time, because the open
 * now filter sends people to a door that is shut.
 */
export function parseOsmHours(value) {
  if (typeof value !== "string") return null;
  const text = value.trim();
  if (!text) return null;
  if (text === "24/7") return week(DAY_KEYS, "00:00", "23:59");
  if (/[,;+\u0026]/.test(text) || /off|closed|PH/i.test(text)) return null;
  const match = /^([A-Za-z]{2}(?:-[A-Za-z]{2})?)\s+(\d{1,2}:\d{2})-(\d{1,2}:\d{2})$/.exec(text);
  if (!match) return null;
  const days = expandDays(match[1]);
  if (!days.length) return null;
  return week(days, match[2], match[3]);
}

/** The days a range covers, from Mo through Su. */
function expandDays(text) {
  const parts = text.split("-");
  if (parts.length === 1) {
    const day = OSM_DAYS[parts[0].replace(/\w\w/, (m) => m)];
    return day ? [day] : [];
  }
  const start = OSM_DAYS[parts[0].replace(/^\w\w/, (m) => m)];
  const end = OSM_DAYS[parts[1].replace(/^\w\w/, (m) => m)];
  if (!start || !end) return [];
  const from = DAY_KEYS.indexOf(start);
  const to = DAY_KEYS.indexOf(end);
  if (from < 0 || to < 0 || to < from) return [];
  return DAY_KEYS.slice(from, to + 1);
}

/** A week of the same hours on the given days. */
function week(days, open, close) {
  const out = {};
  for (const day of days) out[day] = { open, close };
  return out;
}

/**
 * Read a phone number the way Nearu writes it.
 *
 * Zambian numbers are nine digits with a 260 country code, and the tag can
 * carry any of that. A number that does not look like a Zambian one is left
 * out rather than written down wrong.
 */
export function normaliseOsmPhone(value) {
  if (typeof value !== "string") return null;
  let digits = value.replace(/[^\d]/g, "");
  if (!digits) return null;
  if (digits.startsWith("260")) digits = digits.slice(3);
  if (digits.startsWith("0")) digits = digits.slice(1);
  if (!/^\d{6,9}$/.test(digits)) return null;
  return "+260" + digits;
}

/**
 * The area a place belongs to.
 *
 * The tag knows the town better than the province does, so the tag wins.
 * The province is the fallback, because an area is better than nothing.
 */
export function osmArea(tags, fallback) {
  for (const key of ["addr:city", "addr:town", "addr:suburb"]) {
    const value = tags[key];
    if (typeof value === "string" && value.trim()) return value.trim();
  }
  return fallback;
}

/** The street a place is on, for the landmark field. */
export function osmLandmark(tags) {
  const street = tags["addr:street"];
  if (typeof street !== "string" || !street.trim()) return null;
  const number = tags["addr:housenumber"];
  return number ? number.trim() + " " + street.trim() : street.trim();
}

/**
 * Turn one OSM element into a listing, or null when it should not be listed.
 *
 * A place needs a name, a category and a pin. Without a name there is
 * nothing to show on the map, and without a category the visitor cannot
 * filter for it.
 */
export function osmPlaceFromElement(element, options = {}) {
  const tags = element && element.tags ? element.tags : {};
  const rawName = tags.name || tags["name:en"] || tags.official_name;
  if (typeof rawName !== "string") return null;
  const name = rawName.trim();
  if (name.length < 2) return null;
  if (GENERIC_NAMES.has(name.toLowerCase())) return null;

  const category = mapOsmCategory(tags);
  if (!category) return null;

  // A record that names a town outside Zambia is not a place here.
  if (osmAreaIsForeign(tags)) return null;

  const point = element.lat !== undefined && element.lon !== undefined
    ? { lat: Number(element.lat), lng: Number(element.lon) }
    : element.center
      ? { lat: Number(element.center.lat), lng: Number(element.center.lon) }
      : null;
  if (!point) return null;
  if (!Number.isFinite(point.lat) || !Number.isFinite(point.lng)) return null;
  if (!isInsideZambia(point.lat, point.lng)) return null;

  const hours = parseOsmHours(tags.opening_hours) || {};
  const phone = normaliseOsmPhone(tags.phone || tags["contact:phone"] || tags["contact:mobile"]);

  return {
    name,
    category,
    lat: point.lat,
    lng: point.lng,
    area: osmArea(tags, null) || nearestProvinceName(point.lat, point.lng),
    landmark: osmLandmark(tags),
    phone,
    description: tags.description || tags.note || null,
    tagline: taglineFromTags(tags),
    hours,
    attributes: attributesFromTags(tags),
    osmId: element.type + "/" + element.id
  };
}

/** A short line under the name, when the tag gives one worth having. */
function taglineFromTags(tags) {
  if (tags.cuisine) return "Cuisine: " + tags.cuisine;
  if (tags.rooms) return tags.rooms + " rooms";
  if (tags.beds) return tags.beds + " beds";
  return null;
}

/**
 * The facilities a place claims, read from the tags.
 *
 * Only a plain yes counts. A tag that says no is left out, because the
 * filters ask for places that really have the thing.
 */
function attributesFromTags(tags) {
  const attributes = {};
  if (tags.parking === "yes" || tags["amenity"] === "parking") attributes.parking = true;
  if (tags.wheelchair === "yes") attributes.wheelchair_accessible = true;
  if (tags.outdoor_seating === "yes") attributes.outdoor_seating = true;
  if (tags.wifi === "yes" || tags.internet === "wifi") attributes.wifi = true;
  if (tags.air_conditioning === "yes") attributes.air_conditioning = true;
  if (tags.live_music === "yes") attributes.live_music = true;
  return attributes;
}

/**
 * The key a place is known by, so the same place is never listed twice.
 *
 * The name and the category have to match and the pin has to be within a few
 * metres, because two different places on the same street can share a name.
 */
export function placeKey(place) {
  return [
    place.name.toLowerCase().replace(/\s+/g, " "),
    place.category,
    place.lat.toFixed(4),
    place.lng.toFixed(4)
  ].join("|");
}
