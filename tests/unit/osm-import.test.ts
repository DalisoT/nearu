import { describe, expect, it } from "vitest";
import {
  isInsideZambia,
  mapOsmCategory,
  nearestProvinceName,
  normaliseOsmPhone,
  osmArea,
  osmPlaceFromElement,
  parseOsmHours,
  placeKey
} from "../../scripts/lib/osm-import.mjs";

describe("mapOsmCategory", () => {
  it("maps a tag to the category that says the same thing", () => {
    expect(mapOsmCategory({ tourism: "hotel" })).toBe("hotel");
    expect(mapOsmCategory({ amenity: "restaurant" })).toBe("restaurant");
    expect(mapOsmCategory({ amenity: "fuel" })).toBe("fuel_station");
    expect(mapOsmCategory({ shop: "supermarket" })).toBe("market");
    expect(mapOsmCategory({ leisure: "playground" })).toBe("play_park");
  });

  it("leaves a tag with no honest category out", () => {
    expect(mapOsmCategory({ amenity: "toilets" })).toBeNull();
    expect(mapOsmCategory({ amenity: "water_point" })).toBeNull();
    expect(mapOsmCategory({ shop: "hairdresser" })).toBeNull();
    expect(mapOsmCategory({})).toBeNull();
    expect(mapOsmCategory(undefined)).toBeNull();
  });

  it("only calls a place of worship a church when the tag says so", () => {
    expect(mapOsmCategory({ amenity: "place_of_worship", religion: "christian" })).toBe("church");
    expect(mapOsmCategory({ amenity: "place_of_worship", religion: "muslim" })).toBeNull();
    expect(mapOsmCategory({ amenity: "place_of_worship" })).toBeNull();
  });
});

describe("parseOsmHours", () => {
  it("reads a simple range", () => {
    const hours = parseOsmHours("Mo-Fr 08:00-18:00");
    expect(hours).not.toBeNull();
    expect(Object.keys(hours as object)).toEqual(["mon", "tue", "wed", "thu", "fri"]);
    expect((hours as any).mon).toEqual({ open: "08:00", close: "18:00" });
  });

  it("reads a day that never closes", () => {
    const hours = parseOsmHours("24/7");
    expect(Object.keys(hours as object)).toHaveLength(7);
  });

  it("refuses hours it cannot be sure of", () => {
    expect(parseOsmHours("Mo-Fr 08:00-18:00; Su off")).toBeNull();
    expect(parseOsmHours("Mo-Su 08:00-18:00,Mo 09:00-13:00")).toBeNull();
    expect(parseOsmHours("sunrise-sunset")).toBeNull();
    expect(parseOsmHours("")).toBeNull();
    expect(parseOsmHours(undefined)).toBeNull();
  });
});

describe("normaliseOsmPhone", () => {
  it("writes a Zambian number the way Nearu writes it", () => {
    expect(normaliseOsmPhone("0971234567")).toBe("+260971234567");
    expect(normaliseOsmPhone("+260 971 234 567")).toBe("+260971234567");
    expect(normaliseOsmPhone("260971234567")).toBe("+260971234567");
  });

  it("leaves a number that is not Zambian out", () => {
    expect(normaliseOsmPhone("12345")).toBeNull();
    expect(normaliseOsmPhone("+1 202 555 0100")).toBeNull();
    expect(normaliseOsmPhone("")).toBeNull();
  });
});

describe("osmArea", () => {
  it("prefers the town the tag knows", () => {
    expect(osmArea({ "addr:city": "Kitwe" }, "Copperbelt")).toBe("Kitwe");
    expect(osmArea({ "addr:town": "Monze" }, "Southern")).toBe("Monze");
    expect(osmArea({}, "Western")).toBe("Western");
  });
});

