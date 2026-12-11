// 2.81 Pekerjaan yang belum selesai = kunci.
// - Terima barang WIN, Terima pemasok lain, Stok opname / penataan rak yang sudah dimulai dicatat di server (kerja_aktif).
// - Yang mengerjakan tidak bisa pindah menu / tab sampai pekerjaannya selesai (lihat guard()).
// - Jabatan lain tidak bisa scan / memilih barang yang ada di pekerjaan itu (lihat lockFor()),
//   dan melihat banner siapa (nama + jabatan) yang sedang mengerjakan apa.
import { rpc } from './supa.js';
import { store } from './store.js';
import { esc, modal, normSku, ROLE_LABEL, fmtDateTime, toast, toastErr } from './ui.js';

let list = [];
let timer = null;
const me = () => store.profile?.id || store.session?.user?.id;
const who = (k) => `${k.user_name || '-'} (${ROLE_LABEL[k.role] || k.role || '-'})`;
// apa yang harus dilakukan supaya pekerjaan dianggap selesai
const TODO = {
  terima_win: 'Selesaikan scan lalu tekan <b>Selesai terima</b>.',
  terima_lain: 'Tekan <b>Selesai terima</b> (atau Batalkan).',
  opname: 'Isi semua hitungan lalu tekan <b>Simpan stok opname rak</b>, atau kosongkan isiannya.',
  penataan: 'Tekan <b>Simpan rak</b>, atau hapus semua barang dari daftar rak itu.'
};

export const kerja = {
  get all() { return list; },
  mine() { return list.filter((k) => k.user_id === me()); },
  others() { return list.filter((k) => k.user_id !== me()); },
  async refresh() {
    try { list = (await rpc('kerja_list')) || []; } catch (_) { /* belum update database -> fitur mati */ list = []; }
    paintBanner();
    return list;
  },
  // mulai / perbarui pekerjaan sendiri. products = id barang, racks = kode rak
  async set(kind, ref, { label, link, products = [], racks = [] }) {
    const key = kind + ':' + ref, sig = JSON.stringify([label, link, [...products].sort(), racks]);
    if (sent.get(key) === sig) return;
    sent.set(key, sig);
    try { await rpc('kerja_set', { p_kind: kind, p_ref: String(ref), p_label: label, p_link: link, p_products: products, p_racks: racks }); } catch (_) { sent.delete(key); }
    this.refresh();
  },
  async clear(kind, ref) {
    sent.delete(kind + ':' + ref);
    try { await rpc('kerja_clear', { p_kind: kind, p_ref: String(ref) }); } catch (_) { /* abaikan */ }
    this.refresh();
  },
  // barang (kode) sedang dikerjakan orang lain? page = halaman yang sedang dibuka
  lockFor(code, page = document.body.dataset.page) {
    const n = normSku(code);
    if (!n) return null;
    return this.others().find((k) => {
      if (k.kind === 'penataan' && page === 'stok') return false;   // penataan banyak HP sekaligus tetap boleh
      return (k.skus || []).some((s) => { const x = normSku(s); return x && (n === x || (n.startsWith(x) && /^\d{1,2}$/.test(n.slice(x.length)))); });
    }) || null;
  },
  // tampilkan pop up "sedang dikerjakan" lalu kembalikan true kalau terkunci
  blocked(code) {
    const k = this.lockFor(code);
    if (!k) return false;
    modal({ title: 'Barang sedang dikerjakan', body: `<p style="margin-top:0">Barang <b class="mono">${esc(code)}</b> sedang dikerjakan oleh <b>${esc(who(k))}</b>:</p>
        <div class="alert yellow"><b>${esc(k.label)}</b><div class="xs">mulai ${fmtDateTime(k.started_at)}</div></div>
        <p class="small">Tunggu sampai pekerjaan itu selesai, atau minta ${esc(k.user_name || 'yang bersangkutan')} menyelesaikannya dulu.</p>`,
      actions: [{ label: 'Mengerti', cls: 'btn-primary', value: true }] });
    return true;
  },
  // dipanggil router sebelum pindah halaman. true = boleh pindah
  guard(page, params, show = true) {
    const mine = this.mine();
    if (!mine.length) return true;
    const ok = mine.every((k) => allowed(k, page, params));
    if (ok) return true;
    if (show) showMine(mine);
    return false;
  },
  // cek ulang ke server dulu (mis. baru saja menekan Selesai terima), baru blokir
  async check(page, params) {
    if (this.guard(page, params, false)) return true;
    await this.refresh();
    return this.guard(page, params, true);
  },
  showMine() { showMine(this.mine()); },
  start() {
    if (timer) return;
    this.refresh();
    timer = setInterval(() => this.refresh(), 30000);
    document.addEventListener('visibilitychange', () => { if (!document.hidden) this.refresh(); });
  }
};
const sent = new Map();

