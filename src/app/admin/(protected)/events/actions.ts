"use server";

import { revalidatePath } from "next/cache";
import { requireAdmin } from "../../../../lib/admin-auth";
import { createAdminClient } from "../../../../lib/supabase/admin";

export interface EventPayload {
  placeId: string;
  title: string;
  description?: string | null;
  startsAt: string;
  endsAt?: string | null;
  priceNote?: string | null;
  ticketUrl?: string | null;
  ticketPrice?: number | null;
}

export type EventResult = { ok: true } | { ok: false; error: string };

const TIME_ZONE = "Africa/Lusaka";

/**
 * The form sends a naive local time such as "2026-12-12T20:00". The events
 * table stores timestamptz, so read that as a Lusaka wall clock time and store
 * the absolute instant. Without this every event would show two hours late.
 */
function lusakaWallClockToIso(value: string): string {
  const match = /^(\d{4}-\d{2}-\d{2})[T ](\d{2}):(\d{2})(?::(\d{2}))?/.exec(value.trim());
  if (!match) return value;
  const [, day, hour, minute, second] = match;
  const naive = Date.parse(day + "T" + hour + ":" + minute + ":" + (second ?? "00") + "Z");
  if (Number.isNaN(naive)) return value;
  return new Date(naive - lusakaOffsetMinutes(new Date(naive)) * 60000).toISOString();
}

function lusakaOffsetMinutes(at: Date): number {
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone: TIME_ZONE,
    hour12: false,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit"
  }).formatToParts(at);
  const get = (type: string) => Number(parts.find((part) => part.type === type)?.value ?? "0");
  const asUtc = Date.UTC(get("year"), get("month") - 1, get("day"), get("hour") % 24, get("minute"), get("second"));
  return (asUtc - at.getTime()) / 60000;
}

export async function createEvent(payload: EventPayload): Promise<EventResult> {
  await requireAdmin();
  if (!payload.placeId) return { ok: false, error: "A venue is required" };
  const title = (payload.title ?? "").trim();
  if (!title || !payload.startsAt) return { ok: false, error: "A title and a start time are required" };
  const ticketUrl = (payload.ticketUrl ?? "").trim();
  if (ticketUrl && !/^https?:\/\//i.test(ticketUrl)) {
    return { ok: false, error: "The ticket link has to start with http:// or https://" };
  }
  const ticketPrice =
    payload.ticketPrice != null && Number.isFinite(payload.ticketPrice) ? Math.round(payload.ticketPrice) : null;

  const admin = createAdminClient();
  const { error } = await admin.from("events").insert({
    place_id: payload.placeId,
    title,
    description: (payload.description ?? "").trim() || null,
    starts_at: lusakaWallClockToIso(payload.startsAt),
    ends_at: payload.endsAt ? lusakaWallClockToIso(payload.endsAt) : null,
    price_note: (payload.priceNote ?? "").trim() || null,
    ticket_url: ticketUrl || null,
    ticket_price: ticketPrice,
    status: "live"
  });
  if (error) return { ok: false, error: error.message };
  revalidatePath("/whats-on");
  return { ok: true };
}
