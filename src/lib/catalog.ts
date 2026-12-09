export const CATEGORIES = [
  { id: "lodge", label: "Lodge", color: "#0E7C66", icon: "cabin" },
  { id: "hotel", label: "Hotel", color: "#123C69", icon: "bed" },
  { id: "guest_house", label: "Guest house", color: "#1D5B79", icon: "bed" },
  { id: "motel", label: "Motel", color: "#2F6C8F", icon: "bed" },
  { id: "locale", label: "Locale", color: "#8A5A00", icon: "glass" },
  { id: "restaurant", label: "Restaurant", color: "#C2410C", icon: "fork" },
  { id: "bar", label: "Bar", color: "#9F1239", icon: "glass" },
  { id: "night_club", label: "Night club", color: "#7E22CE", icon: "music" },
  { id: "play_park", label: "Play park", color: "#15803D", icon: "kite" },
  { id: "event", label: "Event", color: "#B45309", icon: "ticket" },
  { id: "fuel_station", label: "Fuel station", color: "#92400E", icon: "fuel" },
  { id: "market", label: "Market", color: "#A16207", icon: "basket" },
  { id: "bank", label: "Bank", color: "#1E40AF", icon: "bank" },
  { id: "pharmacy", label: "Pharmacy", color: "#0891B2", icon: "cross" },
  { id: "clinic", label: "Clinic", color: "#BE123C", icon: "cross" },
  { id: "school", label: "School", color: "#4338CA", icon: "book" },
  { id: "church", label: "Church", color: "#5B21B6", icon: "roof" },
  { id: "car_repair", label: "Car repair", color: "#475569", icon: "wrench" },
  { id: "campsite", label: "Camp site", color: "#4D7C0F", icon: "tent" },
  { id: "other", label: "Other", color: "#52525B", icon: "pin" }
] as const;

export type CategoryId = (typeof CATEGORIES)[number]["id"];

export const PRICE_BANDS = [
  { id: "unknown", label: "Ask", min: null, max: null },
  { id: "free", label: "Free", min: 0, max: 0 },
  { id: "k1_50", label: "K1 – K50", min: 1, max: 50 },
  { id: "k51_150", label: "K51 – K150", min: 51, max: 150 },
  { id: "k151_300", label: "K151 – K300", min: 151, max: 300 },
  { id: "k301_500", label: "K301 – K500", min: 301, max: 500 },
  { id: "k500_plus", label: "K500+", min: 501, max: null }
] as const;

export type PriceBandId = (typeof PRICE_BANDS)[number]["id"];

export const PRICE_UNITS = [
  { id: "per_night", label: "per night" },
  { id: "per_person", label: "per person" },
  { id: "per_meal", label: "per meal" },
  { id: "per_entry", label: "entry" },
  { id: "session", label: "per session" },
  { id: "per_table", label: "per table" }
] as const;

export type PriceUnit = (typeof PRICE_UNITS)[number]["id"];

export const ATTRIBUTES = [
  { id: "parking", label: "Parking" },
  { id: "wifi", label: "Wi-Fi" },
  { id: "air_conditioning", label: "Air conditioning" },
  { id: "outdoor_seating", label: "Outdoor seating" },
  { id: "family_friendly", label: "Family friendly" },
  { id: "wheelchair_accessible", label: "Wheelchair accessible" },
  { id: "mobile_money", label: "Mobile money accepted" },
  { id: "live_music", label: "Live music" },
  { id: "playground", label: "Playground" },
  { id: "pool", label: "Pool" }
] as const;

export type AttributeId = (typeof ATTRIBUTES)[number]["id"];

export function categoryById(id: string) {
  return CATEGORIES.find((c) => c.id === id) ?? CATEGORIES[CATEGORIES.length - 1];
}

export function categoryLabel(id: string): string {
  return categoryById(id).label;
}

export function priceBandLabel(id: string): string {
  const band = PRICE_BANDS.find((b) => b.id === id);
  return band ? band.label : "Ask";
}

export function priceUnitLabel(id: string | null | undefined): string {
  if (!id) return "";
  const unit = PRICE_UNITS.find((u) => u.id === id);
  return unit ? unit.label : "";
}

export function attributeLabel(id: string): string {
  const attr = ATTRIBUTES.find((a) => a.id === id);
  return attr ? attr.label : id;
}
