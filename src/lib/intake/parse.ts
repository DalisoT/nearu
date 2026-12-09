import {
  extractCoordinates,
  extractName,
  extractPhone,
  extractPrice
} from "./extract";
import { ZAMBIA_BBOX } from "../geo";

export interface IntakeDraft {
  name?: string;
  phone?: string;
  whatsapp?: string;
  lat?: number;
  lng?: number;
  priceMin?: number;
  priceMax?: number;
  sourceUrl?: string;
}

/**
 * A place sent as a location rather than as text.
 *
 * WhatsApp sends a location as its own message, not as words in the message
 * beside it, so the two arrive separately and are put back together here.
 */
export interface IntakeLocation {
  lat: number;
  lng: number;
  /** The name WhatsApp had for the place, which is often the venue itself. */
  name?: string | null;
}

export function parseIntakeMessage(message: string, location?: IntakeLocation | null): IntakeDraft {
  const name = extractName(message);
  const phone = extractPhone(message);
  const sent = location ?? null;
  const sentIsInZambia =
    sent !== null &&
    sent.lat >= ZAMBIA_BBOX.minLat &&
    sent.lat <= ZAMBIA_BBOX.maxLat &&
    sent.lng >= ZAMBIA_BBOX.minLng &&
    sent.lng <= ZAMBIA_BBOX.maxLng;
  const coords = sentIsInZambia ? { lat: sent.lat, lng: sent.lng } : extractCoordinates(message);
  const price = extractPrice(message);
  const url = /https?:\/\/\S+/.exec(message);

  const draft: IntakeDraft = {};

  // A first line on its own is not a venue name, it can be a greeting ("hello").
  // The name is only trusted once the message carries a fact about the venue:
  // a number, a pin, a price or a link.
  if (name && (phone !== null || coords !== null || price !== null || url !== null)) {
    draft.name = name;
  }

  // The place on a location message has a name of its own, and it is often
  // the venue. It is used when the message did not carry one.
  if (!draft.name && sent && sent.name) {
    draft.name = sent.name.trim().slice(0, 120);
  }

  if (phone) {
    draft.phone = phone;
    draft.whatsapp = phone;
  }

  if (coords) {
    draft.lat = coords.lat;
    draft.lng = coords.lng;
  }

  if (price) {
    draft.priceMin = price.min;
    if (price.max !== null) draft.priceMax = price.max;
  }

  if (url) draft.sourceUrl = url[0];

  return draft;
}
