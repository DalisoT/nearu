/**
 * The allowance for the review endpoint.
 *
 * A review is cheaper to abuse than a report, because a report takes a
 * business off the map and a review only adds a voice. It is still worth
 * stopping.
 *
 * The allowance is per connection. Mobile carriers put many phones behind one
 * address, so the allowance is generous: ten reviews in an hour from one
 * address, and three a day from one address on one place. The second one is
 * what stops one person working through a list of places.
 *
 * The counter lives in the memory of the running instance. On a busy edge
 * network a request can land on another instance, so this slows a flood down
 * without pretending to stop it.
 */

export const REVIEW_WINDOW_MS = 60 * 60 * 1000;
export const REVIEW_MAX_PER_WINDOW = 10;
export const REVIEW_PLACE_WINDOW_MS = 24 * 60 * 60 * 1000;
export const REVIEW_MAX_PER_PLACE_PER_DAY = 3;

interface Window {
  count: number;
  startedAt: number;
}

const windows = new Map<string, Window>();
const placeWindows = new Map<string, Window>();
/** The places a connection has spent allowance on, so a reset can clear them. */
const connectionPlaces = new Map<string, Set<string>>();

/** How many reviews this connection has sent inside the current window. */
export function reviewCount(key: string, now: number = Date.now()): number {
  const window = windows.get(key);
  if (!window) return 0;
  if (now - window.startedAt >= REVIEW_WINDOW_MS) return 0;
  return window.count;
}

/** How many reviews this connection has sent on this place today. */
export function placeReviewCount(key: string, placeId: string, now: number = Date.now()): number {
  const window = placeWindows.get(placeWindowKey(key, placeId));
  if (!window) return 0;
  if (now - window.startedAt >= REVIEW_PLACE_WINDOW_MS) return 0;
  return window.count;
}

/** Whether this connection has room left in either window. */
export function isReviewAllowed(key: string, placeId: string, now: number = Date.now()): boolean {
  return (
    reviewCount(key, now) < REVIEW_MAX_PER_WINDOW &&
    placeReviewCount(key, placeId, now) < REVIEW_MAX_PER_PLACE_PER_DAY
  );
}

/** Count a review against the connection and against the place. */
export function recordReview(key: string, placeId: string, now: number = Date.now()): void {
  count(windows, key, REVIEW_WINDOW_MS, now);
  count(placeWindows, placeWindowKey(key, placeId), REVIEW_PLACE_WINDOW_MS, now);
  const places = connectionPlaces.get(key) ?? new Set<string>();
  places.add(placeId);
  connectionPlaces.set(key, places);
}

/**
 * Forget the counters.
 *
 * A connection's own counter and the counters of the places it has spent
 * allowance on are cleared together. Clearing one and not the other would
 * leave a connection blocked by a review the reset was meant to forget.
 */
export function clearReviews(key?: string): void {
  if (key === undefined) {
    windows.clear();
    placeWindows.clear();
    connectionPlaces.clear();
    return;
  }
  windows.delete(key);
  for (const placeId of connectionPlaces.get(key) ?? []) {
    placeWindows.delete(placeWindowKey(key, placeId));
  }
  connectionPlaces.delete(key);
}

/** The key a place window is stored under, so one connection cannot spend another's. */
function placeWindowKey(key: string, placeId: string): string {
  return key + ":" + placeId;
}

/** Count one against a window and forget the windows that are over. */
function count(store: Map<string, Window>, key: string, length: number, now: number): void {
  const window = store.get(key);
  if (!window || now - window.startedAt >= length) {
    store.set(key, { count: 1, startedAt: now });
  } else {
    window.count += 1;
  }
  for (const [other, entry] of store) {
    if (now - entry.startedAt >= length) store.delete(other);
  }
}