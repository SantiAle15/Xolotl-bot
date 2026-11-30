/**
 * sw.js — Service worker: permite instalar la app y abrirla sin internet.
 *
 *  - Archivos de la app (HTML, CSS, JS): primero la red, para que siempre
 *    llegue la versión nueva al subirla a GitHub; si no hay red (o tarda
 *    más de 3 s), la copia guardada.
 *  - Imágenes y fuentes: la copia guardada al instante y se actualiza
 *    por detrás.
 *  - Librerías de CDN (Matter.js, Firebase, Google Fonts): su URL lleva la
 *    versión, así que no cambian: se guardan una vez.
 *  - Los datos de Firebase NO pasan por aquí (van por su propia conexión).
 *
 * Al cambiar la lista de archivos, sube VERSION para que se renueve.
 */
const VERSION = "v1";
const SHELL = `gebebot-shell-${VERSION}`;
const ASSETS = `gebebot-assets-${VERSION}`;
const CDN = `gebebot-cdn-${VERSION}`;

const PRECACHE = [
  "./",
  "index.html",
  "manifest.webmanifest",
  "css/styles.css",
  "js/app.js", "js/api.js", "js/auth.js", "js/calendar.js", "js/collage.js",
  "js/config.js", "js/extras.js", "js/merge.js", "js/physics.js",
  "js/schedule.js", "js/state.js", "js/storage.js", "js/sync.js", "js/tasks.js",
  "images/icons/icon-192.png",
  "fonts/Reticulum3.ttf",
];

const CDN_HOSTS = ["cdnjs.cloudflare.com", "fonts.googleapis.com", "fonts.gstatic.com"];
const NETWORK_TIMEOUT_MS = 3000;

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches.open(SHELL)
      .then((c) => c.addAll(PRECACHE.map((u) => new Request(u, { cache: "reload" }))))
      .then(() => self.skipWaiting())
  );
});

self.addEventListener("activate", (event) => {
  const keep = new Set([SHELL, ASSETS, CDN]);
  event.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => k.startsWith("gebebot-") && !keep.has(k)).map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener("fetch", (event) => {
  const req = event.request;
  if (req.method !== "GET") return;
  const url = new URL(req.url);

  if (url.origin === self.location.origin) {
    if (req.mode === "navigate" || /\.(html|js|css|webmanifest)$/.test(url.pathname) || url.pathname.endsWith("/")) {
      event.respondWith(networkFirst(req));
    } else {
      event.respondWith(staleWhileRevalidate(req));
    }
    return;
  }

  const firebaseLib = url.hostname === "www.gstatic.com" && url.pathname.startsWith("/firebasejs/");
  if (CDN_HOSTS.includes(url.hostname) || firebaseLib) {
    event.respondWith(cacheFirst(req));
  }
  // Lo demás (base de datos, inicio de sesión): directo a la red
});

async function networkFirst(req) {
  const cache = await caches.open(SHELL);
  try {
    const res = await Promise.race([
      fetch(req),
      new Promise((_, reject) => setTimeout(() => reject(new Error("lento")), NETWORK_TIMEOUT_MS)),
    ]);
    if (res.ok) cache.put(req, res.clone());
    return res;
  } catch {
    const hit = await cache.match(req, { ignoreSearch: true })
      || (req.mode === "navigate" ? await cache.match("index.html") : null);
    if (hit) return hit;
    return fetch(req);   // sin copia: que el navegador muestre su error
  }
}

async function staleWhileRevalidate(req) {
  const cache = await caches.open(ASSETS);
  const hit = await cache.match(req);
  const fresh = fetch(req)
    .then((res) => { if (res.ok) cache.put(req, res.clone()); return res; })
    .catch(() => null);
  return hit || (await fresh) || Response.error();
}

async function cacheFirst(req) {
  const cache = await caches.open(CDN);
  const hit = await cache.match(req);
  if (hit) return hit;
  const res = await fetch(req);
  if (res.ok || res.type === "opaque") cache.put(req, res.clone());
  return res;
}
