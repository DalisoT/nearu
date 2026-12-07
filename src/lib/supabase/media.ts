import type { SupabaseClient } from "@supabase/supabase-js";

export interface MediaRow {
  id: string;
  place_id: string;
  kind: "photo" | "video";
  thumb_path: string | null;
  card_path: string | null;
  full_path: string | null;
  poster_path: string | null;
  width: number | null;
  height: number | null;
  duration_ms: number | null;
  sort_order: number;
}

export async function listMediaForPlaces(client: SupabaseClient, placeIds: string[]): Promise<MediaRow[]> {
  if (placeIds.length === 0) return [];
  const { data, error } = await client
    .from("media")
    .select("*")
    .in("place_id", placeIds)
    .order("sort_order", { ascending: true });
  if (error) throw new Error("listMediaForPlaces failed: " + error.message);
  return (data ?? []) as MediaRow[];
}
