import { defineConfig, type Plugin } from 'vite';
import react from '@vitejs/plugin-react';
import { createHash } from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';

function collectStaticPublicFiles(rootDir: string, currentDir: string): string[] {
  if (!fs.existsSync(currentDir)) return [];
  const entries = fs.readdirSync(currentDir, { withFileTypes: true });
  const results: string[] = [];
  for (const entry of entries) {
    const absPath = path.join(currentDir, entry.name);
    if (entry.isDirectory()) {
      results.push(...collectStaticPublicFiles(rootDir, absPath));
    } else if (entry.isFile()) {
      const rel = path.relative(rootDir, absPath).replace(/\\/g, '/');
      if (rel !== 'sw.js' && rel !== 'demo-exercises/shoulder-forward-raise.svg') {
        results.push(`/${rel}`);
      }
    }
  }
  return results;
}

function buildServiceWorkerScript(cacheName: string, precacheAssets: string[]): string {
  const serializedAssets = JSON.stringify(precacheAssets, null, 2);
  return `// Auto-generated build-aware RehabBuddy Service Worker (${cacheName})
// Strictly caches verified static app-shell/chunk/model/WASM assets only — zero API or patient record caching.

const CACHE_NAME = ${JSON.stringify(cacheName)};
const PRECACHE_ASSETS = ${serializedAssets};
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
`;
}

function rehabBuddyServiceWorkerPlugin(): Plugin {
  return {
    name: 'rehabbuddy-build-aware-sw',
    apply: 'build',
    generateBundle(_options, bundle) {
      const publicDir = path.resolve(process.cwd(), 'public');
      const staticPublicAssets = collectStaticPublicFiles(publicDir, publicDir);
      const emittedBundleAssets = Object.keys(bundle)
        .filter((fileName) => (fileName.endsWith('.js') || fileName.endsWith('.css')) && fileName !== 'sw.js')
        .map((fileName) => `/${fileName.replace(/^\/+/, '')}`);

      const precacheAssets = Array.from(
        new Set(['/', '/index.html', ...emittedBundleAssets, ...staticPublicAssets])
      ).sort();

      const manifestDigest = createHash('sha256')
        .update(precacheAssets.join('\n'))
        .digest('hex')
        .slice(0, 8);

      const cacheName = `rehabbuddy-offline-${manifestDigest}`;
      this.emitFile({
        type: 'asset',
        fileName: 'sw.js',
        source: buildServiceWorkerScript(cacheName, precacheAssets),
      });
    },
  };
}

// https://vitejs.dev/config/
export default defineConfig({
  plugins: [react(), rehabBuddyServiceWorkerPlugin()],
  server: {
    port: 3000,
    host: true,
  },
  optimizeDeps: {
    exclude: ['@mediapipe/tasks-vision'],
  },
  build: {
    rollupOptions: {
      output: {
        manualChunks: {
          'vendor-react': ['react', 'react-dom'],
          'vendor-mediapipe': ['@mediapipe/tasks-vision'],
          'vendor-supabase': ['@supabase/supabase-js'],
          'vendor-icons': ['lucide-react'],
        },
      },
    },
  },
});
