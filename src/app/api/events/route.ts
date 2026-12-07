import { NextResponse } from "next/server";
import { listUpcomingEvents } from "../../../lib/supabase/events";
import { createPublicClient } from "../../../lib/supabase/public";

export async function GET(request: Request) {
  const search = new URL(request.url).searchParams;
  const from = search.get("from") ? new Date(search.get("from") as string) : new Date();
  const to = search.get("to") ? new Date(search.get("to") as string) : new Date(Date.now() + 14 * 86400000);
  try {
    const client = createPublicClient();
    const events = await listUpcomingEvents(client, from, to);
    return NextResponse.json({ events });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Unknown error";
    return NextResponse.json({ error: message, events: [] }, { status: 500 });
  }
}
