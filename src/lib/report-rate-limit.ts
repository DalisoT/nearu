/**
 * A request counter for the public report endpoint.
 *
 * One tap on "Report this place" takes a business off the map, so the
 * endpoint has to be cheap to abuse and still open to a real visitor.
 *
 * The allowance is per address and per hour. Mobile carriers put many phones
 * behind one address, so the allowance is generous: thirty reports in an
 * hour from one address. Nobody browsing a map sends thirty reports in an
 * hour, and a competitor knocking a rival off the map can only do it thirty
 * times an hour, every one of which the operator can undo from the
 * moderation queue in one click.
 *
 * The counter lives in the memory of the running instance. On a busy edge
 * network a request can land on another instance, so this slows a flood
 * down without pretending to stop it. That is enough here, because the
 * moderation queue is the real answer to a report that should not have been
 * made.
 */

export const REPORT_WINDOW_MS = 60 * 60 * 1000;
export const REPORT_MAX_PER_WINDOW = 30;

interface Window {
  count: number;
  startedAt: number;
}

const windows = new Map<string, Window>();

/** How many reports this address has sent inside the current window. */
export function reportCount(key: string, now: number = Date.now()): number {
  const window = windows.get(key);
  if (!window) return 0;
  if (now - window.startedAt >= REPORT_WINDOW_MS) return 0;
  return window.count;
}

/** Whether this address has room left in the current window. */
export function isReportAllowed(key: string, now: number = Date.now()): boolean {
  return reportCount(key, now) < REPORT_MAX_PER_WINDOW;
}

/**
 * Count one report against the address.
 *
 * The window is fixed, not sliding: the count starts again once the window
 * is over, so an address cannot spread its allowance over the hour.
 */
export function recordReport(key: string, now: number = Date.now()): void {
  const window = windows.get(key);
  if (!window || now - window.startedAt >= REPORT_WINDOW_MS) {
    windows.set(key, { count: 1, startedAt: now });
  } else {
    window.count += 1;
  }
  prune(now);
}

/** Forget the counters. Used by the tests. */
export function clearReports(key?: string): void {
  if (key === undefined) windows.clear();
  else windows.delete(key);
}

/** Forget the windows that are over. */
function prune(now: number): void {
  for (const [key, window] of windows) {
    if (now - window.startedAt >= REPORT_WINDOW_MS) windows.delete(key);
  }
}
