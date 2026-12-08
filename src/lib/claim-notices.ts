import { DAY_NAMES, type DayKey } from "./hours";

/**
 * What the owner is told after a claim.
 *
 * A claim can leave two things out: a day of hours that could not be read,
 * and a pin that sits outside the map area. The owner has to be told about
 * both, because neither one is visible in the listing they are sent to.
 */

export type ClaimNotice =
  | { code: "hours_left_out"; days: DayKey[] }
  | { code: "pin_outside_map" };

/**
 * The notices in one string, so they can travel in a link.
 *
 * The codes are short and fixed. The days are the only variable part.
 */
export function formatClaimNotices(notices: ClaimNotice[]): string {
  return notices
    .map((notice) =>
      notice.code === "hours_left_out" ? notice.code + ":" + notice.days.join(",") : notice.code
    )
    .filter((part) => part !== "")
    .join("|");
}

/**
 * Read the notices back out of a link.
 *
 * Anything that is not a notice we know is dropped. A link is not a place to
 * keep instructions for the page.
 */
export function parseClaimNotices(value: string | string[] | undefined | null): ClaimNotice[] {
  if (!value) return [];
  const raw = Array.isArray(value) ? value[0] : value;
  if (!raw) return [];
  const notices: ClaimNotice[] = [];
  for (const part of raw.split("|")) {
    const [code, days] = part.split(":");
    if (code === "pin_outside_map") {
      notices.push({ code: "pin_outside_map" });
      continue;
    }
    if (code === "hours_left_out") {
      const parsed = (days ?? "")
        .split(",")
        .filter((day): day is DayKey => day in DAY_NAMES);
      if (parsed.length > 0) notices.push({ code: "hours_left_out", days: parsed });
    }
  }
  return notices;
}

/** The sentence the owner reads. */
export function claimNoticeText(notice: ClaimNotice): string {
  if (notice.code === "pin_outside_map") {
    return "The pin on this listing is outside Greater Lusaka, so we left it where it was. Send us a message on WhatsApp and we will move it.";
  }
  const names = notice.days.map((day) => DAY_NAMES[day]).join(", ");
  const was = notice.days.length === 1 ? "day was" : "days were";
  return "We could not read the opening hours for " + names + ", so that " + was + " left out. Everything else you changed was saved.";
}
