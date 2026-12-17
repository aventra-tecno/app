// Aventra Leads pindah ke app.aventra.id/ld/. Service worker lama di /app/ld/ menghapus dirinya sendiri,
// membersihkan cache lamanya (berawalan 'ld-', cache aplikasi lain tidak disentuh), lalu membuka alamat baru.
self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', (e) => e.waitUntil((async () => {
  const ks = await caches.keys();
  await Promise.all(ks.filter((k) => k.startsWith('ld-')).map((k) => caches.delete(k)));
  await self.registration.unregister();
  const cs = await self.clients.matchAll({ type: 'window' });
  cs.forEach((c) => { try { const u = new URL(c.url); c.navigate('/ld/' + u.search + u.hash); } catch (_) { /* abaikan */ } });
})()));
