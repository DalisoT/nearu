"use server";

import { revalidatePath } from "next/cache";
import { randomUUID } from "node:crypto";
import { requireAdmin } from "../../../lib/admin-auth";
import { createAdminClient } from "../../../lib/supabase/admin";
import { buildSlug } from "../../../lib/slug";
import { bandForRange } from "../../../lib/price";
import { generateClaimToken, hashClaimToken } from "../../../lib/claim-token";
import { whatsappLink } from "../../../lib/whatsapp";
import { MAX_VIDEO_BYTES } from "../../../lib/resize";
import type { WeekHours } from "../../../lib/hours";

export interface PlacePayload {
  id?: string;
  name: string;
  category: string;
  lat: number;
  lng: number;
  area?: string;
  landmark?: string;
  phone?: string;
  whatsapp?: string;
  description?: string;
  priceMin?: number | null;
  priceMax?: number | null;
  priceUnit?: string | null;
  hours?: WeekHours;
  attributes?: Record<string, boolean>;
}

type DraftResult = { ok: true; id: string; slug: string } | { ok: false; error: string };
type ActionResult = { ok: true } | { ok: false; error: string };
type ClaimResult = { ok: true; link: string; whatsapp: string } | { ok: false; error: string };

export async function saveDraft(payload: PlacePayload): Promise<DraftResult> {
  await requireAdmin();
  if (!payload.name || payload.name.trim().length < 2) {
    return { ok: false, error: "A name is required" };
  }
  if (typeof payload.lat !== "number" || typeof payload.lng !== "number") {
    return { ok: false, error: "A pin is required" };
  }
  const admin = createAdminClient();
  const band = bandForRange(payload.priceMin ?? null, payload.priceMax ?? null);
  const row = {
    name: payload.name.trim(),
    category: payload.category,
    lat: payload.lat,
    lng: payload.lng,
    area: payload.area ?? null,
    landmark: payload.landmark ?? null,
    phone: payload.phone ?? null,
    whatsapp: payload.whatsapp ?? null,
    description: payload.description ?? null,
    price_band: band,
    price_min: payload.priceMin ?? null,
    price_max: payload.priceMax ?? null,
    price_unit: payload.priceUnit ?? null,
    hours: payload.hours ?? {},
    attributes: payload.attributes ?? {}
  };

  if (payload.id) {
    const { data, error } = await admin.from("places").update(row).eq("id", payload.id).select().single();
    if (error) return { ok: false, error: error.message };
    revalidatePath("/");
    return { ok: true, id: data.id as string, slug: data.slug as string };
  }

  const placeholder = "pending-" + randomUUID().slice(0, 8);
  const { data, error } = await admin.from("places").insert({ ...row, slug: placeholder, status: "draft" }).select().single();
  if (error) return { ok: false, error: error.message };
  const slug = buildSlug(row.name, data.id as string);
  await admin.from("places").update({ slug }).eq("id", data.id);
  return { ok: true, id: data.id as string, slug };
}

export async function publishPlace(placeId: string): Promise<ActionResult> {
  await requireAdmin();
  const admin = createAdminClient();
  const { error } = await admin
    .from("places")
    .update({ status: "live", published_at: new Date().toISOString() })
    .eq("id", placeId);
  if (error) return { ok: false, error: error.message };
  revalidatePath("/");
  return { ok: true };
}

export async function hidePlace(placeId: string): Promise<ActionResult> {
  await requireAdmin();
  const admin = createAdminClient();
  const { error } = await admin.from("places").update({ status: "hidden" }).eq("id", placeId);
  if (error) return { ok: false, error: error.message };
  revalidatePath("/");
  return { ok: true };
}

export async function uploadPhoto(placeId: string, formData: FormData): Promise<ActionResult> {
  await requireAdmin();
  const file = formData.get("file");
  if (!(file instanceof File)) return { ok: false, error: "No file" };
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
  const site = process.env.NEXT_PUBLIC_SITE_URL ?? "";
  const link = site + "/claim/" + token;
  const message = whatsappLink(
    process.env.NEXT_PUBLIC_NEARU_WHATSAPP ?? "",
    "Here is your Nearu edit link: " + link + " — use it to update your hours, prices and photos."
  );
  return { ok: true, link, whatsapp: message };
}
