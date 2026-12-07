import { PRICE_BANDS, priceUnitLabel, type PriceBandId } from "./catalog";

export interface NormalisedRange {
  lo: number;
  hi: number;
}

export function normaliseRange(min: number | null, max: number | null): NormalisedRange | null {
  if (min === null && max === null) return null;
  const lo = min ?? 0;
  const hi = max ?? Infinity;
  return { lo: Math.min(lo, hi), hi: Math.max(lo, hi) };
}

export function bandForRange(min: number | null, max: number | null): PriceBandId {
  const range = normaliseRange(min, max);
  if (!range) return "unknown";
  if (range.lo === 0 && range.hi === 0) return "free";
  const probe = range.lo === 0 ? 1 : range.lo;
  for (const band of PRICE_BANDS) {
    if (band.id === "unknown") continue;
    const bandMin = band.min ?? 0;
    const bandMax = band.max ?? Infinity;
    if (probe >= bandMin && probe <= bandMax) return band.id;
  }
  return "k500_plus";
}

export function priceMatchesSelection(
  min: number | null,
  max: number | null,
  selected: PriceBandId[]
): boolean {
  if (selected.length === 0) return true;
  const range = normaliseRange(min, max);
  if (!range) return selected.includes("unknown");
  return selected.some((id) => {
    if (id === "unknown") return false;
    const band = PRICE_BANDS.find((b) => b.id === id);
    if (!band) return false;
    const bandMin = band.min ?? 0;
    const bandMax = band.max ?? Infinity;
    return range.lo <= bandMax && range.hi >= bandMin;
  });
}

export function formatPrice(
  min: number | null,
  max: number | null,
  unit: string | null
): string {
  const range = normaliseRange(min, max);
  if (!range) return "Ask";
  const money = (value: number) => "K" + value.toLocaleString("en-ZM");
  let body: string;
  if (range.hi === Infinity) body = money(range.lo) + "+";
  else if (range.lo === range.hi) body = money(range.lo);
  else body = money(range.lo) + " – " + money(range.hi);
  const unitLabel = priceUnitLabel(unit);
  return unitLabel ? body + " " + unitLabel : body;
}
