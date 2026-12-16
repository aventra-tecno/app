// Aventra Leads · service worker
// v1.43.0: cache-first (aplikasi langsung terbuka dari HP), versi baru dipasang di latar
// lalu aplikasi menawarkan "Muat ulang". Library dari esm.sh ikut disimpan.
const VERSION = 'ld-1.59.1';
const SHELL = ['./', 'index.html', 'manifest.webmanifest', 'css/app.css', 'js/app.js', 'js/api.js', 'js/ui.js', 'js/config.js',
  'js/pages/ringkasan.js', 'js/pages/funnel.js', 'js/pages/leads.js', 'js/pages/klik.js', 'js/pages/log.js', 'js/pages/pengaturan.js', 'js/pages/tim.js', 'js/pages/kinerja.js', 'js/pages/inbox.js', 'js/pages/pantau.js', 'js/pages/datachat.js', 'js/pages/superadmin.js', 'js/lonceng.js', 'js/pixel.js', 'js/login.js', 'js/masukan.js', 'js/pwa.js', 'js/tutorial.js', 'js/bidang.js',
  'img/icon-192.png', 'img/icon-512.png', 'img/logo-full-light.png', 'img/logo-full.png', 'img/favicon.ico'];
const LIB = 'ld-lib-1';   // cache library pihak ketiga (tidak ikut terhapus saat versi aplikasi naik)

self.addEventListener('install', (e) => {
  e.waitUntil((async () => {
    const c = await caches.open(VERSION);
    // v1.50.2: ambil dengan ?v= agar CDN GitHub tidak memberi file versi lama (campuran versi = halaman gagal)
    await Promise.all(SHELL.map(async (u) => {
      try { const r = await fetch(new Request(u + (u.includes('?') ? '&' : '?') + 'v=' + VERSION, { cache: 'reload' })); if (r.ok) await c.put(u, r); } catch { /* abaikan */ }
    }));
    // peralihan dari service worker lama (tanpa tombol "Muat ulang"): langsung aktif sekali ini saja
    if (!(await caches.has('ld-sw-v2'))) { await caches.open('ld-sw-v2'); self.skipWaiting(); }
  })());
});
self.addEventListener('activate', (e) => {
  e.waitUntil(caches.keys().then((ks) => Promise.all(ks.filter((k) => k !== VERSION && k !== LIB && k !== 'ld-sw-v2').map((k) => caches.delete(k)))).then(() => self.clients.claim()));
});
self.addEventListener('message', (e) => { if (e.data?.type === 'PASANG_VERSI_BARU') self.skipWaiting(); });

self.addEventListener('fetch', (e) => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const u = new URL(req.url);

  // library supabase-js dari esm.sh: pakai simpanan, perbarui di latar
  if (u.hostname === 'esm.sh' || u.hostname === 'fonts.googleapis.com' || u.hostname === 'fonts.gstatic.com') {   // + font (v1.58)
    e.respondWith(caches.open(LIB).then(async (c) => {
      const lama = await c.match(req);
      const baru = fetch(req).then((r) => { if (r.ok) c.put(req, r.clone()); return r; }).catch(() => lama);
      return lama || baru;
    }));
    return;
  }
  if (u.origin !== location.origin || u.pathname.endsWith('/t.js') || u.pathname.endsWith('/version.json')) return;

  // halaman aplikasi → index.html dari simpanan
  if (req.mode === 'navigate') {
    e.respondWith(caches.match('index.html').then((r) => r || fetch(req)).catch(() => fetch(req)));
    return;
  }
  // file aplikasi & gambar: simpanan dulu, kalau belum ada ambil dari server lalu simpan
  e.respondWith(caches.open(VERSION).then((c) => c.match(req, { ignoreSearch: true })).then((r) => r || caches.match(req, { ignoreSearch: true })).then((r) => r || fetch(req).then((res) => {
    if (res.ok && res.type === 'basic') { const copy = res.clone(); caches.open(VERSION).then((c) => c.put(req, copy)); }
    return res;
  })));
});
