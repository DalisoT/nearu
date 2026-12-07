export interface Coordinates {
  lat: number;
  lng: number;
}

const ZAMBIA_BOUNDS = { minLat: -18.6, maxLat: -8.0, minLng: 21.9, maxLng: 34.1 };

function withinZambia(lat: number, lng: number): boolean {
  return (
    lat >= ZAMBIA_BOUNDS.minLat &&
    lat <= ZAMBIA_BOUNDS.maxLat &&
    lng >= ZAMBIA_BOUNDS.minLng &&
    lng <= ZAMBIA_BOUNDS.maxLng
  );
}

const PATTERNS: RegExp[] = [
  /@(-?\d{1,2}\.\d{3,})\s*,\s*(-?\d{1,3}\.\d{3,})/,
  /[?&]q=(-?\d{1,2}\.\d{3,})\s*,\s*(-?\d{1,3}\.\d{3,})/,
  /\/dir\/[^\s]*?(-?\d{1,2}\.\d{3,})\s*,\s*(-?\d{1,3}\.\d{3,})/,
  /(-?1[0-7]\.\d{3,})\s*,\s*(2[0-9]\.\d{3,})/
];

export function extractCoordinates(text: string): Coordinates | null {
  for (const pattern of PATTERNS) {
    const match = pattern.exec(text);
    if (!match) continue;
    const lat = Number(match[1]);
    const lng = Number(match[2]);
    if (!Number.isFinite(lat) || !Number.isFinite(lng)) continue;
    if (!withinZambia(lat, lng)) continue;
    return { lat, lng };
  }
  return null;
}

export function extractPhone(text: string): string | null {
  const candidates = text.match(/(?:\+?263|0)\s?[0-9][0-9\s-]{7,13}/g);
  if (!candidates) return null;
  for (const candidate of candidates) {
    const digits = candidate.replace(/[^\d]/g, "");
    let local = digits;
    if (local.startsWith("260")) local = local.slice(3);
    if (local.startsWith("0")) local = local.slice(1);
    if (/^[79]\d{7,8}$/.test(local)) return "+260" + local;
  }
  return null;
}

export function extractPrice(text: string): { min: number; max: number | null } | null {
  const range = /K\s?([\d,]{1,7})\s*(?:-|\u2013|\u2014|to)\s*K?\s?([\d,]{1,7})/i.exec(text);
  if (range) {
    const min = Number(range[1].replace(/,/g, ""));
    const max = Number(range[2].replace(/,/g, ""));
    if (Number.isFinite(min) && Number.isFinite(max)) {
      return { min: Math.min(min, max), max: Math.max(min, max) };
    }
  }
  const single = /K\s?([\d,]{1,7})/i.exec(text);
  if (single) {
    const value = Number(single[1].replace(/,/g, ""));
    if (Number.isFinite(value)) return { min: value, max: null };
  }
  return null;
}

export function extractName(text: string): string | null {
  const lines = text
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter((line) => line.length > 0);

  for (const line of lines) {
    if (/^https?:\/\//i.test(line)) continue;
    if (/^(?:\+?263|0)\s?[0-9]/.test(line)) continue;
    if (/^\W+$/.test(line)) continue;
    if (/^-?\d{1,2}\.\d{3,}\s*,\s*-?\d{1,3}\.\d{3,}$/.test(line)) continue;
    const cleaned = line.replace(/^\s+/, "").trim();
    if (cleaned.length >= 3) return cleaned.slice(0, 120);
  }
  return null;
}
