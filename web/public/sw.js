// wu.lens offline support.
// - Pages the user opened (and a snapshot the app refreshes in the background) are kept so they open without a connection.
// - Network first: with a connection people always get fresh data; the saved copy is only used when the network fails or is very slow.
// - Writes are never handled here. They are queued by the page (IndexedDB) and sent with an Idempotency-Key.
const SHELL = "wulens-shell-v2";
const DATA = "wulens-data-v2";
const SHELL_FILES = ["/offline.html", "/icons/icon-192.png"];
const SLOW_MS = 8000;

self.addEventListener("install", event => {
  event.waitUntil(caches.open(SHELL).then(cache => cache.addAll(SHELL_FILES)).then(() => self.skipWaiting()));
});

self.addEventListener("activate", event => {
  event.waitUntil(
    caches.keys().then(keys => Promise.all(keys.filter(key => key !== SHELL && key !== DATA).map(key => caches.delete(key))))
      .then(() => self.clients.claim()),
  );
});

self.addEventListener("message", event => {
  if (event.data === "clear-data") event.waitUntil(caches.delete(DATA));
});

const timeout = ms => new Promise((_, reject) => setTimeout(() => reject(new Error("slow")), ms));

async function networkFirst(request, fallbackToOfflinePage) {
  const cache = await caches.open(DATA);
  const saved = () => cache.match(request.url);
  try {
    const response = await Promise.race([fetch(request), (await saved()) ? timeout(SLOW_MS) : new Promise(() => {})]);
    // Only a normal page is worth keeping: not a redirect to the login page, not an error.
    if (response.ok && !response.redirected && response.type === "basic") await cache.put(request.url, response.clone());
    return response;
  } catch {
    return (await saved()) || (fallbackToOfflinePage ? caches.match("/offline.html") : Response.error());
  }
}

self.addEventListener("fetch", event => {
  const { request } = event;
  const url = new URL(request.url);
  if (url.origin !== location.origin) return;

  // Signing in or out starts from a clean slate, so one person's pages never show up for the next.
  if (request.method === "POST" && url.pathname === "/login/session") {
    event.waitUntil(caches.delete(DATA));
    return;
  }
  if (request.method !== "GET" || url.pathname.startsWith("/backend/") || url.pathname.startsWith("/cron/")) return;

  // Fingerprinted build files never change, so the first copy is kept for good.
  if (url.pathname.startsWith("/_next/static/") || url.pathname.startsWith("/icons/")) {
    event.respondWith((async () => {
      const cache = await caches.open(DATA);
      const hit = await cache.match(request);
      if (hit) return hit;
      const response = await fetch(request);
      if (response.ok) await cache.put(request, response.clone());
      return response;
    })());
    return;
  }

  const snapshot = request.headers.get("x-wulens-snapshot") === "1";
  if (request.mode === "navigate" || snapshot) event.respondWith(networkFirst(request, request.mode === "navigate"));
});
