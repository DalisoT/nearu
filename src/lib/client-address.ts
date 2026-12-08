/**
 * Where a request came from.
 *
 * Cloudflare sets cf-connecting-ip on every request it forwards and rewrites
 * it to the real address of the caller, so that is the only header whose
 * value can be trusted. The forwarded header is set by the caller, so it is
 * only read for its rightmost hop: that is the hop the closest proxy added,
 * and on the deployment target it is the real address as well.
 *
 * The two are kept in separate namespaces on purpose. A caller that forges
 * the forwarded header lands in a bucket of its own and can never lock the
 * operator out of the admin area by aiming at the operator's address.
 */

export interface HeaderReader {
  get(name: string): string | null;
}

/** The address Cloudflare set, when it set one. */
export function trustedClientAddress(headers: HeaderReader): string | null {
  const direct = headers.get("cf-connecting-ip");
  if (!direct) return null;
  const trimmed = direct.trim();
  return trimmed === "" ? null : trimmed;
}

/**
 * The rightmost hop of the forwarded header.
 *
 * The leftmost value is the one the caller wrote, so it is never read. The
 * rightmost value is the one the closest proxy added.
 */
export function forwardedClientAddress(headers: HeaderReader): string | null {
  const forwarded = headers.get("x-forwarded-for");
  if (!forwarded) return null;
  const hops = forwarded
    .split(",")
    .map((hop) => hop.trim())
    .filter((hop) => hop !== "");
  const last = hops[hops.length - 1];
  return last ?? null;
}

/**
 * The key a rate limit counts against.
 *
 * The trusted address is kept apart from the forwarded one, so a forged
 * header cannot aim at a real address. When neither header is there the key
 * is shared by every such caller, because an unknown caller must not be able
 * to buy unlimited attempts by leaving the headers off.
 */
export function clientAddressKey(headers: HeaderReader): string {
  const trusted = trustedClientAddress(headers);
  if (trusted) return "cf:" + trusted;
  const forwarded = forwardedClientAddress(headers);
  if (forwarded) return "xff:" + forwarded;
  return "xff:unknown";
}
