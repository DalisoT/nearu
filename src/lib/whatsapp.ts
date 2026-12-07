const NEARU_NUMBER = process.env.NEXT_PUBLIC_NEARU_WHATSAPP ?? "";

export function whatsappLink(number: string, text: string): string {
  const digits = number.replace(/[^0-9]/g, "");
  return "https://wa.me/" + digits + "?text=" + encodeURIComponent(text);
}

export function callLink(number: string): string {
  return "tel:" + number;
}

export function directionsLink(lat: number, lng: number): string {
  return "https://www.google.com/maps/dir/?api=1&destination=" + lat + "," + lng;
}

export function shareLink(url: string, text: string): string {
  return "https://wa.me/?text=" + encodeURIComponent(text + " " + url);
}

export function claimLink(placeId: string): string {
  return whatsappLink(
    NEARU_NUMBER,
    "I want to claim the Nearu listing " + placeId + ". Please send me an edit link."
  );
}

export function mediaUrl(bucket: string, path: string | null | undefined): string | null {
  if (!path) return null;
  const base = process.env.NEXT_PUBLIC_SUPABASE_URL;
  if (!base) return null;
  return base + "/storage/v1/object/public/" + bucket + "/" + path;
}
