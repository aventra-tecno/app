// Aventra Leads · Usul fitur & Lapor bug (v1.35.0)
// Dibuka dari "Akun saya" (klik nama + email) dan dari menu Lainnya di HP.
import { api } from './api.js';
import { APP_VERSION } from './config.js';
import { esc, modal, toast, icon, waktu } from './ui.js';

export const STATUS_MASUKAN = { baru: ['info', 'Terkirim'], diproses: ['warn', 'Dikerjakan'], selesai: ['ok', 'Selesai'], ditolak: ['', 'Belum bisa'] };
const CONTOH = {
  fitur: 'Contoh: Tolong tambahkan ekspor leads ke Excel per cabang, supaya laporan mingguan lebih cepat.',
  bug: 'Contoh: Di HP, tombol Simpan di Pengaturan › Nomor WA tidak bisa diklik. Langkahnya: buka menu …, lalu …',
};

export function bukaMasukan(state, jenis = 'fitur') {
  const m = modal('Usul fitur & lapor bug', `
    <div class="mk-seg" role="tablist">
      <button type="button" data-j="fitur">${icon('spark')}<span>Usul fitur</span></button>
      <button type="button" data-j="bug">${icon('bug')}<span>Lapor bug</span></button>
    </div>
    <form class="form" id="mkF">
      <textarea name="isi" rows="5" maxlength="4000" required minlength="5"></textarea>
      <p class="muted small mk-info"></p>
      <button class="btn primary block" id="mkKirim">${icon('send')}Kirim ke tim Aventra</button>
    </form>
    <div class="field-lbl mt">Kiriman saya</div>
    <div class="mk-list" id="mkList"><div class="loading">Memuat…</div></div>`);
  const f = m.el.querySelector('#mkF');
  const pilih = (j) => {
    jenis = j;
    m.el.querySelectorAll('[data-j]').forEach((b) => b.classList.toggle('on', b.dataset.j === j));
    f.isi.placeholder = CONTOH[j];
    m.el.querySelector('.mk-info').textContent = j === 'bug'
      ? 'Tulis apa yang terjadi dan langkahnya. Halaman, versi aplikasi & jenis perangkat ikut terkirim otomatis.'
      : 'Ceritakan fitur yang dibutuhkan dan untuk apa. Balasan tim akan muncul di bawah.';
  };
  m.el.querySelectorAll('[data-j]').forEach((b) => (b.onclick = () => { pilih(b.dataset.j); f.isi.focus(); }));
  pilih(jenis);

  const muat = async () => {
    const box = m.el.querySelector('#mkList');
    try {
      const list = await api.masukanSaya();
      box.innerHTML = list.length ? list.map((x) => { const [k, l] = STATUS_MASUKAN[x.status] || ['', x.status]; return `
        <div class="mk-item"><div class="mk-top"><span class="mk-jenis ${x.jenis}">${icon(x.jenis === 'bug' ? 'alert' : 'spark')}${x.jenis === 'bug' ? 'Bug' : 'Usulan'}</span>
          <span class="badge ${k}">${l}</span><small class="muted">${waktu(x.created_at)}</small></div>
          <p>${esc(x.isi)}</p>
          ${x.balasan ? `<div class="mk-balas"><b>Balasan tim Aventra</b>${esc(x.balasan)}</div>` : ''}</div>`; }).join('')
        : '<p class="muted small">Belum ada kiriman.</p>';
    } catch (e) { box.innerHTML = `<p class="muted small">${esc(/function|does not exist/i.test(e.message) ? 'Fitur ini aktif setelah update database terbaru.' : e.message)}</p>`; }
  };
  f.onsubmit = async (e) => {
    e.preventDefault();
    const isi = f.isi.value.trim();
    if (isi.length < 5) return toast('Tulis minimal 5 huruf', 'err');
    const b = m.el.querySelector('#mkKirim'); b.disabled = true;
    try {
      await api.kirimMasukan(state.tenant.id, jenis, isi, {
        halaman: (location.hash || '#/ringkasan').slice(0, 200), versi: APP_VERSION,
        perangkat: `${innerWidth}x${innerHeight} · ${navigator.userAgent}`.slice(0, 300),
      });
      f.reset(); toast(jenis === 'bug' ? 'Laporan terkirim, terima kasih!' : 'Usulan terkirim, terima kasih!'); muat();
    } catch (err) { toast(err.message, 'err'); }
    b.disabled = false;
  };
  muat();
  setTimeout(() => f.isi.focus(), 50);
  return m;
}
