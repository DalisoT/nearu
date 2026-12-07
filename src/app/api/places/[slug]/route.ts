import { NextResponse } from "next/server";
import { getPlaceBySlug } from "../../../../lib/supabase/places";
import { listMediaForPlaces } from "../../../../lib/supabase/media";
import { listEventsForPlace } from "../../../../lib/supabase/events";
import { createPublicClient } from "../../../../lib/supabase/public";

export async function GET(_request: Request, context: { params: Promise<{ slug: string }> }) {
  const { slug } = await context.params;
  try {
    const client = createPublicClient();
    const place = await getPlaceBySlug(client, slug);
    if (!place) return NextResponse.json({ error: "Not found" }, { status: 404 });
    const media = await listMediaForPlaces(client, [place.id]);
    const events = await listEventsForPlace(client, place.id);
    return NextResponse.json({ place, media, events });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Unknown error";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
