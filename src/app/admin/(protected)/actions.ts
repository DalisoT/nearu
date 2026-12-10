"use server";

import { revalidatePath } from "next/cache";
import { randomUUID } from "node:crypto";
import { requireAdmin } from "../../../lib/admin-auth";
import { createAdminClient } from "../../../lib/supabase/admin";
import { buildSlug } from "../../../lib/slug";
import { buildPlaceDraftRow, type PlacePayload } from "../../../lib/place-draft";
import { generateClaimToken, hashClaimToken } from "../../../lib/claim-token";
import { whatsappLink } from "../../../lib/whatsapp";
import { readSiteEnv } from "../../../lib/env";
import { MAX_VIDEO_BYTES } from "../../../lib/resize";

type DraftResult =
  | { ok: true; id: string; slug: string; warning?: string }
  | { ok: false; error: string };
type ActionResult = { ok: true } | { ok: false; error: string };
type ClaimResult = { ok: true; link: string; whatsapp: string } | { ok: false; error: string };

export async function saveDraft(payload: PlacePayload): Promise<DraftResult> {
  await requireAdmin();
  const built = buildPlaceDraftRow(payload);
  if (!built.ok) {
    return { ok: false, error: built.error };
  }
  const admin = createAdminClient();
  const row = built.row;

  if (payload.id) {
    const { data, error } = await admin.from("places").update(row).eq("id", payload.id).select().single();
    if (error) return { ok: false, error: error.message };
    revalidatePath("/");
    return { ok: true, id: data.id as string, slug: data.slug as string, warning: built.warning };
  }

  const placeholder = "pending-" + randomUUID().slice(0, 8);
  const { data, error } = await admin.from("places").insert({ ...row, slug: placeholder, status: "draft" }).select().single();
  if (error) return { ok: false, error: error.message };
  const slug = buildSlug(row.name, data.id as string);
  await admin.from("places").update({ slug }).eq("id", data.id);
  return { ok: true, id: data.id as string, slug, warning: built.warning };
}

export async function publishPlace(placeId: string): Promise<ActionResult> {
  await requireAdmin();
  const admin = createAdminClient();

  // A listing with no pin is a name on a list, not a place on the map, so
  // it is refused here rather than published and regretted.
  const { data: place, error: readError } = await admin
    .from("places")
    .select("lat, lng")
    .eq("id", placeId)
    .maybeSingle();
  if (readError) return { ok: false, error: readError.message };
  if (!place) return { ok: false, error: "That listing is not here any more." };
  if (place.lat == null || place.lng == null) {
    return { ok: false, error: "This listing has no pin yet. Drop the pin on the gate, then publish." };
  }

  const { error } = await admin
    .from("places")
    .update({ status: "live", published_at: new Date().toISOString() })
    .eq("id", placeId);
  if (error) return { ok: false, error: error.message };
  revalidatePath("/");
  revalidatePath("/admin");
  return { ok: true };
}

export async function hidePlace(placeId: string): Promise<ActionResult> {
  await requireAdmin();
  const admin = createAdminClient();
  const { error } = await admin.from("places").update({ status: "hidden" }).eq("id", placeId);
  if (error) return { ok: false, error: error.message };
  revalidatePath("/");
  revalidatePath("/admin");
  return { ok: true };
}

export type BatchResult = { ok: true; count: number } | { ok: false; error: string };

/** The part of the queue a bulk action works on. */
export interface DraftFilter {
  category?: string | null;
  area?: string | null;
  q?: string | null;
}

const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/**
 * Publish every draft that matches the filter.
 *
 * The operator is looking at thousands of imported listings at once, so the
 * filter decides what is published and the count comes back so the page can
 * say what happened. Nothing is published without a pin.
 */
export async function publishDrafts(filter: DraftFilter): Promise<BatchResult> {
  await requireAdmin();
  const admin = createAdminClient();
  let query = admin
    .from("places")
    .update({ status: "live", published_at: new Date().toISOString() })
    .eq("status", "draft");
  if (filter.category) query = query.eq("category", filter.category);
  if (filter.area) query = query.eq("area", filter.area);
  if (filter.q) query = query.ilike("name", "%" + filter.q + "%");
  const { data, error } = await query.select("id, lat, lng");
  if (error) return { ok: false, error: error.message };
  const published = (data ?? []).filter((row) => row.lat != null && row.lng != null).length;
  revalidatePath("/");
  revalidatePath("/admin");
  revalidatePath("/admin/queue");
  return { ok: true, count: published };
}

/**
 * Publish the rows the operator ticked.
 *
 * The ids come from the browser, so they are checked before they are used.
 */
