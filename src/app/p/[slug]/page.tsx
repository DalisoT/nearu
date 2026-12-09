import { notFound } from "next/navigation";
import { getPlaceBySlug } from "../../../lib/supabase/places";
import { listMediaForPlaces } from "../../../lib/supabase/media";
import { listEventsForPlace } from "../../../lib/supabase/events";
import { createPublicClient } from "../../../lib/supabase/public";
import { categoryLabel } from "../../../lib/catalog";
import { PhotoCarousel } from "../../../components/listing/PhotoCarousel";
import { ListingVideo } from "../../../components/listing/ListingVideo";
import { ListingOpenBeacon } from "../../../components/listing/ListingOpenBeacon";
import { PriceTag } from "../../../components/listing/PriceTag";
import { HoursRow } from "../../../components/listing/HoursRow";
import { ActionBar } from "../../../components/listing/ActionBar";
import { ClaimPanel } from "../../../components/listing/ClaimPanel";
import { ClaimNoticePanel } from "../../../components/listing/ClaimNoticePanel";
import { parseClaimNotices } from "../../../lib/claim-notices";

export const dynamic = "force-dynamic";

const BUCKET = "place-media";

export default async function PlacePage({
  params,
  searchParams
}: {
  params: Promise<{ slug: string }>;
  searchParams: Promise<{ updated?: string; notices?: string | string[]; lat?: string; lng?: string; zoom?: string }>;
}) {
  const [{ slug }, search] = await Promise.all([params, searchParams]);
  const client = createPublicClient();
  const place = await getPlaceBySlug(client, slug);
  if (!place || place.status !== "live") notFound();

  const [media, events] = await Promise.all([
    listMediaForPlaces(client, [place.id]),
    listEventsForPlace(client, place.id)
  ]);

  // The owner is sent here after a claim, and told what was left out.
  const notices = parseClaimNotices(search.notices);

  // The map travels with the link, so the way back lands where the reader
  // left the map.
  const back =
    search.lat && search.lng
      ? "/?lat=" + search.lat + "&lng=" + search.lng + (search.zoom ? "&zoom=" + search.zoom : "")
      : "";

  return (
    <main className="listing">
      {back ? <a className="back-link" href={back}>← Back to the map</a> : null}
      {search.updated === "1" ? (
        <div className="claim-saved" role="status">
          <p>Your changes are saved.</p>
          <ClaimNoticePanel notices={notices} />
        </div>
      ) : null}
      <ListingOpenBeacon placeId={place.id} />
      <PhotoCarousel media={media} bucket={BUCKET} alt={place.name} />
      <ListingVideo media={media} bucket={BUCKET} alt={place.name} />
      <section className="listing-body">
        <h1>{place.name}</h1>
        <p className="listing-category">{categoryLabel(place.category)}</p>
        {place.tagline ? <p className="listing-tagline">{place.tagline}</p> : null}
        <PriceTag min={place.price_min} max={place.price_max} unit={place.price_unit} />
        <HoursRow hours={place.hours} />
        {place.landmark ? <p className="listing-landmark">{place.landmark}</p> : null}
        {place.description ? <p className="listing-description">{place.description}</p> : null}

        {events.length > 0 ? (
          <section className="listing-events">
            <h2>What&apos;s on</h2>
            <ul>
              {events.map((event) => (
                <li key={event.id}>
                  <strong>{event.title}</strong>
                  <span>{new Date(event.starts_at).toLocaleString("en-GB", { timeZone: "Africa/Lusaka" })}</span>
                  {event.price_note ? <span>{event.price_note}</span> : null}
                </li>
              ))}
            </ul>
          </section>
        ) : null}

        <ActionBar
          id={place.id}
          name={place.name}
          slug={place.slug}
          phone={place.phone}
          whatsapp={place.whatsapp}
          lat={place.lat}
          lng={place.lng}
        />
        <ClaimPanel placeId={place.id} claimed={place.owner_claimed} />
      </section>
    </main>
  );
}
