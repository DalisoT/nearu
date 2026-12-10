import { describe, expect, it } from "vitest";
import { buildPlaceDraftRow } from "../../src/lib/place-draft";
import { ZAMBIA_BBOX } from "../../src/lib/geo";

const base = {
  name: "Manda Hills Lodge",
  category: "lodge",
  lat: -15.4172,
  lng: 28.3745
};

describe("buildPlaceDraftRow", () => {
  it("needs a name", () => {
    const built = buildPlaceDraftRow({ ...base, name: "  " });
    expect(built.ok).toBe(false);
  });

  it("needs a pin", () => {
    const built = buildPlaceDraftRow({ ...base, lat: Number.NaN });
    expect(built.ok).toBe(false);
  });

  it("keeps the attributes that are ticked and drops the ones that are not known", () => {
    const built = buildPlaceDraftRow({
      ...base,
      attributes: { parking: true, pool: false, invented_attribute: true }
    });
    expect(built.ok).toBe(true);
    if (!built.ok) return;
    expect(built.row.attributes).toEqual({ parking: true });
  });

  it("stores no attributes when none were ticked", () => {
    const built = buildPlaceDraftRow({ ...base, attributes: {} });
    expect(built.ok).toBe(true);
    if (!built.ok) return;
    expect(built.row.attributes).toEqual({});
  });

  it("refuses a malformed week of hours", () => {
    const built = buildPlaceDraftRow({
      ...base,
      hours: { mon: { open: "eight", close: "five" } } as never
    });
    expect(built.ok).toBe(false);
    if (built.ok) return;
    expect(built.error).toMatch(/hours/i);
  });

  it("stores a valid week of hours", () => {
    const built = buildPlaceDraftRow({
      ...base,
      hours: { mon: { open: "08:00", close: "17:00" } }
    });
    expect(built.ok).toBe(true);
    if (!built.ok) return;
    expect(built.row.hours).toEqual({ mon: { open: "08:00", close: "17:00" } });
  });

  it("clamps a pin outside the country and says so", () => {
    // North of Zambia, in a country that is not this one.
    const built = buildPlaceDraftRow({ ...base, lat: -5.2, lng: 30.1 });
    expect(built.ok).toBe(true);
    if (!built.ok) return;
    expect(built.row.lat).toBe(ZAMBIA_BBOX.maxLat);
    expect(built.row.lng).toBe(30.1);
    expect(built.warning).toMatch(/Zambia/i);
  });

  it("clamps a pin south west of the country to the corner", () => {
    const built = buildPlaceDraftRow({ ...base, lat: -19.4, lng: 21.0 });
    expect(built.ok).toBe(true);
    if (!built.ok) return;
    expect(built.row.lat).toBe(ZAMBIA_BBOX.minLat);
    expect(built.row.lng).toBe(ZAMBIA_BBOX.minLng);
  });

  it("leaves a pin in another province alone", () => {
    // Ndola. It is not Lusaka, but it is in Zambia, so the pin is where the
    // operator put it.
    const built = buildPlaceDraftRow({ ...base, lat: -12.9686, lng: 28.2167 });
    expect(built.ok).toBe(true);
    if (!built.ok) return;
    expect(built.row.lat).toBeCloseTo(-12.9686, 4);
    expect(built.row.lng).toBeCloseTo(28.2167, 4);
    expect(built.warning).toBe("");
  });

  it("leaves a pin inside the country alone", () => {
    const built = buildPlaceDraftRow({ ...base });
    expect(built.ok).toBe(true);
    if (!built.ok) return;
    expect(built.row.lat).toBe(-15.4172);
    expect(built.row.lng).toBe(28.3745);
    expect(built.warning).toBe("");
  });

  it("works out the price band from the range", () => {
    const built = buildPlaceDraftRow({ ...base, priceMin: 350, priceMax: 600 });
    expect(built.ok).toBe(true);
    if (!built.ok) return;
    expect(built.row.price_band).toBe("k301_500");
  });
});
