import {
  extractCoordinates,
  extractName,
  extractPhone,
  extractPrice
} from "./extract";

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

export function parseIntakeMessage(message: string): IntakeDraft {
  const name = extractName(message);
  const phone = extractPhone(message);
  const coords = extractCoordinates(message);
  const price = extractPrice(message);
  const url = /https?:\/\/\S+/.exec(message);

  const draft: IntakeDraft = {};

  // A first line on its own is not a venue name, it can be a greeting ("hello").
  // The name is only trusted once the message carries a fact about the venue:
  // a number, a pin, a price or a link.
  if (name && (phone !== null || coords !== null || price !== null || url !== null)) {
    draft.name = name;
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