describe("osmPlaceFromElement", () => {
  const element = {
    type: "node",
    id: 12345,
    lat: -15.4172,
    lon: 28.3745,
    tags: {
      name: "Manda Hills Lodge",
      tourism: "guest_house",
      "addr:city": "Lusaka",
      "addr:street": "Manda Road",
      phone: "0971 234 567",
      parking: "yes",
      wheelchair: "yes"
    }
  };

  it("turns a place into a listing", () => {
    const place = osmPlaceFromElement(element, { area: "Lusaka" });
    expect(place).not.toBeNull();
    expect(place?.name).toBe("Manda Hills Lodge");
    expect(place?.category).toBe("guest_house");
    expect(place?.lat).toBeCloseTo(-15.4172);
    expect(place?.lng).toBeCloseTo(28.3745);
    expect(place?.area).toBe("Lusaka");
    expect(place?.landmark).toBe("Manda Road");
    expect(place?.phone).toBe("+260971234567");
    expect(place?.attributes).toEqual({ parking: true, wheelchair_accessible: true });
    expect(place?.osmId).toBe("node/12345");
  });

  it("leaves out a place with no name, no category or no pin", () => {
    expect(osmPlaceFromElement({ ...element, tags: { tourism: "hotel" } })).toBeNull();
    expect(osmPlaceFromElement({ ...element, tags: { name: "Manda Hills Lodge" } })).toBeNull();
    expect(osmPlaceFromElement({ ...element, tags: { name: "Hotel", tourism: "hotel" } })).toBeNull();
    expect(osmPlaceFromElement({ type: "node", id: 1, tags: element.tags })).toBeNull();
  });
});

describe("placeKey", () => {
  it("gives the same place the same key", () => {
    const place = { name: "Manda Hills Lodge", category: "guest_house", lat: -15.4172, lng: 28.3745 };
    const same = { name: "manda hills lodge", category: "guest_house", lat: -15.4172, lng: 28.3745 };
    expect(placeKey(place)).toBe(placeKey(same));
  });

  it("gives a different place a different key", () => {
    const place = { name: "Manda Hills Lodge", category: "guest_house", lat: -15.4172, lng: 28.3745 };
    const other = { name: "Manda Hills Lodge", category: "guest_house", lat: -15.5000, lng: 28.3745 };
    expect(placeKey(place)).not.toBe(placeKey(other));
  });
});


describe("isInsideZambia", () => {
  it("takes a place inside the country", () => {
    expect(isInsideZambia(-15.3875, 28.3228)).toBe(true);
    expect(isInsideZambia(-17.8412, 25.8558)).toBe(true);
  });

  it("turns away a place that is somewhere else entirely", () => {
    // The Canary Islands. A bounding box written the wrong way round reads a
    // box there, and the records that come back are real businesses in the
    // wrong country.
    expect(isInsideZambia(28.1, -15.4)).toBe(false);
    expect(isInsideZambia(40.7, -74)).toBe(false);
    expect(isInsideZambia(-33.9, 18.4)).toBe(false);
  });
});

describe("nearestProvinceName", () => {
  it("puts a place in the province of the town people know it by", () => {
    expect(nearestProvinceName(-15.3875, 28.3228)).toBe("Lusaka");
    expect(nearestProvinceName(-12.9686, 28.2167)).toBe("Copperbelt");
    expect(nearestProvinceName(-17.8412, 25.8558)).toBe("Southern");
    expect(nearestProvinceName(-13.55, 32.65)).toBe("Eastern");
  });
});

describe("osmPlaceFromElement", () => {
  it("leaves out a place whose pin is outside the country", () => {
    const element = {
      type: "node",
      id: 999,
      lat: 28.1,
      lon: -15.4,
      tags: { name: "Hotel Anaga", tourism: "hotel" }
    };
    expect(osmPlaceFromElement(element)).toBeNull();
  });

  it("gives a place the province it is in", () => {
    const element = {
      type: "node",
      id: 1000,
      lat: -12.9686,
      lon: 28.2167,
      tags: { name: "Nkana Guest House", tourism: "guest_house" }
    };
    const place = osmPlaceFromElement(element);
    expect(place?.area).toBe("Copperbelt");
  });
});
