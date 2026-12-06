/* 仕事記録：オフラインでも開けるようにする。ファイルを足したら FILES に足し、VERSION を上げる。 */
const VERSION = "shigoto-pwa-v14";
const FILES = ["./", "./index.html", "./app.js", "./xlsx.js", "./manifest.webmanifest",
  "./icons/icon-192.png", "./icons/icon-512.png", "./icons/maskable-512.png"];
self.addEventListener("install", (e) => {
  e.waitUntil(caches.open(VERSION).then((c) => c.addAll(FILES)).then(() => self.skipWaiting()));
});
self.addEventListener("activate", (e) => {
  e.waitUntil(caches.keys().then((ks) => Promise.all(ks.filter((k) => k.startsWith("shigoto-pwa-") && k !== VERSION).map((k) => caches.delete(k)))).then(() => self.clients.claim()));
});
// まずネットワーク、だめなら前に取っておいたもの
self.addEventListener("fetch", (e) => {
  if (e.request.method !== "GET") return;
  e.respondWith(fetch(e.request).then((r) => {
    const copy = r.clone();
    caches.open(VERSION).then((c) => c.put(e.request, copy)).catch(() => {});
    return r;
  }).catch(() => caches.match(e.request).then((r) => r || caches.match("./index.html"))));
});
