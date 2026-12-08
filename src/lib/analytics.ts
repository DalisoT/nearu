import { createPublicClient } from "./supabase/public";

const LIST_KEYS = ["categories", "price", "attributes"];

/**
 * The events the app records.
 *
 * The kind is a closed list. An event table that accepts any string from any
 * caller is a table anyone can fill with noise, so a kind that is not on this
 * list is ignored and never written.
 */
export const EVENT_KINDS = [
  "listing_open",
  "listing_click",
  "search",
  "filter_apply",
  "favourite",
  "claim_started",
  "claim_completed"
] as const;

export type EventKind = (typeof EVENT_KINDS)[number];

export function isEventKind(value: unknown): value is EventKind {
  return typeof value === "string" && (EVENT_KINDS as readonly string[]).includes(value);
}

// Meta carries search terms and filter lists, so only string values are kept.
export function buildEventMeta(input: Record<string, unknown> | null): Record<string, unknown> {
  if (!input || typeof input !== "object") return {};
  const meta: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(input)) {
    if (typeof value !== "string") continue;
    const trimmed = value.trim();
    if (trimmed.length === 0) continue;
    meta[key] = LIST_KEYS.includes(key)
      ? trimmed.split(",").map((part) => part.trim()).filter(Boolean)
      : trimmed;
  }
  return meta;
}

/** Whether the event was written. */
export type EventResult = { ok: true } | { ok: false; error: string };

/**
 * Record one event.
 *
 * The insert goes through the public client, so the row level security insert
 * policy is what governs the write, the same way it governs a report. The
 * service role key is not used here, because this path is reached from an
 * unauthenticated request.
 *
 * The result of the write is checked. The database client does not throw
 * when a grant or a policy refuses a write, it hands back an error object,
 * so a write that was refused has to be looked at. When the write fails the
 * failure is logged and reported back, and nothing else in the app is
 * allowed to break over it: a tracking beacon is not worth a broken page.
 */
export async function recordEvent(
  kind: string,
  placeId?: string | null,
  target?: string | null,
  meta?: Record<string, unknown>
): Promise<EventResult> {
  if (!isEventKind(kind)) return { ok: false, error: "Unknown event kind" };
  try {
    const client = createPublicClient();
    const { error } = await client.from("analytics_events").insert({
      kind,
      place_id: placeId ?? null,
      target: target ?? null,
      meta: meta ?? {}
    });
    if (error) {
      console.error("recordEvent was refused by the database: " + error.message);
      return { ok: false, error: error.message };
    }
    return { ok: true };
  } catch (error) {
    console.error("recordEvent failed", error);
    return { ok: false, error: error instanceof Error ? error.message : "Unknown error" };
  }
}
