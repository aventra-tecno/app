// Aventra Leads · lonceng notifikasi (v1.27.0) — pojok kanan atas, untuk bisnis & super admin
import { api } from './api.js';
import { esc, icon } from './ui.js';

const IKON = { putus: ['alert', 'merah'], tersambung: ['check', 'hijau'], pantau: ['eye', 'kuning'], lambat: ['clock', 'kuning'],
  bayar: ['card', 'hijau'], order: ['tag', 'biru'], daftar: ['store', 'biru'], gateway: ['pulse', 'merah'], masukan: ['spark', 'biru'], info: ['info', 'biru'] };
const lalu = (iso) => {
  const m = Math.round((Date.now() - Date.parse(iso)) / 60000);
  return m < 1 ? 'baru saja' : m < 60 ? `${m} mnt lalu` : m < 1440 ? `${Math.round(m / 60)} jam lalu` : `${Math.round(m / 1440)} hari lalu`;
};

let timer = null;
// box: elemen tempat tombol lonceng; lingkup: 'sa' atau id bisnis
export function pasangLonceng(box, lingkup) {
  clearInterval(timer);
  if (!box) return;
  let data = { rows: [], dibaca_at: null }, buka = false;
  box.innerHTML = `<button class="bell" id="bellBtn" aria-label="Notifikasi">${icon('bell')}<i class="bell-n" hidden></i></button>
    <div class="bell-panel" id="bellPanel" hidden></div>`;
  const btn = box.querySelector('#bellBtn'), panel = box.querySelector('#bellPanel'), badge = box.querySelector('.bell-n');
  const belum = () => data.rows.filter((n) => !data.dibaca_at || n.created_at > data.dibaca_at).length;
  const gambar = () => {
    const n = belum();
    badge.hidden = !n; badge.textContent = n > 9 ? '9+' : n;
    btn.classList.toggle('ada', n > 0);
    if (!buka) return;
    panel.innerHTML = `<div class="bell-head"><b>Notifikasi</b><small>${lingkup === 'sa' ? 'Super Admin' : '30 terbaru'}</small><button class="icon-btn" id="bellX" aria-label="Tutup">${icon('x')}</button></div>
      <div class="bell-list">${data.rows.map((x) => { const [ic, w] = IKON[x.jenis] || IKON.info; const baru = !data.lama || x.created_at > data.lama;
        return `<a class="bell-row ${baru ? 'baru' : ''}" href="${esc(x.link || '#')}"><span class="bell-ic ${w}">${icon(ic)}</span>
          <span class="bell-txt"><b>${esc(x.judul)}</b>${x.isi ? `<small>${esc(x.isi)}</small>` : ''}<em>${lalu(x.created_at)}</em></span></a>`; }).join('')
        || `<div class="bell-kosong">${icon('bell')}<b>Belum ada notifikasi</b><span>${lingkup === 'sa' ? 'Order, pembayaran, bisnis baru, dan gangguan gateway muncul di sini.' : 'Nomor WA terputus, temuan Pantau, chat belum dibalas, dan pembayaran muncul di sini.'}</span></div>`}</div>`;
    panel.querySelector('#bellX').onclick = () => tutup();
    panel.querySelectorAll('.bell-row').forEach((a) => a.addEventListener('click', () => tutup()));
  };
  const muat = async () => { try { const lama = data.lama; data = await api.notif(lingkup); data.lama = lama; gambar(); } catch { /* tabel belum ada: lonceng diam */ } };
  // tutup: ketuk lonceng lagi, ketuk di luar panel (lapisan transparan), tombol X, Esc, atau pindah halaman
  let lapis = null;
  const tutup = () => {
    if (!buka) return;
    buka = false; panel.hidden = true; btn.classList.remove('on');
    lapis?.remove(); lapis = null;
    document.removeEventListener('pointerdown', luar, true); document.removeEventListener('keydown', tekanEsc); window.removeEventListener('hashchange', tutup);
  };
  // ketukan di lapisan ditutup lewat 'click' lapisan itu sendiri (agar tidak tembus ke tombol di bawahnya)
  const luar = (e) => { if (!panel.contains(e.target) && !btn.contains(e.target) && e.target !== lapis) tutup(); };
  const tekanEsc = (e) => { if (e.key === 'Escape') tutup(); };
  btn.onclick = (e) => {
    e.stopPropagation();
    if (buka) return tutup();
    buka = true; panel.hidden = false; btn.classList.add('on');
    data.lama = data.dibaca_at;            // yang lebih baru dari ini tetap disorot selama panel terbuka
    gambar();
    lapis = document.createElement('div'); lapis.className = 'bell-lapis'; box.insertBefore(lapis, panel);
    lapis.addEventListener('click', (ev) => { ev.stopPropagation(); tutup(); });
    document.addEventListener('pointerdown', luar, true); document.addEventListener('keydown', tekanEsc); window.addEventListener('hashchange', tutup);
    if (belum()) { data.dibaca_at = new Date().toISOString(); api.notifBaca(lingkup).catch(() => {}); badge.hidden = true; btn.classList.remove('ada'); }
  };
  muat();
  timer = setInterval(() => { if (!document.hidden) muat(); }, 60000);
}
