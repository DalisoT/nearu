import { createAdminClient } from "./supabase/admin";

const LIST_KEYS = ["categories", "price", "attributes"];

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

export async function recordEvent(
  kind: string,
  placeId?: string | null,
  target?: string | null,
  meta?: Record<string, unknown>
): Promise<void> {
  try {
    const admin = createAdminClient();
    await admin.from("analytics_events").insert({
      kind,
      place_id: placeId ?? null,
      target: target ?? null,
      meta: meta ?? {}
    });
  } catch (error) {
    console.error("recordEvent failed", error);
  }
}
