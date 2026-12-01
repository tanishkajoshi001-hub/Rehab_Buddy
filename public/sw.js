// RehabBuddy Offline Asset Service Worker (Static Allowlist Fallback)
// Production builds overwrite this file with the Vite-generated content-hashed chunk manifest.
// Strictly caches approved static app-shell/model/WASM/SVG assets only — never API or private patient data.

const CACHE_NAME = 'rehabbuddy-offline-v2';
const PRECACHE_ASSETS = [
  '/',
  '/index.html',
  '/models/pose_landmarker_lite.task',
  '/wasm/vision_wasm_internal.js',
  '/wasm/vision_wasm_internal.wasm',
  '/demo-exercises/elbow-flexion-extension.svg',
  '/demo-exercises/elbow-isometric-hold.svg',
];

const STATIC_ALLOWLIST = new Set(PRECACHE_ASSETS);

function isSensitiveOrDynamicRequest(request, url) {
  if (request.headers && request.headers.has('authorization')) return true;
  if (url.search && /(?:token|apikey|access_token|refresh_token|code|auth)=/i.test(url.search)) {
    return true;
  }
  const p = url.pathname.toLowerCase();
  if (
    p.startsWith('/rest/') ||
    p.startsWith('/auth/') ||
    p.startsWith('/storage/') ||
    p.startsWith('/api/') ||
    p.startsWith('/functions/') ||
    p.startsWith('/realtime/')
  ) {
    return true;
  }
  return false;
}

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) => cache.addAll(PRECACHE_ASSETS))
  );
  self.skipWaiting();
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(keys.filter((k) => k !== CACHE_NAME).map((k) => caches.delete(k)))
      )
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;

  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;
  if (isSensitiveOrDynamicRequest(req, url)) return;

  if (req.mode === 'navigate') {
    event.respondWith(
      fetch(req).catch(() => caches.match('/index.html'))
    );
    return;
  }

  if (!STATIC_ALLOWLIST.has(url.pathname)) {
    return;
  }

  event.respondWith(
    caches.match(url.pathname).then((cached) => {
      if (cached) return cached;
      return fetch(req).then((res) => {
        if (res && res.status === 200 && res.type === 'basic') {
          const clone = res.clone();
          caches.open(CACHE_NAME).then((cache) => cache.put(url.pathname, clone)).catch(() => undefined);
        }
        return res;
      });
    })
  );
});
