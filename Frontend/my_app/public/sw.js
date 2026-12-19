const C = "flash-pwa-v1";
self.addEventListener("install", (e) => {
  e.waitUntil(
    caches.open(C).then((c) => c.addAll(["/", "/index.html", "/manifest.webmanifest"])).catch(() => {})
  );
  self.skipWaiting();
});
self.addEventListener("fetch", (e) => {
  if (e.request.method !== "GET") return;
  const u = new URL(e.request.url);
  if (u.origin !== location.origin) return;
  e.respondWith(caches.match(e.request).then((h) => h || fetch(e.request)));
});
