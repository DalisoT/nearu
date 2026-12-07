/**
 * Client side media helpers. Photos are resized in the browser before upload so
 * that a listing can be published on metered data without a server side image
 * pipeline. The video poster frame is extracted here too, because there is no
 * ffmpeg on Cloudflare Workers.
 */

/** One optional short clip per place, 30 MB maximum. */
export const MAX_VIDEO_BYTES = 30 * 1024 * 1024;

export async function resizeImage(
  file: File,
  widths: number[]
): Promise<{ width: number; height: number; blob: Blob }[]> {
  const bitmap = await createImageBitmap(file);
  const results: { width: number; height: number; blob: Blob }[] = [];
  for (const width of widths) {
    const height = Math.max(1, Math.round((bitmap.height / bitmap.width) * width));
    const canvas = document.createElement("canvas");
    canvas.width = width;
    canvas.height = height;
    const context = canvas.getContext("2d");
    if (!context) continue;
    context.drawImage(bitmap, 0, 0, width, height);
    const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, "image/jpeg", 0.82));
    if (blob) results.push({ width, height, blob });
  }
  bitmap.close();
  return results;
}

export async function extractVideoPoster(file: File, atSeconds = 0.5): Promise<Blob | null> {
  const url = URL.createObjectURL(file);
  const video = document.createElement("video");
  video.preload = "metadata";
  video.muted = true;
  video.src = url;
  await new Promise<void>((resolve) => {
    video.onloadedmetadata = () => resolve();
    video.onerror = () => resolve();
  });
  video.currentTime = atSeconds;
  await new Promise<void>((resolve) => {
    video.onseeked = () => resolve();
    video.onerror = () => resolve();
  });
  const canvas = document.createElement("canvas");
  canvas.width = video.videoWidth || 720;
  canvas.height = video.videoHeight || 1280;
  const context = canvas.getContext("2d");
  if (!context) return null;
  context.drawImage(video, 0, 0, canvas.width, canvas.height);
  const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, "image/jpeg", 0.8));
  URL.revokeObjectURL(url);
  return blob;
}
