"use client";

import { useState } from "react";
import { resizeImage, extractVideoPoster, MAX_VIDEO_BYTES } from "../../lib/resize";
import { uploadPhoto, uploadVideo } from "../../app/admin/(protected)/actions";

interface Props {
  placeId: string;
}

export function PhotoUploader({ placeId }: Props) {
  const [status, setStatus] = useState("");
  const [busy, setBusy] = useState(false);

  async function handlePhotos(files: FileList | null) {
    if (!files || files.length === 0) return;
    setBusy(true);
    try {
      for (const file of Array.from(files)) {
        const sizes = await resizeImage(file, [400, 800, 1600]);
        const formData = new FormData();
        const byWidth = new Map(sizes.map((size) => [size.width, size.blob]));
        const thumb = byWidth.get(400);
        const card = byWidth.get(800);
        const full = byWidth.get(1600);
        if (thumb) formData.append("thumb", thumb, "thumb.jpg");
        if (card) formData.append("card", card, "card.jpg");
        if (full) formData.append("full", full, "full.jpg");
        // The original is not sent. The browser has already resized it, the
        // server only keeps the three sizes, and uploading a full resolution
        // picture only to throw it away costs real data on a metered phone.
        const result = await uploadPhoto(placeId, formData);
        if (!result.ok) throw new Error(result.error);
        setStatus("Uploaded " + file.name);
      }
    } catch (error) {
      setStatus(error instanceof Error ? error.message : "Upload failed");
    } finally {
      setBusy(false);
    }
  }

  async function handleVideo(file: File | undefined) {
    if (!file) return;
    if (file.size > MAX_VIDEO_BYTES) {
      setStatus("That clip is over 30 MB. Send a shorter one.");
      return;
    }
    setBusy(true);
    try {
      const poster = await extractVideoPoster(file);
      const formData = new FormData();
      formData.append("video", file, "clip.mp4");
      if (poster) formData.append("poster", poster, "poster.jpg");
      const result = await uploadVideo(placeId, formData);
      if (!result.ok) throw new Error(result.error);
      setStatus("Uploaded the clip");
    } catch (error) {
      setStatus(error instanceof Error ? error.message : "Upload failed");
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="photo-uploader">
      <h2>3. Photos</h2>
      <input
        type="file"
        accept="image/*"
        multiple
        disabled={busy}
        onChange={(event) => handlePhotos(event.target.files)}
      />
      <input
        type="file"
        accept="video/*"
        disabled={busy}
        onChange={(event) => handleVideo(event.target.files?.[0])}
      />
      <p className="hint">One optional short clip. Photos are resized to 400, 800 and 1600 pixels automatically.</p>
      {status ? <p role="status">{status}</p> : null}
    </section>
  );
}
