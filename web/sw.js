// Glimpse 2027 — Offline-ready Service Worker (Web / iPhone Home Screen App)
// Network-first for HTML/CSS/JS so Render pushes update immediately when online;
// cache-first for static fonts/audio/icon so launches stay instant offline.
const CACHE_NAME = "glimpse-web-v10";
const CORE_ASSETS = [
  "./",
  "./index.html",
  "./styles.css",
  "./android-bridge.css",
  "./android-bridge.js",
  "./web-shake.js",
  "./features.js",
  "./app.js",
  "./jar-canvas.js",
  "./sound.js",
  "./storage.js",
  "./manifest.webmanifest",
  "./apple-touch-icon.png",
  "./cat-meow.mp3",
  "./fonts/fonts.css",
  "./fonts/fraunces-italic.woff2",
  "./fonts/fraunces-normal.woff2",
  "./fonts/instrumentserif-italic.woff2",
  "./fonts/instrumentserif-normal.woff2",
  "./fonts/inter-normal.woff2",
  "./fonts/newsreader-italic.woff2",
  "./fonts/newsreader-normal.woff2",
];

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) => cache.addAll(CORE_ASSETS)).then(() => self.skipWaiting())
  );
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== CACHE_NAME).map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener("fetch", (event) => {
  const req = event.request;
  if (req.method !== "GET") return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;
  if (url.pathname.endsWith("/version.json") || url.pathname.endsWith("/sw.js")) return;

  const isImmutable =
    url.pathname.includes("/fonts/") ||
    url.pathname.includes("/backgrounds/") ||
    url.pathname.endsWith(".mp3") ||
    url.pathname.endsWith(".png") ||
    url.pathname.endsWith(".webp");

  if (isImmutable) {
    event.respondWith(
      caches.match(req).then((cached) => {
        if (cached) return cached;
        return fetch(req).then((res) => {
          if (res.ok) {
            const copy = res.clone();
            caches.open(CACHE_NAME).then((cache) => cache.put(req, copy));
          }
          return res;
        });
      })
    );
    return;
  }

  // Network-first for HTML/CSS/JS so updates pushed to Render appear right away
  event.respondWith(
    fetch(req)
      .then((res) => {
        if (res.ok) {
          const copy = res.clone();
          caches.open(CACHE_NAME).then((cache) => cache.put(req, copy));
        }
        return res;
      })
      .catch(() => caches.match(req).then((cached) => cached || caches.match("./index.html")))
  );
});
