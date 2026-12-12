// Update otomatis gateway (v1.6.0)
// Gateway memeriksa https://app.aventra.id/app/gateway/versi.json (folder gateway/ di repo GitHub aventra-tecno/app).
// Bila ada versi lebih baru: unduh file, cocokkan sidik (SHA-256), ganti file, `npm install` bila paket berubah,
// lalu gateway berhenti sebentar dan start-windows.bat / start-linux.sh menyalakannya lagi dengan versi baru.
// .env, folder sesi/, dan node_modules tidak pernah disentuh. Matikan dengan AUTO_UPDATE=off di .env.
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const DIR = path.dirname(fileURLToPath(import.meta.url));
const BOLEH = /^[A-Za-z0-9_-]+\.(js|json|md|example|sh)$/;           // hanya file di folder gateway, tanpa subfolder
const JANGAN = new Set(['.env', 'start-windows.bat']);                  // .bat sedang berjalan: jangan ditimpa
const lebihBaru = (a, b) => {
  const x = String(a).split('.').map(Number), y = String(b).split('.').map(Number);
  for (let i = 0; i < 3; i++) { if ((x[i] || 0) !== (y[i] || 0)) return (x[i] || 0) > (y[i] || 0); }
  return false;
};
const sha = (buf) => crypto.createHash('sha256').update(buf).digest('hex');

export function mulaiUpdater({ versi, say, onUpdate }) {
  const BASE = (process.env.UPDATE_URL || 'https://app.aventra.id/app/gateway/').replace(/\/?$/, '/');
  const MATI = String(process.env.AUTO_UPDATE || '').toLowerCase() === 'off';
  let jalan = false;

  async function cek({ paksa = false } = {}) {
    if (jalan || (MATI && !paksa)) return null;
    jalan = true;
    try {
      const r = await fetch(BASE + 'versi.json?t=' + Date.now(), { signal: AbortSignal.timeout(20000) });
      if (!r.ok) throw new Error('versi.json HTTP ' + r.status);
      const m = await r.json();
      if (!m?.versi || !m.files) throw new Error('versi.json tidak lengkap');
      if (!lebihBaru(m.versi, versi)) { if (paksa) say(`Update: sudah versi terbaru (v${versi})`); return { terbaru: m.versi, update: false }; }

      say(`Update: v${m.versi} tersedia (sekarang v${versi}). Mengunduh…`);
      const isi = {};
      for (const [nama, hash] of Object.entries(m.files)) {
        if (!BOLEH.test(nama) || JANGAN.has(nama)) continue;
        const f = await fetch(BASE + encodeURIComponent(nama) + '?v=' + m.versi, { signal: AbortSignal.timeout(30000) });
        if (!f.ok) throw new Error(`${nama} HTTP ${f.status}`);
        const buf = Buffer.from(await f.arrayBuffer());
        if (sha(buf) !== hash) throw new Error(`${nama}: sidik file tidak cocok (unduhan rusak / belum selesai terbit). Dicoba lagi nanti.`);
        isi[nama] = buf;
      }
      if (!isi['index.js']) throw new Error('index.js tidak ada di paket update');

      // cadangan versi lama, lalu ganti file
      const cad = path.join(DIR, 'cadangan-v' + versi);
      fs.mkdirSync(cad, { recursive: true });
      const paketLama = fs.existsSync(path.join(DIR, 'package.json')) ? fs.readFileSync(path.join(DIR, 'package.json')) : null;
      for (const [nama, buf] of Object.entries(isi)) {
        const tujuan = path.join(DIR, nama);
        if (fs.existsSync(tujuan)) fs.copyFileSync(tujuan, path.join(cad, nama));
        fs.writeFileSync(tujuan + '.baru', buf);
        fs.renameSync(tujuan + '.baru', tujuan);
      }
      // paket (dependencies) berubah → npm install
      const depLama = paketLama ? JSON.stringify(JSON.parse(paketLama).dependencies || {}) : '';
      const depBaru = isi['package.json'] ? JSON.stringify(JSON.parse(isi['package.json']).dependencies || {}) : depLama;
      if (depBaru !== depLama) {
        say('Update: memasang paket baru (npm install)…');
        const p = spawnSync('npm', ['install', '--omit=dev', '--no-audit', '--no-fund'], { cwd: DIR, shell: true, stdio: 'inherit', timeout: 10 * 60e3 });
        if (p.status !== 0) say('Update: npm install gagal, gateway tetap dinyalakan ulang. Jalankan "npm install" manual bila error.');
      }
      say(`Update: selesai → v${m.versi}. Gateway menyala ulang dalam beberapa detik.`);
      await onUpdate?.(m.versi);
      setTimeout(() => process.exit(0), 1500);
      return { terbaru: m.versi, update: true };
    } catch (e) {
      say('Update: gagal memeriksa/memasang:', e.message);
      return null;
    } finally { jalan = false; }
  }

  if (MATI) say('Update otomatis MATI (AUTO_UPDATE=off). Masih bisa dipicu dari menu Super Admin.');
  setTimeout(() => cek(), 60e3);              // 1 menit setelah menyala
  setInterval(() => cek(), 30 * 60e3);        // lalu tiap 30 menit
  return { cek };
}
