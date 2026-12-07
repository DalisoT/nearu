import { describe, expect, it } from "vitest";
import {
  callLink,
  claimLink,
  directionsLink,
  shareLink,
  whatsappLink
} from "../../src/lib/whatsapp";

describe("outbound links", () => {
  it("builds a whatsapp deep link", () => {
    const link = whatsappLink("+260971234567", "Hello Nearu");
    expect(link).toBe("https://wa.me/260971234567?text=Hello%20Nearu");
  });

  it("strips formatting from the number", () => {
    expect(whatsappLink("+260 971 234 567", "hi")).toContain("wa.me/260971234567");
  });

  it("builds a tel link", () => {
    expect(callLink("+260971234567")).toBe("tel:+260971234567");
  });

  it("builds a directions link with the coordinate", () => {
    expect(directionsLink(-15.4172, 28.3745)).toBe(
      "https://www.google.com/maps/dir/?api=1&destination=-15.4172,28.3745"
    );
  });

  it("builds a whatsapp share link", () => {
    expect(shareLink("https://nearu.app/p/x", "Look at this")).toContain("wa.me/?text=");
  });

  it("builds a claim link that names the listing", () => {
    expect(claimLink("abc-123")).toContain("abc-123");
  });
});
