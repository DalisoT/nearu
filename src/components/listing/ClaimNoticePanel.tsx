import { claimNoticeText, type ClaimNotice } from "../../lib/claim-notices";

/**
 * What the owner is told after a claim.
 *
 * A claim can leave two things out: a day of hours that could not be read,
 * and a pin that sits outside the map area. Neither one is visible in the
 * listing itself, so the owner has to be told here.
 */
export function ClaimNoticePanel({ notices }: { notices: ClaimNotice[] }) {
  if (notices.length === 0) return null;
  return (
    <div className="claim-notice" role="status">
      {notices.map((notice, index) => (
        <p key={index}>{claimNoticeText(notice)}</p>
      ))}
    </div>
  );
}
