// Service worker MC Surabaya: bisa dipasang di HP & tetap terbuka saat offline.
// Halaman selalu diambil terbaru dari server (kalau online), jadi update langsung terpakai.
// Naikkan VERSION kalau ada file baru yang perlu disimpan untuk offline.
const VERSION = 'v1.0.0';
const CACHE = 'mcsby-' + VERSION;
const SHELL = ['./', 'index.html', 'manifest.json', 'icon-192.png', 'icon-512.png', 'apple-touch-icon.png'];

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(SHELL)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', (e) => {
  e.waitUntil(caches.keys()
    .then((keys) => Promise.all(keys.filter((k) => k.startsWith('mcsby-') && k !== CACHE).map((k) => caches.delete(k))))
    .then(() => self.clients.claim()));
});

self.addEventListener('fetch', (e) => {
  const req = e.request;
  if (req.method !== 'GET') return;                       // API Apps Script (POST) selalu langsung
  const url = new URL(req.url);
  if (/(^|\.)google(usercontent)?\.com$/.test(url.hostname) && !url.hostname.startsWith('fonts.')) return;   // Apps Script, Drive
  if (url.origin === self.location.origin) {
    if (!url.pathname.includes('/mcsby/')) return;        // aplikasi lain di domain yang sama tidak diurus di sini
    const net = req.mode === 'navigate' ? fetch(req) : fetch(req, { cache: 'no-cache' });
    e.respondWith(net.then((res) => {
      if (res.ok) { const copy = res.clone(); caches.open(CACHE).then((c) => c.put(req, copy)); }
      return res;
    }).catch(() => caches.match(req, { ignoreSearch: true }).then((r) => r || caches.match('index.html'))));
    return;
  }
  // font & library PDF dari CDN: pakai cache dulu supaya cepat & bisa offline
  if (/fonts\.(googleapis|gstatic)\.com$|cdn\.jsdelivr\.net$|cdnjs\.cloudflare\.com$/.test(url.hostname)) {
    e.respondWith(caches.match(req).then((r) => r || fetch(req).then((res) => {
      if (res.ok || res.type === 'opaque') { const copy = res.clone(); caches.open(CACHE).then((c) => c.put(req, copy)); }
      return res;
    })));
  }
});
