import { NextResponse } from "next/server";
import { getPlaceById } from "../../../lib/supabase/places";
import { createAdminClient } from "../../../lib/supabase/admin";
import { callLink, directionsLink, whatsappLink } from "../../../lib/whatsapp";
import { recordEvent } from "../../../lib/analytics";

export async function GET(request: Request, context: { params: Promise<{ listingId: string }> }) {
  const { listingId } = await context.params;
  const url = new URL(request.url);
  const target = url.searchParams.get("target") ?? "whatsapp";

  let destination = "https://nearu.app";
  try {
    const admin = createAdminClient();
    const place = await getPlaceById(admin, listingId);
    if (place) {
      destination =
        target === "call" && place.phone
          ? callLink(place.phone)
          : target === "directions"
            ? directionsLink(place.lat, place.lng)
            : whatsappLink(
                place.whatsapp ?? place.phone ?? "",
                "Hi " + place.name + ", I found you on Nearu."
              );
      await recordEvent("listing_click", place.id, target);
    }
  } catch (error) {
    console.error("go route failed", error);
  }

  return NextResponse.redirect(destination, { status: 302 });
}
