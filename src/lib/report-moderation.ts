/**
 * The moderation queue for reported listings.
 *
 * A report hides a listing until an operator looks at it. The rules for what
 * an operator can do with a report live here, away from the server action,
 * so they can be tested without a database.
 */

export type ReportResolution = "restore" | "hide";

export const REPORT_RESOLUTIONS: readonly ReportResolution[] = ["restore", "hide"];

export function isReportResolution(value: unknown): value is ReportResolution {
  return value === "restore" || value === "hide";
}

/**
 * The status a place goes to when a report is resolved this way.
 *
 * Restoring puts the listing back on the map. Hiding keeps it off the map
 * for good, which is what happens when the report was right.
 */
export function statusForResolution(resolution: ReportResolution): "live" | "hidden" {
  return resolution === "restore" ? "live" : "hidden";
}

/**
 * A short label for the reporter.
 *
 * The token is a random id kept on the reporter's own device. It is not an
 * identity, but it is enough to tell one device from another, which is what
 * the operator needs to see a flood coming from one place.
 */
export function reporterLabel(token: string | null | undefined): string {
  if (!token) return "no device id";
  const trimmed = token.trim();
  if (trimmed === "") return "no device id";
  return trimmed.length <= 12 ? trimmed : trimmed.slice(0, 12) + "\u2026";
}

/**
 * How long ago something happened, in words an operator can read at a glance.
 */
export function timeAgo(iso: string | null | undefined, now: number = Date.now()): string {
  if (!iso) return "unknown";
  const at = Date.parse(iso);
  if (Number.isNaN(at)) return "unknown";
  const seconds = Math.max(0, Math.round((now - at) / 1000));
  if (seconds < 60) return "just now";
  const minutes = Math.round(seconds / 60);
  if (minutes < 60) return minutes + (minutes === 1 ? " minute ago" : " minutes ago");
  const hours = Math.round(minutes / 60);
  if (hours < 24) return hours + (hours === 1 ? " hour ago" : " hours ago");
  const days = Math.round(hours / 24);
  return days + (days === 1 ? " day ago" : " days ago");
}
