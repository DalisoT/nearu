import type { SupabaseClient } from "@supabase/supabase-js";

export interface EventRow {
  id: string;
  place_id: string;
  title: string;
  description: string | null;
  starts_at: string;
  ends_at: string | null;
  price_note: string | null;
  ticket_url: string | null;
  ticket_price: number | null;
  status: string;
}

export async function listUpcomingEvents(client: SupabaseClient, from: Date, to: Date): Promise<EventRow[]> {
  const { data, error } = await client
    .from("events")
    .select("*")
    .eq("status", "live")
    .gte("starts_at", from.toISOString())
    .lte("starts_at", to.toISOString())
    .order("starts_at", { ascending: true });
  if (error) throw new Error("listUpcomingEvents failed: " + error.message);
  return (data ?? []) as EventRow[];
}

export async function listEventsForPlace(client: SupabaseClient, placeId: string): Promise<EventRow[]> {
  const { data, error } = await client
    .from("events")
    .select("*")
    .eq("place_id", placeId)
    .eq("status", "live")
    .order("starts_at", { ascending: true });
  if (error) throw new Error("listEventsForPlace failed: " + error.message);
  return (data ?? []) as EventRow[];
}