// halaman yang masih boleh dibuka selama pekerjaan k belum selesai
function allowed(k, page, params) {
  const [p, qs] = String(k.link || '').replace(/^#\/?/, '').split('?');
  if (page !== p) return false;
  const want = Object.fromEntries(new URLSearchParams(qs || ''));
  return Object.entries(want).every(([a, b]) => a === 'tab' ? (params.tab || '') === b : String(params[a] || '') === b);
}

function showMine(mine) {
  modal({ title: 'Selesaikan pekerjaanmu dulu', body: `<p style="margin-top:0">Pekerjaan ini belum selesai. Selama belum selesai, kamu <b>tidak bisa pindah menu</b> dan barang di dalamnya terkunci untuk jabatan lain.</p>
      ${mine.map((k) => `<div class="card" style="padding:10px 12px;margin-bottom:8px"><b>${esc(k.label)}</b><div class="xs muted">mulai ${fmtDateTime(k.started_at)}</div><div class="small" style="margin-top:4px">${TODO[k.kind] || 'Selesaikan pekerjaan ini.'}</div></div>`).join('')}`,
    actions: [{ label: 'Kembali ke pekerjaan', cls: 'btn-primary', value: true }] }).then(() => {
    const k = mine[0];
    const pageOf = (h) => String(h || '').replace(/^#\/?/, '').split('?')[0];
    // sudah di halaman pekerjaannya -> jangan dimuat ulang (isian yang belum disimpan bisa hilang)
    if (k?.link && pageOf(location.hash) !== pageOf(k.link)) location.hash = k.link;
  });
}

function paintBanner() {
  let b = document.getElementById('kerja-banner');
  const others = kerja.others(), mine = kerja.mine();
  if (!others.length && !mine.length) { b?.remove(); return; }
  const view = document.getElementById('view');
  if (!view) return;
  if (!b) { b = document.createElement('div'); b.id = 'kerja-banner'; b.className = 'kerja-banner'; view.before(b); }
  const isOwner = store.role === 'owner';
  b.innerHTML = [
    ...mine.map((k) => `<div class="kb-row mine"><span>🔒 <b>Pekerjaanmu belum selesai:</b> ${esc(k.label)}</span><a class="btn btn-sm btn-primary" href="${esc(k.link || '#/dashboard')}">Buka</a></div>`),
    ...others.map((k) => `<div class="kb-row"><span>🔒 <b>${esc(who(k))}</b> sedang: ${esc(k.label)} <span class="muted">· barang di dalamnya terkunci</span></span>${isOwner ? `<button class="btn btn-sm" data-kerja-lepas="${k.id}">Lepas kunci</button>` : ''}</div>`)
  ].join('');
}

document.addEventListener('click', async (e) => {
  const b = e.target.closest('[data-kerja-lepas]');
  if (!b) return;
  const k = list.find((x) => String(x.id) === b.dataset.kerjaLepas);
  const ok = await modal({ title: 'Lepas kunci?', body: `Pekerjaan <b>${esc(k?.label || '')}</b> milik ${esc(k ? who(k) : '')} akan dianggap tidak mengunci lagi. Pekerjaannya sendiri (scan / hitungan) <b>tidak</b> dibatalkan.`,
    actions: [{ label: 'Batal', value: null }, { label: 'Lepas kunci', cls: 'btn-danger', value: true }] });
  if (!ok) return;
  try { await rpc('kerja_lepas', { p_id: +b.dataset.kerjaLepas }); toast('Kunci dilepas', 'ok'); kerja.refresh(); } catch (err) { toastErr(err); }
});
