import { createPublicClient } from "../../lib/supabase/public";
import { listUpcomingEvents, type EventRow } from "../../lib/supabase/events";
import { getPlaceById } from "../../lib/supabase/places";
import { formatPrice } from "../../lib/price";
import { PROVINCES } from "../../lib/provinces";

export const dynamic = "force-dynamic";

const DAYS_AHEAD = 14;
const TIME_ZONE = "Africa/Lusaka";

interface WhatsOnRow {
  event: EventRow;
  place: { name: string; slug: string; status: string } | null;
}

/**
 * An event is a child of a place, so every event needs its venue. The venue is
 * resolved by id: the events table has no slug column.
 */
async function loadWhatsOn(): Promise<{ rows: WhatsOnRow[]; error: string }> {
  const now = new Date();
  const until = new Date(now.getTime() + DAYS_AHEAD * 86400000);
  try {
    const client = createPublicClient();
    const events = await listUpcomingEvents(client, now, until);
    const placeIds = Array.from(new Set(events.map((event) => event.place_id)));
    const places = await Promise.all(
      placeIds.map(async (id) => ({ id, place: await getPlaceById(client, id) }))
    );
    const byId = new Map(places.map((entry) => [entry.id, entry.place]));
    return {
      rows: events.map((event) => ({ event, place: byId.get(event.place_id) ?? null })),
      error: ""
    };
  } catch (error) {
    console.error("whats-on could not load events", error);
    return { rows: [], error: "We could not load the list right now." };
  }
}

export default async function WhatsOnPage({
  searchParams
}: {
  searchParams: Promise<{ province?: string }>;
}) {
  const [{ rows, error }, search] = await Promise.all([loadWhatsOn(), searchParams]);
  // The bar carries the province, so the page says which town it is about.
  const province = PROVINCES.find((entry) => entry.id === search.province);

  return (
    <main className="whats-on">
      <h1>What&apos;s on{province ? " in " + province.capital : ""}</h1>
      {error ? <p role="alert">{error}</p> : null}
      {rows.length === 0 ? (
        <p>Nothing listed in the next two weeks yet.</p>
      ) : (
        <ul>
          {rows.map(({ event, place }) => (
            <li key={event.id}>
              <h2>{event.title}</h2>
              <p>
                {new Date(event.starts_at).toLocaleString("en-GB", {
                  timeZone: TIME_ZONE,
                  dateStyle: "medium",
                  timeStyle: "short"
                })}
              </p>
              {place ? (
                <p className="event-place">
                  at{" "}
                  {place.status === "live" ? <a href={"/p/" + place.slug}>{place.name}</a> : place.name}
                </p>
              ) : null}
              {event.price_note ? <p>{event.price_note}</p> : null}
              {!event.price_note && event.ticket_price != null ? (
                <p>{formatPrice(event.ticket_price, event.ticket_price, "per_entry")}</p>
              ) : null}
              {event.ticket_url ? (
                <a href={event.ticket_url} target="_blank" rel="noreferrer">Get tickets</a>
              ) : null}
            </li>
          ))}
        </ul>
      )}
    </main>
  );
}
