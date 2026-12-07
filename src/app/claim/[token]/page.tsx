import { notFound, redirect } from "next/navigation";
import { priceUnitLabel } from "../../../../lib/catalog";
import { applyClaim, findPlaceByClaimToken } from "../../../../lib/claims";
import { DAY_ORDER, HOUR_PRESETS, formatHours, type WeekHours } from "../../../../lib/hours";
import { formatPrice } from "../../../../lib/price";

export const dynamic = "force-dynamic";

export default async function ClaimPage({
  params,
  searchParams
}: {
  params: Promise<{ token: string }>;
  searchParams: Promise<{ error?: string }>;
}) {
  const [{ token }, { error: errorParam }] = await Promise.all([params, searchParams]);
  const errorMessage = typeof errorParam === "string" ? errorParam : null;

  const place = await findPlaceByClaimToken(token);
  if (!place) notFound();

  const hours = place.hours ?? {};
  const preset = HOUR_PRESETS.find((candidate) => hoursKey(candidate.hours) === hoursKey(hours));
  const hoursSummary = preset ? preset.label : formatHours(hours) || "not listed";
  const status = place.status;

  async function submit(formData: FormData) {
    "use server";
    const result = await applyClaim({
      token,
      name: String(formData.get("name") ?? ""),
      landmark: String(formData.get("landmark") ?? ""),
      phone: String(formData.get("phone") ?? ""),
      priceMin: readNumber(formData.get("priceMin")),
      priceMax: readNumber(formData.get("priceMax")),
      priceUnit: String(formData.get("priceUnit") ?? "") || null,
      hours
    });

    if (!result.ok) {
      redirect("/claim/" + encodeURIComponent(token) + "?error=" + encodeURIComponent(result.error));
    }
    redirect(status === "live" ? "/p/" + result.slug : "/");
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
        <label>
          Name
          <input name="name" defaultValue={place.name} required />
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
          WhatsApp number
          <input name="phone" defaultValue={place.phone ?? ""} />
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
        <p className="hint">
          Price is currently {formatPrice(place.price_min, place.price_max, place.price_unit)}. Opening
          hours: {hoursSummary}. Message us on WhatsApp to change your hours.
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
