// Jurnal Trading — service worker (naikkan VERSION setiap update)
const VERSION = 'v1.0.0';
const CACHE = 'jurnal-trading-' + VERSION;
const SHELL = ['./', 'index.html', 'manifest.json', 'css/app.css', 'js/app.js', 'js/config.js', 'assets/icon-192.png', 'assets/icon-512.png'];
self.addEventListener('install', (e) => e.waitUntil(caches.open(CACHE).then((c) => c.addAll(SHELL)).then(() => self.skipWaiting())));
self.addEventListener('activate', (e) => e.waitUntil(caches.keys().then((ks) => Promise.all(ks.filter((k) => k !== CACHE).map((k) => caches.delete(k)))).then(() => self.clients.claim())));
self.addEventListener('fetch', (e) => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.hostname.includes('script.google') || url.hostname.includes('googleusercontent') || url.hostname.includes('drive.google')) return;   // data & foto langsung dari Google
  if (url.origin === self.location.origin) {
    if (url.pathname.endsWith('/version.json')) return;
    const net = req.mode === 'navigate' ? fetch(req) : fetch(req, { cache: 'no-cache' });
    e.respondWith(net.then((res) => { const c = res.clone(); caches.open(CACHE).then((x) => x.put(req, c)); return res; })
      .catch(() => caches.match(req).then((r) => r || caches.match('index.html'))));
    return;
  }
  e.respondWith(caches.match(req).then((r) => r || fetch(req).then((res) => { if (res.ok) { const c = res.clone(); caches.open(CACHE).then((x) => x.put(req, c)); } return res; })));
});
