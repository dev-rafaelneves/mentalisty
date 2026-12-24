// Mentalisty PWA Service Worker — LGPD-Strict Static Shell Only (v1.3)
// SECURITY INVARIANT:
// - NEVER caches Firestore, Firebase Auth, cross-origin APIs, or clinical patient data.
// - NEVER caches HTML pages or sensitive single-use token routes (/anamnese, /contrato, /escala).
// - ONLY caches immutable static shell assets (/_next/static/*, icons, manifest).

const CACHE_NAME = "mentalisty-static-v1.3";

const STATIC_PRECACHE_URLS = [
  "/manifest.webmanifest",
  "/icon.svg",
  "/icon-192.png",
  "/icon-512.png",
  "/icon-maskable-512.png",
  "/apple-touch-icon.png",
];

const SENSITIVE_PATH_PREFIXES = ["/anamnese", "/contrato", "/escala"];

function isAllowedStaticAsset(url) {
  if (url.origin !== self.location.origin) {
    return false;
  }

  for (const prefix of SENSITIVE_PATH_PREFIXES) {
    if (url.pathname.startsWith(prefix)) {
      return false;
    }
  }

  if (url.pathname.startsWith("/_next/static/")) {
    return true;
  }

  return STATIC_PRECACHE_URLS.includes(url.pathname);
}

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches
      .open(CACHE_NAME)
      .then((cache) => cache.addAll(STATIC_PRECACHE_URLS))
      .then(() => self.skipWaiting()),
  );
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(
          keys
            .filter((key) => key !== CACHE_NAME)
            .map((oldKey) => caches.delete(oldKey)),
        ),
      )
      .then(() => self.clients.claim()),
  );
});

self.addEventListener("fetch", (event) => {
  const { request } = event;

  // Strictly ignore non-GET and document navigations (never cache clinical or auth state)
  if (request.method !== "GET" || request.mode === "navigate") {
    return;
  }

  const url = new URL(request.url);
  if (!isAllowedStaticAsset(url)) {
    return;
  }

  event.respondWith(
    caches.match(request).then((cached) => {
      if (cached) return cached;
      return fetch(request).then((networkResponse) => {
        if (
          networkResponse &&
          networkResponse.status === 200 &&
          networkResponse.type === "basic"
        ) {
          const clone = networkResponse.clone();
          caches.open(CACHE_NAME).then((cache) => {
            cache.put(request, clone).catch(() => {});
          });
        }
        return networkResponse;
      });
    }),
  );
});
