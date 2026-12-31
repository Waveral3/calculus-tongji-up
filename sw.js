// Service Worker for 同济高数(上)深度研习站 PWA (Network-First, full offline fallback)
const CACHE_NAME = "calc-up-v2.9";
const PRECACHE = [
  "./",
  "./index.html",
  "./css/app.css?v=2.4.0",
  "./data/calc_data.js?v=2.4.0",
  "./js/math.js",
  "./js/md.js?v=2.4.0",
  "./js/store.js",
  "./js/scratchpad.js?v=2.4.0",
  "./js/exporter.js?v=2.4.0",
  "./js/workshop.js?v=2.4.0",
  "./js/lab.js",
  "./js/app.js?v=2.4.0",
  "./manifest.webmanifest",
  "./apple-touch-icon.png",
  "./icons/calc-icon-180-v1.png",
  "./icons/calc-icon-192-v1.png",
  "./icons/calc-icon-512-v1.png",
];

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) => cache.addAll(PRECACHE)).then(() => self.skipWaiting())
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
  if (url.pathname.includes("/api/")) return;

  event.respondWith(
    fetch(req)
      .then((resp) => {
        if (resp && resp.status === 200) {
          const copy = resp.clone();
          caches.open(CACHE_NAME).then((cache) => cache.put(req, copy)).catch(() => {});
        }
        return resp;
      })
      .catch(() => caches.match(req).then((hit) => hit || caches.match("./index.html")))
  );
});
