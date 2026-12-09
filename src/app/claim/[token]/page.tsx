import { notFound, redirect } from "next/navigation";
import { CATEGORIES, priceUnitLabel } from "../../../lib/catalog";
import { nearestProvince, provinceArchiveUrl } from "../../../lib/provinces";
import { readTilesHost } from "../../../lib/env";
import { applyClaim, findPlaceByClaimToken } from "../../../lib/claims";
import { DAY_ORDER, HOUR_PRESETS, formatHours, readWeekHours, type WeekHours } from "../../../lib/hours";
import { formatPrice } from "../../../lib/price";
import { formatClaimNotices, parseClaimNotices } from "../../../lib/claim-notices";
import { ClaimHoursPicker } from "../../../components/listing/ClaimHoursPicker";
import { ClaimNoticePanel } from "../../../components/listing/ClaimNoticePanel";
import { ClaimPinField } from "../../../components/listing/ClaimPinField";

export const dynamic = "force-dynamic";

export default async function ClaimPage({
  params,
  searchParams
}: {
  params: Promise<{ token: string }>;
  searchParams: Promise<{ error?: string; saved?: string; slug?: string; notices?: string | string[] }>;
}) {
  const [{ token }, search] = await Promise.all([params, searchParams]);
  const errorMessage = typeof search.error === "string" ? search.error : null;

  // The claim is done and the token is spent, so there is no listing to look
  // up any more. The owner is told what was saved and what was left out.
  if (search.saved === "1") {
    return (
      <main className="claim-page">
        <h1>Your listing is updated</h1>
        <p>Everything you changed has been saved.</p>
        <ClaimNoticePanel notices={parseClaimNotices(search.notices)} />
        {typeof search.slug === "string" && search.slug !== "" ? (
          <p>
            <a href={"/p/" + search.slug}>See your listing</a>
          </p>
        ) : null}
      </main>
    );
  }

  const place = await findPlaceByClaimToken(token);
  if (!place) notFound();

  // The stored hours are read before they are shown. A row left over from
  // before the hours validation existed must not be posted back at the
  // server, or the owner would never be able to claim their own listing.
  const hours = readWeekHours(place.hours)?.hours ?? {};
  const preset = HOUR_PRESETS.find((candidate) => hoursKey(candidate.hours) === hoursKey(hours));
  const hoursSummary = preset ? preset.label : formatHours(hours) || "not listed";
  const status = place.status;

  // The map the owner sees is the map of their own province, not of Lusaka.
  const province = nearestProvince({ lat: place.lat, lng: place.lng });
  const tilesHost = readTilesHost({ NEXT_PUBLIC_PMTILES_URL: process.env.NEXT_PUBLIC_PMTILES_URL });
  const archiveUrl = tilesHost ? provinceArchiveUrl(tilesHost, province.id) : undefined;

  async function submit(formData: FormData) {
    "use server";
    const result = await applyClaim({
      token,
      landmark: String(formData.get("landmark") ?? ""),
      lat: readNumber(formData.get("lat")),
      lng: readNumber(formData.get("lng")),
      category: String(formData.get("category") ?? ""),
      details: String(formData.get("details") ?? ""),
      priceMin: readNumber(formData.get("priceMin")),
      priceMax: readNumber(formData.get("priceMax")),
      priceUnit: String(formData.get("priceUnit") ?? "") || null,
      hours: readHours(formData.get("hours"))
    });

    if (!result.ok) {
      redirect("/claim/" + encodeURIComponent(token) + "?error=" + encodeURIComponent(result.error));
    }

    // The owner is sent to their listing, with a note about anything that
    // was left out. A listing that is not live yet has no page to send them
    // to, so they get the confirmation here instead.
    const notices = formatClaimNotices(result.notices);
    if (status === "live") {
      const query = new URLSearchParams();
      query.set("updated", "1");
      if (notices !== "") query.set("notices", notices);
      redirect("/p/" + result.slug + "?" + query.toString());
    }
    const query = new URLSearchParams();
    query.set("saved", "1");
    query.set("slug", result.slug);
    if (notices !== "") query.set("notices", notices);
    redirect("/claim/" + encodeURIComponent(token) + "?" + query.toString());
  }

  return (
    <main className="claim-page">
      <h1>Update your listing</h1>
      <p>You are updating {place.name}. This link works once.</p>
      {errorMessage ? (
        <p className="claim-error" role="alert">
          {errorMessage}
        </p>
      ) : null}
      <form action={submit}>
        <ClaimPinField lat={place.lat} lng={place.lng} archiveUrl={archiveUrl} />
        <label>
          What kind of place is it
          <select name="category" defaultValue={place.category}>
            {CATEGORIES.map((category) => (
              <option key={category.id} value={category.id}>
                {category.label}
              </option>
            ))}
          </select>
        </label>
        <label>
          How to find you
          <input
            name="landmark"
            defaultValue={place.landmark ?? ""}
            placeholder="after the Manda Road turnoff"
          />
        </label>
        <label>
          Details
          <textarea
            name="details"
            defaultValue={place.description ?? ""}
            placeholder="What should people know before they come?"
            rows={4}
          />
        </label>
        <label>
          Price from (K)
          <input name="priceMin" type="number" min={0} defaultValue={place.price_min ?? ""} />
        </label>
        <label>
          Price to (K)
          <input name="priceMax" type="number" min={0} defaultValue={place.price_max ?? ""} />
        </label>
        <label>
          Price per
          <input
            name="priceUnit"
            defaultValue={priceUnitLabel(place.price_unit)}
            placeholder="per night"
          />
        </label>
        <ClaimHoursPicker initialHours={hours} />
        <p className="hint">
          Price is currently {formatPrice(place.price_min, place.price_max, place.price_unit)}. Opening
          hours: {hoursSummary}.
        </p>
        <p className="hint">
          You can change your hours, your price, how to find you, your details, what kind of place it is
          and where the pin sits here. The name and the number we list stay as they are, because this
          link travels over WhatsApp. Message us on WhatsApp if either of those is wrong.
        </p>
        <button type="submit">Save my listing</button>
      </form>
    </main>
  );
}

function readNumber(value: FormDataEntryValue | null): number | null {
  if (value === null) return null;
  const text = String(value).trim();
  if (text === "") return null;
  const parsed = Number(text);
  return Number.isFinite(parsed) ? parsed : null;
}

/**
 * The hours arrive as a JSON string. It is handed to the server as it is and
 * validated there, so a value that cannot be read is refused instead of
 * stored.
 */
function readHours(value: FormDataEntryValue | null): string | undefined {
  if (value === null) return undefined;
  const text = String(value).trim();
  if (text === "") return undefined;
  return text;
}

/**
 * A stable string for a week of opening hours, so a preset can be recognised
 * whatever order the days arrive in.
 */
function hoursKey(hours: WeekHours): string {
  return DAY_ORDER.map((day) => {
    const entry = hours[day];
    return entry ? day + ":" + entry.open + "-" + entry.close : "";
  })
    .filter((part) => part !== "")
    .join("|");
}
