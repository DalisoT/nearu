import { NextResponse } from "next/server";
import { parsePlaceParams } from "../../../lib/place-params";
import { NEARBY_PLACE_LIMIT, applyPlaceFilters, listNearbyPlaces } from "../../../lib/supabase/places";
import { createPublicClient } from "../../../lib/supabase/public";


export async function GET(request: Request) {
  const search = new URL(request.url).searchParams;
  const params = parsePlaceParams(search);
  try {
    const client = createPublicClient();
    const places = await listNearbyPlaces(client, {
      lat: params.lat,
      lng: params.lng,
      radiusM: params.radiusM,
      categories: params.categories,
      query: params.query,
      limit: NEARBY_PLACE_LIMIT
    });
    const filtered = applyPlaceFilters(places, {
      categories: params.categories,
      priceBands: params.priceBands,
      openNow: params.openNow,
      attributes: params.attributes
    });
    return NextResponse.json({
      places: filtered,
      count: filtered.length,
      truncated: places.length >= NEARBY_PLACE_LIMIT
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Unknown error";
    return NextResponse.json({ error: message, places: [], count: 0 }, { status: 500 });
  }
}
