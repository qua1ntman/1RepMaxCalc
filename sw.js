/* Офлайн-кэш. Сначала сеть (чтобы правки были видны сразу), без сети — из кэша. */
const CACHE = 'g1rm-v1';
const ASSETS = [
  './', 'index.html', 'manifest.webmanifest', 'css/style.css', 'icons/icon.svg',
  'js/config.js', 'js/movements.js', 'js/calc.js', 'js/storage.js', 'js/ads.js', 'js/app.js'
];

self.addEventListener('install', e => {
  e.waitUntil(caches.open(CACHE).then(c => c.addAll(ASSETS)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', e => {
  e.waitUntil(
    caches.keys().then(keys => Promise.all(keys.filter(k => k !== CACHE).map(k => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', e => {
  if (e.request.method !== 'GET') return;
  const url = new URL(e.request.url);
  if (url.origin !== location.origin) return; // реклама и аналитика — мимо кэша
  e.respondWith(
    fetch(e.request)
      .then(res => {
        const copy = res.clone();
        caches.open(CACHE).then(c => c.put(e.request, copy));
        return res;
      })
      .catch(() => caches.match(e.request, { ignoreSearch: true }).then(r => r || caches.match('index.html')))
  );
});
