import { describe, expect, it } from "vitest";
import { buildClaimPatch, type ClaimablePlace, type ClaimPayload } from "../../src/lib/claims";
import { LUSAKA_BBOX } from "../../src/lib/geo";

const current: ClaimablePlace = {
  id: "11111111-1111-4111-8111-111111111111",
  name: "Manda Hills Lodge",
  slug: "manda-hills-lodge-1a2b3c",
  status: "live",
  landmark: "after the Manda Road turnoff",
  description: "Twelve rooms and a pool",
  lat: -15.4172,
  lng: 28.3745,
  price_min: 350,
  price_max: 600,
  price_unit: "per_night",
  hours: { thu: { open: "18:00", close: "03:00" } }
};

function payload(overrides: Partial<ClaimPayload> = {}): ClaimPayload {
  return { token: "a-token", ...overrides };
}

describe("buildClaimPatch", () => {
  it("does not let an owner change the name of the listing", () => {
    const built = buildClaimPatch(
      payload({ name: "Somebody Elses Lodge", phone: "+260971111111" } as ClaimPayload),
      current
    );
    expect(built.ok).toBe(true);
    if (!built.ok) return;
    expect(built.patch).not.toHaveProperty("name");
    expect(built.patch).not.toHaveProperty("phone");
  });

  it("does not repoint the WhatsApp button at another number", () => {
    const built = buildClaimPatch(
      payload({ phone: "+260971111111" } as ClaimPayload),
      current
    );
    expect(built.ok).toBe(true);
    if (!built.ok) return;
    expect(built.patch).not.toHaveProperty("whatsapp");
    expect(built.patch).not.toHaveProperty("phone");
  });

  it("marks the listing as claimed and spends the token", () => {
    const built = buildClaimPatch(payload(), current);
    expect(built.ok).toBe(true);
    if (!built.ok) return;
    expect(built.patch.owner_claimed).toBe(true);
    expect(built.patch.claim_token_hash).toBeNull();
    expect(built.patch.claimed_at).toBeTruthy();
  });

  it("updates the price, the landmark and the details", () => {
    const built = buildClaimPatch(
      payload({ priceMin: 400, priceMax: 900, priceUnit: "per night", landmark: "past the tarmac road", details: "Now with a generator" }),
      current
    );
    expect(built.ok).toBe(true);
    if (!built.ok) return;
    expect(built.patch.price_min).toBe(400);
    expect(built.patch.price_max).toBe(900);
    expect(built.patch.price_unit).toBe("per_night");
    expect(built.patch.price_band).toBe("k301_500");
    expect(built.patch.landmark).toBe("past the tarmac road");
    expect(built.patch.description).toBe("Now with a generator");
  });

  it("keeps the price it already had when the owner sends nothing", () => {
    const built = buildClaimPatch(payload(), current);
    expect(built.ok).toBe(true);
    if (!built.ok) return;
    expect(built.patch.price_min).toBe(350);
    expect(built.patch.price_max).toBe(600);
  });

  it("accepts a valid week of hours", () => {
    const built = buildClaimPatch(payload({ hours: { mon: { open: "08:00", close: "17:00" } } }), current);
    expect(built.ok).toBe(true);
    if (!built.ok) return;
    expect(built.patch.hours).toEqual({ mon: { open: "08:00", close: "17:00" } });
  });

  it("accepts the JSON string the claim form posts", () => {
    const built = buildClaimPatch(
      payload({ hours: JSON.stringify({ mon: { open: "08:00", close: "17:00" } }) }),
      current
    );
    expect(built.ok).toBe(true);
    if (!built.ok) return;
    expect(built.patch.hours).toEqual({ mon: { open: "08:00", close: "17:00" } });
  });

  it("refuses a malformed week of hours instead of storing it", () => {
    const broken = payload({ hours: { mon: { open: "eight", close: "five" } } });
    const built = buildClaimPatch(broken, current);
    expect(built.ok).toBe(false);
    if (built.ok) return;
    expect(built.code).toBe("invalid_input");
  });

  it("refuses a week where the open time is missing", () => {
    const built = buildClaimPatch(payload({ hours: { mon: { open: null, close: "17:00" } } as never }), current);
    expect(built.ok).toBe(false);
  });

  it("refuses a string that is not a week of hours", () => {
    const built = buildClaimPatch(payload({ hours: "{not json" }), current);
    expect(built.ok).toBe(false);
  });

  it("keeps the hours it already had when the owner sends none", () => {
    const built = buildClaimPatch(payload(), current);
    expect(built.ok).toBe(true);
    if (!built.ok) return;
    expect(built.patch.hours).toEqual({ thu: { open: "18:00", close: "03:00" } });
  });

  it("puts the pin back inside Greater Lusaka", () => {
    const outside: ClaimablePlace = { ...current, lat: -12.8, lng: 28.5 };
    const built = buildClaimPatch(payload(), outside);
    expect(built.ok).toBe(true);
    if (!built.ok) return;
    expect(built.patch.lat).toBeGreaterThanOrEqual(LUSAKA_BBOX.minLat);
    expect(built.patch.lat).toBeLessThanOrEqual(LUSAKA_BBOX.maxLat);
    expect(built.patch.lng).toBeGreaterThanOrEqual(LUSAKA_BBOX.minLng);
    expect(built.patch.lng).toBeLessThanOrEqual(LUSAKA_BBOX.maxLng);
  });
});
