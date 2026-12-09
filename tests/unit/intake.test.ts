import { describe, expect, it } from "vitest";
import {
  extractCoordinates,
  extractName,
  extractPhone,
  extractPrice
} from "../../src/lib/intake/extract";
import { parseIntakeMessage } from "../../src/lib/intake/parse";

describe("extractCoordinates", () => {
  it("reads a google maps link with an at coordinate", () => {
    const text = "Manda Hills Lodge https://maps.google.com/?q=place/Manda+Hills/@-15.417200,28.374500,17z";
    const coords = extractCoordinates(text);
    expect(coords).toEqual({ lat: -15.4172, lng: 28.3745 });
  });

  it("reads a short maps app link", () => {
    const text = "https://maps.app.goo.gl/abcdef";
    expect(extractCoordinates(text)).toBeNull();
  });

  it("reads a bare coordinate pair", () => {
    const coords = extractCoordinates("It is at -15.4172, 28.3745 near the turnoff");
    expect(coords).toEqual({ lat: -15.4172, lng: 28.3745 });
  });

  it("rejects coordinates outside Zambia", () => {
    expect(extractCoordinates("Somewhere at 51.5074, -0.1278 in London")).toBeNull();
    expect(extractCoordinates("Room 12, 340")).toBeNull();
  });
});

describe("extractPhone", () => {
  it("normalises a local mobile to E.164", () => {
    expect(extractPhone("Call 0971234567")).toBe("+260971234567");
  });
  it("normalises a country code mobile", () => {
    expect(extractPhone("+260 971 234 567")).toBe("+260971234567");
  });
  it("rejects a landline", () => {
    expect(extractPhone("Office 0211234567")).toBeNull();
  });
});

describe("extractPrice", () => {
  it("reads a single price", () => {
    expect(extractPrice("Entry is K50")).toEqual({ min: 50, max: null });
  });
  it("reads a range", () => {
    expect(extractPrice("Rooms go for K350 - K600 a night")).toEqual({ min: 350, max: 600 });
  });
  it("ignores text with no price", () => {
    expect(extractPrice("We are open every day")).toBeNull();
  });
});

describe("extractName", () => {
  it("takes the first line that is not a url or a phone number", () => {
    expect(extractName("Manda Hills Lodge\nCall 0971234567")).toBe("Manda Hills Lodge");
  });

  it("passes over a greeting", () => {
    expect(extractName("Hello Nearu, I would like to add my place\nManda Hills Lodge")).toBe(
      "Manda Hills Lodge"
    );
  });

  it("keeps a name that starts like a greeting", () => {
    expect(extractName("Hi-Z Pub\nCall 0971234567")).toBe("Hi-Z Pub");
  });

  it("takes the label off the front of a name", () => {
    expect(extractName("Name of my place: Manda Hills Lodge")).toBe("Manda Hills Lodge");
  });

  it("passes over a line with a link in it", () => {
    expect(extractName("Location: https://maps.google.com/?q=place/X/@-15.4,28.3,17z")).toBeNull();
  });
});

describe("parseIntakeMessage", () => {
  it("assembles a full draft from a realistic message", () => {
    const message = [
      "Manda Hills Lodge",
      "https://maps.google.com/?q=place/Manda+Hills/@-15.417200,28.374500,17z",
      "Rooms K350 - K600 a night",
      "WhatsApp 0971234567"
    ].join("\n");
    const draft = parseIntakeMessage(message);
    expect(draft.name).toBe("Manda Hills Lodge");
    expect(draft.lat).toBeCloseTo(-15.4172, 4);
    expect(draft.lng).toBeCloseTo(28.3745, 4);
    expect(draft.priceMin).toBe(350);
    expect(draft.priceMax).toBe(600);
    expect(draft.whatsapp).toBe("+260971234567");
  });

  it("returns an empty draft for junk", () => {
    const draft = parseIntakeMessage("hello");
    expect(draft.name).toBeUndefined();
    expect(draft.lat).toBeUndefined();
  });

  it("reads the message Nearu sends an owner", () => {
    const message = [
      "Name of my place: Manda Hills Lodge",
      "Location (paste a Google Maps pin): https://maps.google.com/?q=place/Manda+Hills/@-15.417200,28.374500,17z",
      "My WhatsApp number: 0971234567"
    ].join("\n");
    const draft = parseIntakeMessage(message);
    expect(draft.name).toBe("Manda Hills Lodge");
    expect(draft.lat).toBeCloseTo(-15.4172, 4);
    expect(draft.lng).toBeCloseTo(28.3745, 4);
    expect(draft.whatsapp).toBe("+260971234567");
  });
});