export async function publishSelected(ids: string[]): Promise<BatchResult> {
  await requireAdmin();
  const admin = createAdminClient();
  const wanted = (ids ?? []).filter((id) => typeof id === "string" && UUID_PATTERN.test(id)).slice(0, 500);
  if (!wanted.length) return { ok: false, error: "Nothing was selected" };
  const { error } = await admin
    .from("places")
    .update({ status: "live", published_at: new Date().toISOString() })
    .in("id", wanted);
  if (error) return { ok: false, error: error.message };
  revalidatePath("/");
  revalidatePath("/admin");
  revalidatePath("/admin/queue");
  return { ok: true, count: wanted.length };
}

/**
 * Delete the rows the operator ticked.
 *
 * An imported place that turns out to be wrong is better gone than waiting
 * in the queue for ever. The photos and the events go with it.
 */
export async function deleteSelected(ids: string[]): Promise<BatchResult> {
  await requireAdmin();
  const admin = createAdminClient();
  const wanted = (ids ?? []).filter((id) => typeof id === "string" && UUID_PATTERN.test(id)).slice(0, 500);
  if (!wanted.length) return { ok: false, error: "Nothing was selected" };
  const { error } = await admin.from("places").delete().in("id", wanted);
  if (error) return { ok: false, error: error.message };
  revalidatePath("/admin");
  revalidatePath("/admin/queue");
  return { ok: true, count: wanted.length };
}

/**
 * Store one photo for a place.
 *
 * The browser has already resized the picture to 400, 800 and 1600 pixels
 * wide, and those are the only variants that are kept. The original is never
 * sent: on a metered connection the upload is the expensive part, and
 * throwing the original away after paying for it is pure waste.
 */
export async function uploadPhoto(placeId: string, formData: FormData): Promise<ActionResult> {
  await requireAdmin();
  const admin = createAdminClient();
  const base = placeId + "/" + randomUUID();
  const paths: string[] = [];
  for (const [key, width] of [["thumb", 400], ["card", 800], ["full", 1600]] as const) {
    const blob = formData.get(key);
    if (!(blob instanceof File)) continue;
    const path = base + "-" + width + ".jpg";
    const { error } = await admin.storage.from("place-media").upload(path, blob, { contentType: "image/jpeg" });
    if (error) return { ok: false, error: error.message };
    paths.push(path);
  }
  if (paths.length === 0) return { ok: false, error: "No image" };
  const thumb = paths.find((p) => p.endsWith("-400.jpg")) ?? null;
  const card = paths.find((p) => p.endsWith("-800.jpg")) ?? null;
  const full = paths.find((p) => p.endsWith("-1600.jpg")) ?? null;
  const { error } = await admin.from("media").insert({
    place_id: placeId,
    kind: "photo",
    thumb_path: thumb,
    card_path: card,
    full_path: full
  });
  if (error) return { ok: false, error: error.message };
  return { ok: true };
}

export async function uploadVideo(placeId: string, formData: FormData): Promise<ActionResult> {
  await requireAdmin();
  const video = formData.get("video");
  const poster = formData.get("poster");
  if (!(video instanceof File)) return { ok: false, error: "No video" };
  if (video.size > MAX_VIDEO_BYTES) return { ok: false, error: "The clip must be 30 MB or smaller" };
  const admin = createAdminClient();
  const base = placeId + "/" + randomUUID();
  const videoPath = base + ".mp4";
  const posterPath = base + "-poster.jpg";
  const videoUpload = await admin.storage.from("place-media").upload(videoPath, video, { contentType: "video/mp4" });
  if (videoUpload.error) return { ok: false, error: videoUpload.error.message };
  if (poster instanceof File) {
    await admin.storage.from("place-media").upload(posterPath, poster, { contentType: "image/jpeg" });
  }
  const { error } = await admin.from("media").insert({
    place_id: placeId,
    kind: "video",
    poster_path: poster instanceof File ? posterPath : null,
    full_path: videoPath,
    duration_ms: Number(formData.get("duration") ?? 0)
  });
  if (error) return { ok: false, error: error.message };
  return { ok: true };
}

export async function sendClaimLink(placeId: string): Promise<ClaimResult> {
  await requireAdmin();
  const admin = createAdminClient();
  const token = generateClaimToken();
  const { error } = await admin.from("places").update({ claim_token_hash: hashClaimToken(token) }).eq("id", placeId);
  if (error) return { ok: false, error: error.message };
  // The site address is checked here, where the link is built. A link with
  // no host in it is worse than no link at all, because the owner would
  // forward it and it would go nowhere.
  const site = readSiteEnv({ NEXT_PUBLIC_SITE_URL: process.env.NEXT_PUBLIC_SITE_URL });
  if (!site.ok) {
    return { ok: false, error: "NEXT_PUBLIC_SITE_URL is not set, so the claim link cannot be built." };
  }
  const link = site.env.NEXT_PUBLIC_SITE_URL + "/claim/" + token;
  const message = whatsappLink(
    process.env.NEXT_PUBLIC_NEARU_WHATSAPP ?? "",
    "Here is your Nearu edit link: " + link + " — use it to update your hours, prices and details."
  );
  return { ok: true, link, whatsapp: message };
}
