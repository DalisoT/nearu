"use client";

import { useState } from "react";
import type { MediaRow } from "../../lib/supabase/media";
import { mediaUrl } from "../../lib/whatsapp";

interface Props {
  media: MediaRow[];
  bucket: string;
  alt: string;
}

/**
 * The one short clip on a listing.
 *
 * The poster frame is shown first and the clip itself only loads after the
 * visitor taps play. Autoplay is deliberately absent: data in Zambia is
 * metered, the spec asks for poster first loading with no autoplaying video,
 * and a visitor on a phone should never pay for a clip they did not ask for.
 */
export function ListingVideo({ media, bucket, alt }: Props) {
  const [playing, setPlaying] = useState(false);
  const clip = media.find((item) => item.kind === "video" && item.full_path);
  if (!clip) return null;
  const src = mediaUrl(bucket, clip.full_path);
  if (!src) return null;
  const poster = mediaUrl(bucket, clip.poster_path);

  return (
    <div className="listing-video">
      {playing ? (
        <video
          controls
          playsInline
          preload="metadata"
          poster={poster ?? undefined}
          src={src}
          aria-label={alt}
        />
      ) : (
        <button type="button" className="listing-video-poster" onClick={() => setPlaying(true)}>
          {poster ? <img src={poster} alt={alt} loading="lazy" /> : null}
          <span className="listing-video-play">Play the clip</span>
        </button>
      )}
    </div>
  );
}
