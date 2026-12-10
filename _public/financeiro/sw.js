/* PWA do Controle Financeiro. O escopo fica limitado a /financeiro/. */
const CACHE = 'controle-financeiro-shell-v1';
const CORE = [
  './',
  './index.html',
  './styles.css',
  './core.js',
  './storage.js',
  './app.js',
  './manifest.webmanifest',
  './icons/icon-192.png',
  './icons/icon-512.png',
  './icons/maskable-512.png',
  './icons/apple-touch-icon.png'
];

self.addEventListener('install', event => {
  event.waitUntil((async () => {
    const cache = await caches.open(CACHE);
    await Promise.all(CORE.map(asset => cache.add(new Request(asset, { cache: 'reload' })).catch(() => {})));
    await self.skipWaiting();
  })());
});

self.addEventListener('activate', event => {
  event.waitUntil((async () => {
    const names = await caches.keys();
    await Promise.all(names.filter(name => name.startsWith('controle-financeiro-') && name !== CACHE).map(name => caches.delete(name)));
    await self.clients.claim();
  })());
});

self.addEventListener('fetch', event => {
  const request = event.request;
  if (request.method !== 'GET') return;
  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;

  event.respondWith((async () => {
    let cache = null;
    try { cache = await caches.open(CACHE); } catch (_) { /* app ainda pode abrir pela rede */ }
    try {
      const response = await fetch(request);
      if (cache && response && response.ok) {
        try { await cache.put(request, response.clone()); } catch (_) { /* cache é melhor esforço */ }
      }
      return response;
    } catch (_) {
      if (cache) {
        const cached = await cache.match(request);
        if (cached) return cached;
        if (request.mode === 'navigate') {
          const shell = await cache.match('./index.html') || await cache.match('./');
          if (shell) return shell;
        }
      }
      return new Response('Offline', { status: 503, statusText: 'Service Unavailable' });
    }
  })());
});
