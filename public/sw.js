// The Nearu service worker.
//
// It is hand written on purpose. The basemap is a single PMTiles archive that
// the map reads over HTTP with Range requests, and a generic cache first
// framework cannot answer a range request: it would cache the partial body
// and serve it as if it were the whole file.
//
// The archive is fetched once, whole, and cached. Every later range request is
// answered from that cached copy by slicing the bytes by hand.

/**
 * The cache names carry a version.
 *
 * The version goes up whenever the copy of an archive changes under the same
 * name. A browser that kept the old bytes would read the new archive at the
 * old offsets and show an empty map, which is exactly what happened when
 * the country was split into one archive per province.
 */
const APP_CACHE = "nearu-app-v2";
const TILE_CACHE = "nearu-tiles-v2";

async function cacheFirst(request, cacheName) {
  const cache = await caches.open(cacheName);
  const cached = await cache.match(request);
  if (cached) return cached;
  const response = await fetch(request);
  if (response.ok) cache.put(request, response.clone());
  return response;
}

async function networkFirst(request, cacheName) {
  const cache = await caches.open(cacheName);
  try {
    const response = await fetch(request);
    if (response.ok) cache.put(request, response.clone());
    return response;
  } catch (error) {
    const cached = await cache.match(request);
    if (cached) return cached;
    throw error;
  }
}

/**
 * Parses a single range header, "bytes=start-end", against the size of the
 * cached file. Returns null when the range cannot be served.
 */
function parseRange(header, total) {
  const match = /^bytes=(\d*)-(\d*)$/.exec(header.trim());
  if (!match) return null;

  const startText = match[1];
  const endText = match[2];
  if (startText === "" && endText === "") return null;

  let start;
  let end;
  if (startText === "") {
    // A suffix range asks for the last bytes of the file.
    const length = Number(endText);
    if (!Number.isFinite(length) || length <= 0) return null;
    start = Math.max(0, total - length);
    end = total - 1;
  } else {
    start = Number(startText);
    end = endText === "" ? total - 1 : Number(endText);
  }

  if (!Number.isFinite(start) || !Number.isFinite(end)) return null;
  if (start < 0 || start > end || start >= total) return null;
  return { start, end: Math.min(end, total - 1) };
}

/**
 * Builds the 206 Partial Content answer for a range of a cached file.
 */
function sliceRange(buffer, start, end) {
  const total = buffer.byteLength;
  const slice = buffer.slice(start, end + 1);
  return new Response(slice, {
    status: 206,
    headers: {
      "Content-Type": "application/octet-stream",
      "Content-Range": `bytes ${start}-${end}/${total}`,
      "Content-Length": String(slice.byteLength),
      "Accept-Ranges": "bytes"
    }
  });
}

/**
 * Returns the whole file as an ArrayBuffer. The file is fetched once, with no
 * Range header, so the server sends all of it, and then cached.
 */
async function fileBuffer(cache, url) {
  const cached = await cache.match(url);
  if (cached) return cached.arrayBuffer();

  const response = await fetch(url, { mode: "cors" });
  if (!response.ok) throw new Error("Could not fetch " + url);

  await cache.put(url, response.clone());
  const stored = await cache.match(url);
  return stored.arrayBuffer();
}

/**
 * Serves a cached file and answers Range requests with 206 Partial Content.
 */
async function serveFile(request, cacheName) {
  const cache = await caches.open(cacheName);

  // An archive is only kept whole when somebody asked for it that way, which
  // is the offline button. A map reading a large archive with range requests
  // gets those ranges from the origin and the browser keeps what it has
  // seen. Pulling the whole file down first would put a quarter of a
  // gigabyte in front of every visitor.
  const cached = await cache.match(request.url);
  if (!cached) return fetch(request);

  let buffer;
  try {
    buffer = await cached.arrayBuffer();
  } catch (error) {
    // The cached copy cannot be read, so the origin answers the request.
    return fetch(request);
  }

  const rangeHeader = request.headers.get("Range");

  if (!rangeHeader) {
    return new Response(buffer, {
      status: 200,
      headers: {
        "Content-Type": "application/octet-stream",
        "Content-Length": String(buffer.byteLength),
        "Accept-Ranges": "bytes"
      }
    });
  }

  const range = parseRange(rangeHeader, buffer.byteLength);
  if (!range) {
    return new Response(null, {
      status: 416,
      headers: {
        "Content-Range": `bytes */${buffer.byteLength}`,
        "Accept-Ranges": "bytes"
      }
    });
  }
  return sliceRange(buffer, range.start, range.end);
}

function notifyClients(message) {
  self.clients.matchAll({ includeUncontrolled: true }).then((clients) => {
    for (const client of clients) client.postMessage(message);
  });
}

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches
      .open(APP_CACHE)
      .then((cache) => cache.addAll(["/", "/manifest.webmanifest"]))
      .catch(() => undefined)
      .then(() => self.skipWaiting())
  );
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(
          keys
            .filter((key) => key !== APP_CACHE && key !== TILE_CACHE)
            .map((key) => caches.delete(key))
        )
      )
      .then(() => self.clients.claim())
  );
});

self.addEventListener("message", (event) => {
  const data = event.data;
  if (!data || data.type !== "PREFETCH_TILES" || typeof data.url !== "string" || data.url === "") return;

  event.waitUntil(
    caches
      .open(TILE_CACHE)
      .then((cache) => fileBuffer(cache, data.url))
      .then(
        () => notifyClients({ type: "PREFETCH_TILES_DONE", url: data.url, ok: true }),
        () => notifyClients({ type: "PREFETCH_TILES_DONE", url: data.url, ok: false })
      )
  );
});

self.addEventListener("fetch", (event) => {
  const request = event.request;
  if (request.method !== "GET") return;
  const url = new URL(request.url);

  // The archive is read with Range requests, so it is served from the tile
  // cache as 206 Partial Content. This has to be checked before the origin
  // below, because the tile host is tiles.nearu.app.
  if (url.pathname.endsWith(".pmtiles") || url.pathname.includes("/tiles/")) {
    event.respondWith(serveFile(request, TILE_CACHE));
    return;
  }
  if (url.pathname.startsWith("/api/")) {
    event.respondWith(networkFirst(request, APP_CACHE));
    return;
  }
  if (url.hostname.endsWith("nearu.app") || url.hostname === "localhost") {
    event.respondWith(cacheFirst(request, APP_CACHE));
  }
});
