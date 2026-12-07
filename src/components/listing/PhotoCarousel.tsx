"use client";

import { useState } from "react";
import type { MediaRow } from "../../lib/supabase/media";
import { mediaUrl } from "../../lib/whatsapp";

interface Props {
  media: MediaRow[];
  bucket: string;
  alt: string;
}

export function PhotoCarousel({ media, bucket, alt }: Props) {
  const [index, setIndex] = useState(0);
  const photos = media.filter((item) => item.kind === "photo");
  if (photos.length === 0) {
    return <div className="carousel empty">No photos yet</div>;
  }
  const current = photos[Math.min(index, photos.length - 1)];
  const src = mediaUrl(bucket, current.full_path ?? current.card_path);
  return (
    <div className="carousel">
      {src ? <img src={src} alt={alt} loading="eager" /> : null}
      {photos.length > 1 ? (
        <div className="carousel-nav">
          <button type="button" onClick={() => setIndex((index - 1 + photos.length) % photos.length)}>
            Previous
          </button>
          <span>{index + 1} / {photos.length}</span>
          <button type="button" onClick={() => setIndex((index + 1) % photos.length)}>
            Next
          </button>
        </div>
      ) : null}
    </div>
  );
}
