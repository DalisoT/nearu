/**
 * Why a visitor is flagging a listing.
 *
 * The reasons are fixed, because they are what the moderation queue sorts by.
 * A free text reason is kept as extra detail, not as the reason itself.
 */

export const REPORT_REASONS = [
  { id: "wrong_pin", label: "The pin is in the wrong place" },
  { id: "closed", label: "It is closed" },
  { id: "not_what_it_claims", label: "It is not what it claims" },
  { id: "duplicate", label: "It is a duplicate of another listing" },
  { id: "other", label: "Something else" }
] as const;

export type ReportReasonId = (typeof REPORT_REASONS)[number]["id"];

export function isReportReason(value: unknown): value is ReportReasonId {
  if (typeof value !== "string") return false;
  return REPORT_REASONS.some((reason) => reason.id === value);
}

export function reportReasonLabel(id: string): string {
  const reason = REPORT_REASONS.find((candidate) => candidate.id === id);
  return reason ? reason.label : "Something else";
}

/** A place id is a uuid. Anything else is not a listing we can flag. */
export function isUuid(value: unknown): value is string {
  return (
    typeof value === "string" &&
    /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(value.trim())
  );
}
