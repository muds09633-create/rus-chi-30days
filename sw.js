/* ==========================================================
   RusChi 30 — 100% Offline-First Service Worker (PWA)
   Pre-caches the entire curriculum, grammar, slang, fonts, and UI.
   ========================================================== */

const CACHE_NAME = "ruschi30-offline-v1";
const COVER_CACHE = "ruschi30-covers-v1";

const CORE_ASSETS = [
  "./",
  "./index.html",
  "./manifest.webmanifest",
  "./css/styles.css",
  "./fonts/Vazirmatn-Regular.woff2",
  "./fonts/Vazirmatn-Bold.woff2",
  "./icons/icon-192.png",
  "./icons/icon-512.png",
  "./icons/icon.svg",
  "./data/reference.js",
  "./data/grammar_academy.js",
  "./data/slang_lab.js",
  "./data/russian_30days.js",
  "./data/chinese_30days.js",
  "./data/media_lab.js",
  "./js/audio.js",
  "./js/srs.js",
  "./js/app.js"
];

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) => cache.addAll(CORE_ASSETS)).then(() => self.skipWaiting())
  );
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(
        keys
          .filter((k) => k !== CACHE_NAME && k !== COVER_CACHE)
          .map((k) => caches.delete(k))
      )
    ).then(() => self.clients.claim())
  );
});

self.addEventListener("message", (event) => {
  if (event.data && event.data.type === "REFRESH_OFFLINE_CACHE") {
    event.waitUntil(
      caches.open(CACHE_NAME).then((cache) => cache.addAll(CORE_ASSETS)).then(() => {
        if (event.source) event.source.postMessage({ type: "OFFLINE_CACHE_READY", count: CORE_ASSETS.length });
      })
    );
  }
});

self.addEventListener("fetch", (event) => {
  const req = event.request;
  if (req.method !== "GET") return;
  const url = new URL(req.url);

  // Skip audio range streaming requests so Apple Music streams play natively when online
  if (req.headers.has("range") || url.hostname.includes("audio-ssl.itunes.apple.com")) {
    return;
  }

  // Cache album cover art lazily so covers also show offline once loaded
  if (url.hostname.includes("mzstatic.com")) {
    event.respondWith(
      caches.open(COVER_CACHE).then((cache) =>
        cache.match(req).then((cached) => {
          const fetchPromise = fetch(req)
            .then((netRes) => {
              if (netRes && netRes.ok) cache.put(req, netRes.clone());
              return netRes;
            })
            .catch(() => cached);
          return cached || fetchPromise;
        })
      )
    );
    return;
  }

  // Only handle same-origin app assets with Offline-First (Cache-First + background update)
  if (url.origin !== self.location.origin) return;

  if (req.mode === "navigate") {
    event.respondWith(
      caches.match("./index.html").then((cached) => {
        const net = fetch(req)
          .then((res) => {
            if (res && res.ok) {
              const copy = res.clone();
              caches.open(CACHE_NAME).then((c) => c.put("./index.html", copy));
            }
            return res;
          })
          .catch(() => cached);
        return cached || net;
      })
    );
    return;
  }

  event.respondWith(
    caches.match(req, { ignoreSearch: true }).then((cached) => {
      const net = fetch(req)
        .then((res) => {
          if (res && res.ok) {
            const copy = res.clone();
            caches.open(CACHE_NAME).then((c) => c.put(req, copy));
          }
          return res;
        })
        .catch(() => cached);
      return cached || net;
    })
  );
});
