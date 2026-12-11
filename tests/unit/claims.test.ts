import { describe, expect, it } from "vitest";
import {
  buildClaimPatch,
  MAX_DETAILS_LENGTH,
  MAX_LANDMARK_LENGTH,
  type ClaimablePlace,
  type ClaimPayload
} from "../../src/lib/claims";
import { LUSAKA_BBOX } from "../../src/lib/geo";

const current: ClaimablePlace = {
  id: "11111111-1111-4111-8111-111111111111",
  name: "Manda Hills Lodge",
  category: "lodge",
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
      payload({ name: "Somebody Elses Lodge", phone: "+260971111111" } as unknown as ClaimPayload),
      current
    );
    expect(built.ok).toBe(true);
    if (!built.ok) return;
    expect(built.patch).not.toHaveProperty("name");
    expect(built.patch).not.toHaveProperty("phone");
  });

  it("does not repoint the WhatsApp button at another number", () => {
    const built = buildClaimPatch(
      payload({ phone: "+260971111111" } as unknown as ClaimPayload),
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

  it("refuses a week where nothing at all can be read", () => {
    const broken = payload({ hours: { mon: { open: "eight", close: "five" } } });
    const built = buildClaimPatch(broken, current);
    expect(built.ok).toBe(false);
    if (built.ok) return;
    expect(built.code).toBe("invalid_input");
    // The owner is told which day was wrong.
    expect(built.error).toMatch(/Monday/);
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

  it("keeps the days it can read when one day is half filled", () => {
    const built = buildClaimPatch(
      payload({
        hours: {
          mon: { open: "08:00", close: "17:00" },
          tue: { open: "09:00", close: "" }
        }
      }),
      current
    );
    expect(built.ok).toBe(true);
    if (!built.ok) return;
    expect(built.patch.hours).toEqual({ mon: { open: "08:00", close: "17:00" } });
    expect(built.notices).toEqual([{ code: "hours_left_out", days: ["tue"] }]);
  });

  it("keeps the other days when a whole day cannot be read", () => {
    const built = buildClaimPatch(
      payload({
        hours: {
          mon: { open: "08:00", close: "17:00" },
          tue: { open: "nine", close: "five" }
        }
      }),
      current
    );
    expect(built.ok).toBe(true);
    if (!built.ok) return;
    expect(built.patch.hours).toEqual({ mon: { open: "08:00", close: "17:00" } });
    expect(built.notices).toEqual([{ code: "hours_left_out", days: ["tue"] }]);
  });

  it("says which day was half filled when nothing is left", () => {
    const built = buildClaimPatch(payload({ hours: { tue: { open: "09:00", close: "" } } }), current);
    expect(built.ok).toBe(false);
    if (built.ok) return;
    expect(built.error).toMatch(/Tuesday/);
    expect(built.error).toMatch(/closing time/i);
  });

  it("does not move a pin that is outside the country", () => {
    // A row outside Zambia, say a listing that was entered with the wrong
    // coordinates. Moving it to the edge of the box would put the business
    // somewhere nobody chose.
    const outside: ClaimablePlace = { ...current, lat: -5.2, lng: 28.5 };
    const built = buildClaimPatch(payload(), outside);
    expect(built.ok).toBe(true);
    if (!built.ok) return;
    expect(built.patch).not.toHaveProperty("lat");
    expect(built.patch).not.toHaveProperty("lng");
    expect(built.notices).toEqual([{ code: "pin_outside_map" }]);
  });

  it("says nothing about a pin that is in another province", () => {
    // Ndola. It is not Lusaka, but it is in the country, so the owner is not
    // told about a pin that is where it should be.
    const elsewhere: ClaimablePlace = { ...current, lat: -12.9686, lng: 28.2167 };
    const built = buildClaimPatch(payload(), elsewhere);
    expect(built.ok).toBe(true);
    if (!built.ok) return;
    expect(built.notices).toEqual([]);
  });

  it("lets the owner move the pin onto their own gate", () => {
    const built = buildClaimPatch(payload({ lat: -15.4172, lng: 28.3745 }), current);
    expect(built.ok).toBe(true);
    if (!built.ok) return;
    expect(built.patch.lat).toBeCloseTo(-15.4172, 4);
    expect(built.patch.lng).toBeCloseTo(28.3745, 4);
  });

  it("refuses a pin outside the country", () => {
    const built = buildClaimPatch(payload({ lat: 40.7, lng: -74 }), current);
    expect(built.ok).toBe(true);
    if (!built.ok) return;
    expect(built.patch).not.toHaveProperty("lat");
    expect(built.patch).not.toHaveProperty("lng");
  });

  it("does not warn about a pin the owner has put where it belongs", () => {
    const outside: ClaimablePlace = { ...current, lat: -5.2, lng: 28.5 };
    const built = buildClaimPatch(payload({ lat: -15.4, lng: 28.3 }), outside);
    expect(built.ok).toBe(true);
    if (!built.ok) return;
    expect(built.notices).toEqual([]);
  });

  it("lets the owner say what kind of place it is", () => {
    const built = buildClaimPatch(payload({ category: "market" }), current);
    expect(built.ok).toBe(true);
    if (!built.ok) return;
    expect(built.patch.category).toBe("market");
  });

  it("refuses a category that is not one of ours", () => {
    const built = buildClaimPatch(payload({ category: "spaceship" }), current);
    expect(built.ok).toBe(true);
    if (!built.ok) return;
    expect(built.patch).not.toHaveProperty("category");
  });

  it("says nothing about the pin when it is inside Greater Lusaka", () => {
    const built = buildClaimPatch(payload(), current);
    expect(built.ok).toBe(true);
    if (!built.ok) return;
    expect(built.patch).not.toHaveProperty("lat");
    expect(built.patch).not.toHaveProperty("lng");
    expect(built.notices).toEqual([]);
    expect(current.lat).toBeGreaterThan(LUSAKA_BBOX.minLat);
  });

  it("cuts a landmark that is longer than a listing card can carry", () => {
    const built = buildClaimPatch(payload({ landmark: "x".repeat(500) }), current);
    expect(built.ok).toBe(true);
    if (!built.ok) return;
    expect(built.patch.landmark).toHaveLength(MAX_LANDMARK_LENGTH);
  });

  it("cuts the details to the length the report endpoint uses", () => {
    const built = buildClaimPatch(payload({ details: "y".repeat(5000) }), current);
    expect(built.ok).toBe(true);
    if (!built.ok) return;
    expect(built.patch.description).toHaveLength(MAX_DETAILS_LENGTH);
  });

  it("trims the text around the landmark and the details", () => {
    const built = buildClaimPatch(
      payload({ landmark: "  past the tarmac road  ", details: "  Now with a generator  " }),
      current
    );
    expect(built.ok).toBe(true);
    if (!built.ok) return;
    expect(built.patch.landmark).toBe("past the tarmac road");
    expect(built.patch.description).toBe("Now with a generator");
  });

  it("keeps the landmark it already had when the owner sends none", () => {
    const built = buildClaimPatch(payload(), current);
    expect(built.ok).toBe(true);
    if (!built.ok) return;
    expect(built.patch.landmark).toBe("after the Manda Road turnoff");
    expect(built.patch.description).toBe("Twelve rooms and a pool");
  });
});
