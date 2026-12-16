// Aventra Leads · kerangka aplikasi, login, router
import { api } from './api.js';
import { pasangLonceng } from './lonceng.js';
import { bukaMasukan } from './masukan.js';
import { tombolInstall, pasangInstall } from './pwa.js';
import { terapkanBidang, bukaKuisBidang } from './bidang.js';
import { showLogin as loginPage, stopLogin, langkah } from './login.js';
import { APP_VERSION, DEMO } from './config.js';
import { esc, icon, toast, modal, isPro, $, $$, RANGE_LABEL, customLabel, range, ymdLocal, metaDates, tzBeda } from './ui.js';

export const state = {
  user: null, tenants: [], tenant: null, role: 'cs', nama: null, jabatan: null, menus: null, wa: [],
  period: localStorage.getItem('ld_period') || '7d',
};

const PAGES = [
  { id: 'ringkasan', label: 'Ringkasan', icon: 'home', load: () => import('./pages/ringkasan.js') },
  { id: 'leads', label: 'Leads & Closing', icon: 'users', grup: 'iklan', load: () => import('./pages/leads.js') },
  { id: 'klik', label: 'Klik Tombol WA', icon: 'click', grup: 'iklan', load: () => import('./pages/klik.js') },
  { id: 'funnel', label: 'Funnel & Target', icon: 'funnel', grup: 'iklan', load: () => import('./pages/funnel.js') },
  { id: 'log', label: 'Log Event Meta', icon: 'pulse', grup: 'iklan', load: () => import('./pages/log.js') },
  { id: 'inbox', label: 'Inbox WA', icon: 'chat', grup: 'wa', load: () => import('./pages/inbox.js') },
  { id: 'datachat', label: 'Data Chat', icon: 'chart', grup: 'wa', load: () => import('./pages/datachat.js'), admin: false },
  { id: 'pantau', label: 'Pantau Chat', icon: 'eye', grup: 'wa', load: () => import('./pages/pantau.js'), admin: true },
  { id: 'kinerja', label: 'Kinerja CS', icon: 'award', grup: 'wa', load: () => import('./pages/kinerja.js'), admin: true },
  { id: 'tim', label: 'Tim & Akses', icon: 'team', grup: 'atur', load: () => import('./pages/tim.js'), admin: true },
  { id: 'pengaturan', label: 'Pengaturan', icon: 'gear', grup: 'atur', load: () => import('./pages/pengaturan.js'), admin: true },
];
// kelompok menu samping (bisa dibuka-tutup)
const GRUP = [
  { id: 'iklan', label: 'Iklan & Leads', icon: 'target' },
  { id: 'wa', label: 'WhatsApp', icon: 'chat' },
  { id: 'atur', label: 'Pengaturan', icon: 'gear' },
];
// default: hanya kelompok berisi menu aktif yang terbuka; kelompok yang dibuka manual diingat
const grupBuka = () => { try { return new Set(JSON.parse(localStorage.getItem('ld_nav_buka') || '[]')); } catch { return new Set(); } };
const simpanBuka = (s) => { try { localStorage.setItem('ld_nav_buka', JSON.stringify([...s])); } catch { /* abaikan */ } };
export const MENU_LIST = PAGES.map(({ id, label, admin, grup }) => ({ id, label, admin: !!admin, grup }));
const LOGO_LIGHT = 'img/logo-full-light.png';   // logo putih (untuk sidebar hijau gelap)
const LOGO_COLOR = 'img/logo-lockup.png';        // logo berwarna (untuk halaman login)
// logo resmi; bila gagal dimuat, tampilkan teks
const logo = (src, cls) => `<img class="${cls}" src="${src}" alt="Aventra" onerror="this.outerHTML='<b class=&quot;${cls} brand-text&quot;>aventra</b>'">`;

// menu yang boleh dibuka orang ini
export function allowed(p) {
  if (p.admin && state.role === 'cs') return false;
  if (state.role === 'owner' || !Array.isArray(state.menus)) return true;
  return state.menus.includes(p.id);
}

const root = document.getElementById('app');

// link reset password dari email: #access_token=...&type=recovery
const RECOVERY = /type=recovery/.test(location.hash);
let recoveryShown = false;

// ------------------------------------------------------------------ versi baru (service worker v1.43.0)
if ('serviceWorker' in navigator) {
  const adaPengendali = !!navigator.serviceWorker.controller;
  let dimuatUlang = false;
  navigator.serviceWorker.addEventListener('controllerchange', () => { if (!adaPengendali || dimuatUlang) return; dimuatUlang = true; location.reload(); });
  const tawarkan = (w) => {
    if (document.getElementById('verBaru')) return;
    const d = document.createElement('div'); d.id = 'verBaru'; d.className = 'ver-baru';
    d.innerHTML = `<i class="vb-ic">${icon('sync')}</i><div class="vb-teks"><b>Versi baru siap</b><small>Ketuk untuk memperbarui aplikasi</small></div><button class="btn sm primary">Muat ulang</button>`;
    d.querySelector('button').onclick = () => { d.querySelector('button').disabled = true; d.querySelector('button').textContent = 'Memuat…'; w.postMessage({ type: 'PASANG_VERSI_BARU' }); setTimeout(() => location.reload(), 3000); };
    document.body.append(d);
  };
  navigator.serviceWorker.ready.then((reg) => {
    if (reg.waiting && navigator.serviceWorker.controller) tawarkan(reg.waiting);
    reg.addEventListener('updatefound', () => {
      const w = reg.installing;
      w?.addEventListener('statechange', () => { if (w.state === 'installed' && navigator.serviceWorker.controller) tawarkan(w); });
    });
    setInterval(() => reg.update().catch(() => {}), 30 * 60000);
  }).catch(() => {});
}

async function boot() {
  try {
    const s = await api.session();
    if (RECOVERY && s && !recoveryShown) {
      recoveryShown = true;
      history.replaceState(null, '', location.pathname + location.search);
      return showLogin('baru');
    }
    if (!s) return showLogin();
    stopLogin();
    state.user = s.user;
    // v1.43.0: data awal dalam satu panggilan (cadangan: cara lama bila database belum diupdate)
    const awal = await api.bootData(localStorage.getItem('ld_tenant'));
    if (awal) {
      Object.assign(state, { superadmin: awal.superadmin, setting: awal.setting || {}, tenants: awal.tenants || [] });
    } else {
      await api.klaimUndangan();
      [state.superadmin, state.setting] = await Promise.all([api.isSuperadmin(), api.appSetting()]);
      state.tenants = await api.tenants();
    }
    // super admin: panel sendiri, tidak butuh bisnis
    if (state.superadmin && (modeSA() || !state.tenants.length)) { if (!modeSA()) location.hash = '#/sa/ringkasan'; renderSA(); return routeSA(); }
    if (modeSA()) history.replaceState(null, '', location.pathname + location.search + '#/ringkasan');
    // v1.56.0: daftar dari halaman login → bisnis dibuat otomatis dari nama yang diisi
    if (!state.tenants.length) {
      const nm = (localStorage.getItem('ld_nama_bisnis') || '').trim();
      if (!nm) return showOnboarding();
      try { await api.createTenant(nm, awalanDari(nm)); localStorage.removeItem('ld_nama_bisnis'); state.tenants = await api.tenants(); }
      catch { return showOnboarding(); }
      if (!state.tenants.length) return showOnboarding();
    }
    const saved = localStorage.getItem('ld_tenant');
    // utamakan bisnis yang sudah aktif
    state.tenant = state.tenants.find((t) => t.id === saved && !kunciT(t)) || state.tenants.find((t) => !kunciT(t)) || state.tenants.find((t) => t.id === saved) || state.tenants[0];
    if (awal && awal.tenant_id === state.tenant.id) terapkanTenant(awal.member, awal.wa, awal.fitur);
    else await loadTenantData();
    // belum bayar: halaman pilih paket & bayar dulu, aplikasi terbuka setelah pembayaran diterima
    if (DEMO && !DEMO_BEBAS) { Object.assign(state.tenant, { plan: null, plan_until: null }); state.superadmin = false; }
    // sudah bayar dari landing page (email sama) → paket langsung aktif
    let kode = ''; try { kode = localStorage.getItem('ld_kode_bayar') || ''; } catch { /* abaikan */ }
    if ((terkunci() || kode) && !DEMO && ['owner', 'admin'].includes(state.role)) {
      const k = await api.klaimPembayaran(state.tenant.id, kode || null) || (kode ? await api.klaimPembayaran(state.tenant.id, null) : null);
      if (k?.ok) {
        try { localStorage.removeItem('ld_kode_bayar'); } catch { /* abaikan */ }
        const fresh = (await api.tenants()).find((x) => x.id === state.tenant.id); if (fresh) Object.assign(state.tenant, fresh);
        toast(`Paket ${k.paket} aktif ✓`);
      }
    }
    if (terkunci() && !DEMO_BEBAS) return showBayar();
    renderShell();
    route();
    tanyaBidang();
  } catch (e) {
    root.innerHTML = `<div class="center-screen"><div class="auth-card"><h2>Gagal memuat</h2><p class="muted">${esc(e.message)}</p>
      <button class="btn primary" onclick="location.reload()">Coba lagi</button></div></div>`;
  }
}

export async function loadTenantData() {
  localStorage.setItem('ld_tenant', state.tenant.id);
  const [me, wa, fitur] = await Promise.all([api.myMember(state.tenant.id), api.waNumbers(state.tenant.id), api.fitur(state.tenant.id)]);
  terapkanTenant(me, wa, fitur);
}
function terapkanTenant(r, wa, fitur) {
  localStorage.setItem('ld_tenant', state.tenant.id);
  const me = { role: r?.role ?? 'cs', nama: r?.nama ?? null, jabatan: r?.jabatan ?? null, menus: r?.menus ?? null, wa_ids: r?.wa_ids ?? null };
  wa = wa || [];
  state.fitur = fitur;
  terapkanBidang(state.tenant.profil);   // istilah, alasan & saran mengikuti lini bisnis
  // CS yang dibatasi cabangnya hanya melihat nomor WA cabangnya
  const batas = me.role === 'cs' && Array.isArray(me.wa_ids) ? me.wa_ids : null;
  Object.assign(state, { role: me.role, nama: me.nama, jabatan: me.jabatan, menus: me.menus, waIds: batas, wa: batas ? wa.filter((w) => batas.includes(w.id)) : wa });
}

// kuis lini bisnis: muncul sekali setelah berlangganan bila belum diisi (owner/admin)
function tanyaBidang() {
  const t = state.tenant;
  if (!t || t.profil?.bidang || terkunci() || !['owner', 'admin'].includes(state.role) || DEMO) return;
  try { const n = Number(localStorage.getItem('ld_kuis_nanti_' + t.id) || 0); if (Date.now() - n < 24 * 3600e3) return; } catch { /* abaikan */ }
  setTimeout(() => bukaKuisBidang(t, async (profil) => { await api.updateTenant(t.id, { profil }); t.profil = profil; }).then((p) => { if (p) route(); }), 600);
}

// ------------------------------------------------------------------ LOGIN (lihat login.js)
// dari landing page: ?daftar=1 langsung buka formulir "Buat akun"
function showLogin(mode) { const q = new URLSearchParams(location.search); loginPage(root, boot, mode || (q.has('beli') ? 'beli' : q.has('daftar') ? 'daftar' : undefined)); }

function showOnboarding() {
  root.innerHTML = `<div class="login-pg"><main class="lg-main"><div class="lg-box">
    <form class="lg-form" id="f">${langkah(1)}
      <div class="lg-brand"><img class="lg-logo" src="img/logo-lockup.png" alt="Aventra"><h1>Nama bisnis Anda</h1><p>Satu akun bisa punya beberapa bisnis</p></div>
      <label class="fi"><span class="fi-ic">${icon('store')}</span><input name="nama" required maxlength="60" placeholder="Nama bisnis (mis. Kilau Clean)"></label>
      <button class="btn primary lg-btn">Lanjut pilih paket</button>
      <button type="button" class="btn lg-btn ghost2" id="obKeluar">Keluar</button>
    </form></div></main></div>`;
  const f = $('#f');
  $('#obKeluar').onclick = async () => { await api.signOut(); location.reload(); };
  f.onsubmit = async (e) => {
    e.preventDefault();
    const nm = f.nama.value.trim();
    try { await api.createTenant(nm, awalanDari(nm)); boot(); } catch (err) { toast(err.message, 'err'); }
  };
}
// awalan kode promo otomatis dari nama bisnis: "Kilau Clean" → "KC", "Mahyra" → "MAH"
function awalanDari(nm) {
  const kata = String(nm).toUpperCase().replace(/[^A-Z ]/g, ' ').split(/\s+/).filter(Boolean);
  let p = kata.length >= 2 ? kata.slice(0, 4).map((k) => k[0]).join('') : (kata[0] || '').slice(0, 3);
  if (p.length < 2) p = (p + 'AV').slice(0, 2);
  return p.slice(0, 4);
}
const kunciT = (t) => !!t && (t.perlu_aktivasi || !isPro(t));
const DEMO_BEBAS = DEMO && !new URLSearchParams(location.search).has('kunci');   // ?demo=1&kunci=1 → coba halaman bayar
// langkah 2–3: pilih paket & bayar (sebelum aplikasi terbuka)
async function showBayar() {
  const t = state.tenant, admin = ['owner', 'admin'].includes(state.role);
  root.innerHTML = `<div class="login-pg"><main class="lg-main"><div class="byr-box">
    <div class="byr-head">
      <img class="lg-side-logo" src="img/logo-full-light.png" alt="Aventra" onerror="this.remove()">
      ${langkah(2)}
      <h1>${admin ? `Pilih paket untuk <span>${esc(t.nama)}</span>` : `${esc(t.nama)} belum aktif`}</h1>
      <p>${admin ? 'Setelah pembayaran diterima, aplikasi langsung terbuka.' : 'Bisnis ini belum berlangganan. Minta owner menyelesaikan pembayaran, lalu masuk lagi.'}</p>
      <div class="byr-aksi">${state.tenants.length > 1 ? `<select id="byrBiz" class="mini">${state.tenants.map((x) => `<option value="${x.id}" ${x.id === t.id ? 'selected' : ''}>${esc(x.nama)}</option>`).join('')}</select>` : ''}
        <button class="btn sm ghost2" id="byrKeluar">${icon("out")}Keluar</button></div>
    </div>
    <div class="byr-isi" id="byrIsi">${admin ? '<div class="loading">Memuat paket…</div>' : ''}</div>
  </div></main></div>`;
  $('#byrKeluar').onclick = async () => { await api.signOut(); location.reload(); };
  const bz = $('#byrBiz'); if (bz) bz.onchange = () => { localStorage.setItem('ld_tenant', bz.value); location.reload(); };
  if (!admin) return;
  const { langgananTab } = await import('./pages/pengaturan.js');
  await langgananTab($('#byrIsi'), { state, refresh: () => location.reload() });
}

// ------------------------------------------------------------------ KERANGKA
const link = (p) => `<a href="#/${p.id}" data-page="${p.id}"><i class="nav-ic">${icon(p.icon)}</i><span>${p.label}</span><em class="nav-go">${icon('chev')}</em></a>`;
function navHtml(pages) {
  const lepas = pages.filter((p) => !p.grup).map(link).join('');
  const sa = state.superadmin ? `<a href="#/sa/ringkasan" class="nav-sa"><i class="nav-ic">${icon('shield')}</i><span>Panel Super Admin</span><em class="nav-go">${icon('out2')}</em></a>` : '';
  // v1.36.0: semua menu langsung terlihat, dikelompokkan dengan judul kecil (tanpa dropdown)
  return lepas + GRUP.map((g) => {
    const isi = pages.filter((p) => p.grup === g.id);
    if (!isi.length) return '';
    return `<div class="nav-lbl">${g.label}</div>${isi.map(link).join('')}`;
  }).join('') + (sa ? `<div class="nav-sep"></div>${sa}` : '');
}
// status paket di bawah nama (owner/admin)
function paketHtml() {
  if (state.role === 'cs') return '';
  const t = state.tenant;
  const pro = t.plan === 'pro' && (!t.plan_until || Date.parse(t.plan_until) > Date.now());
  const sisa = t.plan_until ? Math.ceil((Date.parse(t.plan_until) - Date.now()) / 864e5) : null;
  const nm = state.fitur?.nama && state.fitur.nama !== 'lama' ? state.fitur.nama : 'Aktif';
  const teks = !pro ? 'Belum berlangganan' : sisa != null ? `${nm} · sisa ${sisa} hari` : nm;
  const tegas = !pro || (sisa != null && sisa <= 5);
  return `<a class="paket ${pro ? 'pro' : ''} ${tegas ? 'tegas' : ''}" href="#/pengaturan?tab=langganan">${icon(pro ? 'award' : 'lock')}<span>${teks}</span><b>${pro && !tegas ? 'Detail' : 'Bayar'}</b></a>`;
}

function renderShell() {
  const pages = PAGES.filter(allowed);
  const initial = (state.nama || state.user?.email || '?').trim()[0].toUpperCase();
  const roleLbl = { owner: 'Owner', admin: 'Admin', cs: 'CS' }[state.role] || state.role;
  warnaTema(false);
  root.innerHTML = `<div class="shell">
    <aside class="side" id="side">
      <div class="side-brand">
        <div class="brand-frame">${logo(LOGO_LIGHT, 'brand-logo')}<span class="brand-app">Leads</span></div>
        <div class="biz">
          <span class="biz-ic">${icon('store')}</span>
          ${state.tenants.length > 1
            ? `<select id="tenantSel" class="biz-select">${state.tenants.map((t) => `<option value="${t.id}" ${t.id === state.tenant.id ? 'selected' : ''}>${esc(t.nama)}</option>`).join('')}</select>`
            : `<div class="biz-name"><small>Bisnis</small><b>${esc(state.tenant.nama)}</b></div>`}
          ${state.role !== 'cs' ? `<button class="biz-add" id="bizAdd" title="Tambah bisnis baru" aria-label="Tambah bisnis baru">${icon('plus')}</button>` : ''}
        </div>
      </div>
      <nav class="side-nav">${navHtml(pages)}</nav>
      <div class="side-foot">
        <button class="me" id="meBtn" title="Akun saya · usul fitur & lapor bug"><span class="avatar">${esc(initial)}</span><div>
          <b>${esc(state.nama || 'Tanpa nama')}</b><small>${esc(state.user?.email ?? '')}</small>
          <small class="me-role">${esc(state.jabatan || roleLbl)} · v${APP_VERSION}${DEMO ? ' · DEMO' : ''}</small></div></button>
        ${paketHtml()}
        <div class="side-aksi">${tombolInstall('sm side-install', 'Install')}<button class="btn out sm" id="logout">${icon('out')}Keluar</button></div>
      </div>
    </aside>
    <div class="scrim" id="scrim"></div>
    <div class="main">
      <header class="top">
        <button class="icon-btn only-m" id="menuBtn" aria-label="Menu">${icon('menu')}</button>
        <div class="top-title"><h1 id="pageTitle"></h1><small id="pageSub">${esc(state.tenant.nama)}</small></div>
        <div class="top-right">
          <div class="sync-box" id="syncBox"></div>
          <div class="seg" id="periodSeg">${Object.entries(RANGE_LABEL).map(([k, v]) => `<button data-p="${k}" class="${k === state.period ? 'on' : ''}">${v}</button>`).join('')}<button data-p="custom" class="pickdate ${state.period.startsWith('custom:') ? 'on' : ''}">${icon('calendar')}<span>${esc(customLabel(state.period))}</span></button></div>
          <button class="tgl-m" id="tglBtn" aria-label="Pilih periode">${icon('calendar')}<span>${esc(labelPeriode(state.period))}</span></button>
          <div class="bell-box" id="bellBox"></div>
        </div>
      </header>
      ${state.setting?.pengumuman ? `<div class="pengumuman">${icon('bell')}<span>${esc(state.setting.pengumuman)}</span></div>` : ''}
      <main id="page" class="page"></main>
    </div>
    ${botnavHtml(pages.filter((p) => BAWAH.includes(p.id)).sort((a, b) => BAWAH.indexOf(a.id) - BAWAH.indexOf(b.id)).slice(0, 4))}
  </div>`;

  drawSync();
  pasangLonceng($('#bellBox'), state.tenant.id);
  $('#meBtn').onclick = () => {
    const m = modal('Akun saya', `<div class="mk-akun"><button type="button" class="btn" data-mk="fitur">${icon('spark')}Usul fitur</button><button type="button" class="btn" data-mk="bug">${icon('bug')}Lapor bug</button></div>
      <form class="form" id="nf"><label>Nama<input name="nama" required value="${esc(state.nama || '')}" placeholder="mis. Akhmad Janni"></label>
      <p class="muted small">Tampil di pojok kiri bawah dan di daftar Tim & Akses.</p><button class="btn primary block">Simpan nama</button></form>
      <form class="form mt" id="pwf"><div class="field-lbl">Ubah password</div>
        <input name="p1" type="password" required minlength="6" autocomplete="new-password" placeholder="Password baru (min. 6 karakter)">
        <input name="p2" type="password" required minlength="6" autocomplete="new-password" placeholder="Ulangi password baru">
        <button class="btn block">Simpan password baru</button></form>`);
    m.el.querySelectorAll('[data-mk]').forEach((b) => (b.onclick = () => { m.close(); bukaMasukan(state, b.dataset.mk); }));
    const pw = m.el.querySelector('#pwf');
    pw.onsubmit = async (e) => {
      e.preventDefault(); if (!pw.reportValidity()) return;
      if (pw.p1.value !== pw.p2.value) return toast('Password tidak sama', 'err');
      try { await api.updatePassword(pw.p1.value); pw.reset(); toast('Password diperbarui'); } catch (err) { toast(err.message, 'err'); }
    };
    const f = m.el.querySelector('#nf');
    f.onsubmit = async (e) => {
      e.preventDefault();
      try { await api.renameMe(state.tenant.id, f.nama.value.trim()); state.nama = f.nama.value.trim(); m.close(); renderShell(); route(); } catch (err) { toast(err.message, 'err'); }
    };
    setTimeout(() => f.nama.focus(), 50);
  };
  $('#logout').onclick = async () => { await api.signOut(); location.hash = ''; boot(); };
  const side = $('#side'), scrim = $('#scrim');
  const toggle = (open) => { side.classList.toggle('open', open); scrim.classList.toggle('show', open); };
  $('#menuBtn').onclick = () => toggle(true);
  scrim.onclick = () => toggle(false);
  $$('.side-nav a').forEach((a) => a.addEventListener('click', () => toggle(false)));
  pasangInstall($('#side'));
  $$('.nav-head').forEach((b) => (b.onclick = () => {
    const g = b.parentElement, buka = !g.classList.contains('buka');
    g.classList.toggle('buka', buka); b.setAttribute('aria-expanded', buka);
    const t = grupBuka(); if (buka) t.add(g.dataset.grup); else t.delete(g.dataset.grup); simpanBuka(t);
  }));
  const setPeriod = (p) => {
    state.period = p; localStorage.setItem('ld_period', p);
    $$('#periodSeg button').forEach((x) => x.classList.toggle('on', x.dataset.p === p || (x.dataset.p === 'custom' && p.startsWith('custom:'))));
    $('#periodSeg .pickdate span').textContent = customLabel(p);
    $('#tglBtn span').textContent = labelPeriode(p);
    route();
  };
  // HP: periode lewat lembar bawah (pilihan di header disembunyikan)
  $('#tglBtn').onclick = () => {
    const sh = lembar('Periode', `<div class="sheet-opsi">${Object.entries(RANGE_LABEL).map(([k, v]) => `<button data-p="${k}" class="${k === state.period ? 'on' : ''}">${v}${k === state.period ? icon('check') : ''}</button>`).join('')}
      <button data-p="custom" class="${state.period.startsWith('custom:') ? 'on' : ''}">${icon('calendar')}Pilih tanggal${state.period.startsWith('custom:') ? ` · ${esc(customLabel(state.period))}` : ''}</button></div>`);
    sh.el.querySelectorAll('[data-p]').forEach((b) => (b.onclick = () => {
      sh.tutup();
      if (b.dataset.p === 'custom') $('#periodSeg .pickdate').click(); else setPeriod(b.dataset.p);
    }));
  };
  // HP: menu bawah "Lainnya"
  $('#botLain').onclick = () => lainnyaBisnis(pages);
  $('#periodSeg').onclick = (e) => {
    const b = e.target.closest('button'); if (!b) return;
    if (b.dataset.p !== 'custom') return setPeriod(b.dataset.p);
    const r = range(state.period);
    const a0 = ymdLocal(new Date(r.from)), b0 = ymdLocal(new Date(Date.parse(r.to) - 1)), max = ymdLocal(new Date());
    const m = modal('Pilih tanggal', `<div class="form">
      <div class="row2">
        <label>Dari<input type="date" id="pdA" value="${a0}" max="${max}"></label>
        <label>Sampai<input type="date" id="pdB" value="${b0}" max="${max}"></label>
      </div>
      <button class="btn primary block" id="pdOk">Terapkan</button></div>`);
    m.el.querySelector('#pdOk').onclick = () => {
      let a = m.el.querySelector('#pdA').value, z = m.el.querySelector('#pdB').value;
      if (!a || !z) return toast('Isi kedua tanggal', 'err');
      if (a > z) [a, z] = [z, a];
      m.close(); setPeriod(`custom:${a}:${z}`);
    };
  };
  const ts = $('#tenantSel');
  if (ts) ts.onchange = () => gantiBisnis(ts.value);
  if ($('#bizAdd')) $('#bizAdd').onclick = () => tambahBisnis();
}
async function gantiBisnis(id) {
  state.tenant = state.tenants.find((t) => t.id === id);
  try { localStorage.setItem('ld_tenant', id); } catch { /* abaikan */ }
  await loadTenantData(); renderShell(); route();
}
// bisnis harus berlangganan aktif untuk dipakai (super admin tidak dikunci)
export function terkunci() { return !state.superadmin && !!state.tenant && (state.tenant.perlu_aktivasi || !isPro(state.tenant)); }
function infoBisnisTambahan() {
  if (state.superadmin || !state.tenants?.length) return '';
  if (state.fitur?.multi) return `<div class="note"><div>Termasuk paket <b>${esc(state.fitur.nama || 'Scale')}</b> bisnis Anda: maksimal ${state.fitur.batas_bisnis} bisnis, masa aktif mengikuti bisnis utama.</div></div>`;
  return `<div class="note warn"><div><b>Tambah bisnis hanya di paket Scale.</b> Upgrade paket di <a href="#/pengaturan?tab=langganan">Pengaturan › Langganan</a>, lalu bisnis tambahan langsung aktif tanpa bayar lagi.</div></div>`;
}
function tambahBisnis() {
  {
    const m = modal('Tambah bisnis baru', `<form class="form" id="bf">
      <p class="muted small">Setiap bisnis punya Pixel, nomor WA, tim, dan laporannya sendiri. Anda otomatis menjadi Owner bisnis baru ini.</p>
      ${infoBisnisTambahan()}
      <label>Nama bisnis<input name="nama" required maxlength="60" placeholder="KlinKlin"></label>
      <label>Awalan kode promo (2–4 huruf)<input name="prefix" required pattern="[A-Za-z]{2,4}" maxlength="4" placeholder="KK" style="text-transform:uppercase"></label>
      <button class="btn primary block">Buat bisnis</button></form>`);
    const f = m.el.querySelector('#bf');
    f.onsubmit = async (e) => {
      e.preventDefault();
      const prefix = f.prefix.value.trim().toUpperCase();
      if (state.tenants.some((t) => (t.prefix || '').toUpperCase() === prefix)) { toast(`Awalan ${prefix} sudah dipakai bisnis lain Anda`, 'err'); return; }
      try {
        const id = await api.createTenant(f.nama.value.trim(), prefix);
        try { localStorage.setItem('ld_tenant', id); } catch { /* abaikan */ }
        m.close(); toast('Bisnis dibuat'); location.hash = '#/pengaturan?tab=langganan'; boot();
      } catch (err) { toast(err.message, 'err'); }
    };
  }
}


// warna bilah status & bilah navigasi HP: hijau (bisnis) / biru tua (super admin)
function warnaTema(sa) {
  const warna = sa ? '#13233F' : '#075E54';
  let m = document.querySelector('meta[name="theme-color"]');
  if (!m) { m = document.createElement('meta'); m.name = 'theme-color'; document.head.appendChild(m); }
  m.content = warna;
  document.documentElement.classList.toggle('mode-sa', sa);
}

// ------------------------------------------------------------------ TAMPILAN HP: menu bawah + lembar bawah
const BAWAH = ['ringkasan', 'leads', 'inbox', 'datachat', 'kinerja', 'klik', 'funnel', 'pantau', 'log'];
const PENDEK = { ringkasan: 'Ringkasan', leads: 'Leads', inbox: 'Inbox', datachat: 'Data Chat', kinerja: 'Kinerja', klik: 'Klik WA', funnel: 'Funnel', pantau: 'Pantau', log: 'Log Meta', tim: 'Tim & Akses', pengaturan: 'Pengaturan' };
const labelPeriode = (p) => (String(p).startsWith('custom:') ? customLabel(p) : RANGE_LABEL[p] || p);
function botnavHtml(items, sa = false) {
  return `<nav class="botnav" id="botnav">${items.map((p) => `<a href="#/${sa ? 'sa/' : ''}${p.id}" data-page="${p.id}"><i>${icon(p.icon)}</i><span>${esc(p.pendek || PENDEK[p.id] || p.label)}</span></a>`).join('')}
    <button type="button" id="botLain"><i>${icon('menu')}</i><span>Lainnya</span></button></nav>`;
}
// lembar dari bawah (HP) / jendela kecil (desktop); tutup: ketuk luar, tombol X, atau geser kembali
export function lembar(judul, html) {
  const w = document.createElement('div');
  w.className = 'sheet-wrap';
  w.innerHTML = `<div class="sheet" role="dialog" aria-modal="true"><div class="sheet-grip"></div>
    <div class="sheet-head"><b>${esc(judul)}</b><button class="icon-btn" data-x aria-label="Tutup">${icon('x')}</button></div>
    <div class="sheet-body">${html}</div></div>`;
  document.body.appendChild(w);
  document.documentElement.classList.add('no-scroll');
  requestAnimationFrame(() => w.classList.add('show'));
  const tutup = () => { w.classList.remove('show'); document.documentElement.classList.remove('no-scroll'); setTimeout(() => w.remove(), 220); window.removeEventListener('hashchange', tutup); };
  w.addEventListener('click', (e) => { if (e.target === w || e.target.closest('[data-x]')) tutup(); });
  window.addEventListener('hashchange', tutup);
  return { el: w, tutup };
}
function lainnyaBisnis(pages) {
  const id = (location.hash.replace(/^#\/?/, '').split('?')[0]) || 'ringkasan';
  const roleLbl = { owner: 'Owner', admin: 'Admin', cs: 'CS' }[state.role] || state.role;
  const item = (p) => `<a class="ik-item ${p.id === id ? 'on' : ''}" href="#/${p.id}"><i>${icon(p.icon)}</i><span>${esc(PENDEK[p.id] || p.pendek || p.label)}</span></a>`;
  const lepas = pages.filter((p) => !p.grup);
  const html = `
    <div class="sheet-akun"><span class="avatar">${esc((state.nama || state.user?.email || '?').trim()[0].toUpperCase())}</span>
      <div class="grow"><b>${esc(state.nama || 'Tanpa nama')}</b><small>${esc(state.jabatan || roleLbl)} · ${esc(state.user?.email || '')}</small></div>
      <button class="btn sm" data-a="nama">${icon('edit')}</button></div>
    <div class="mk-akun"><button class="btn" data-mk="fitur">${icon('spark')}Usul fitur</button><button class="btn" data-mk="bug">${icon('bug')}Lapor bug</button></div>
    ${paketHtml()}
    ${tombolInstall('block sheet-install')}
    <div class="sheet-lbl">Bisnis</div>
    <div class="sheet-biz">${state.tenants.map((t) => `<button data-biz="${t.id}" class="${t.id === state.tenant.id ? 'on' : ''}">${icon('store')}<span>${esc(t.nama)}</span>${t.id === state.tenant.id ? icon('check') : ''}</button>`).join('')}
      ${state.role !== 'cs' ? `<button data-a="tambah" class="tambah">${icon('plus')}<span>Tambah bisnis</span></button>` : ''}</div>
    <div class="sheet-lbl">Menu</div>
    <div class="ik-grid">${lepas.map(item).join('')}${GRUP.map((g) => pages.filter((p) => p.grup === g.id).map(item).join('')).join('')}
      ${state.superadmin ? `<a class="ik-item sa" href="#/sa/ringkasan"><i>${icon('shield')}</i><span>Super Admin</span></a>` : ''}</div>
    <button class="btn out-red block mt" data-a="keluar">${icon('out')}Keluar</button>
    <p class="sheet-ver">Aventra Leads v${APP_VERSION}${DEMO ? ' · DEMO' : ''}</p>`;
  const sh = lembar('Menu lainnya', html);
  sh.el.querySelectorAll('[data-biz]').forEach((b) => (b.onclick = () => { sh.tutup(); if (b.dataset.biz !== state.tenant.id) gantiBisnis(b.dataset.biz); }));
  const tb = sh.el.querySelector('[data-a=tambah]'); if (tb) tb.onclick = () => { sh.tutup(); tambahBisnis(); };
  sh.el.querySelector('[data-a=nama]').onclick = () => { sh.tutup(); $('#meBtn').click(); };
  sh.el.querySelectorAll('[data-mk]').forEach((b) => (b.onclick = () => { sh.tutup(); bukaMasukan(state, b.dataset.mk); }));
  pasangInstall(sh.el);
  sh.el.querySelector('[data-a=keluar]').onclick = async () => { sh.tutup(); await api.signOut(); location.hash = ''; boot(); };
}
function lainnyaSA() {
  const id = location.hash.replace(/^#\/sa\/?/, '').split('?')[0] || 'ringkasan';
  const item = (m) => `<a class="ik-item ${m.id === id ? 'on' : ''}" href="#/sa/${m.id}"><i>${icon(m.icon)}</i><span>${esc(m.pendek || m.label)}</span></a>`;
  const sh = lembar('Menu lainnya', `
    <div class="sheet-akun"><span class="avatar">${esc((state.user?.email || '?')[0].toUpperCase())}</span><div class="grow"><b>Super Admin</b><small>${esc(state.user?.email || '')}</small></div></div>
    <div class="ik-grid">${SA_MENU.map(item).join('')}
      ${state.tenants?.length ? `<a class="ik-item" href="#/ringkasan"><i>${icon('store')}</i><span>Aplikasi bisnis</span></a>` : ''}</div>
    <button class="btn out-red block mt" data-a="keluar">${icon('out')}Keluar</button>
    <p class="sheet-ver">Aventra Leads v${APP_VERSION}${DEMO ? ' · DEMO' : ''}</p>`);
  sh.el.querySelector('[data-a=keluar]').onclick = async () => { sh.tutup(); await api.signOut(); location.hash = ''; boot(); };
}
function tandaiBawah(id) {
  let kena = false;
  $$('#botnav a').forEach((a) => { const on = a.dataset.page === id; a.classList.toggle('on', on); kena ||= on; });
  $('#botLain')?.classList.toggle('on', !kena);
}

// ---------------------------------------------------------------- sinkron Meta (pojok kanan atas)
const lalu = (iso) => {
  const m = Math.round((Date.now() - Date.parse(iso)) / 60000);
  return m < 1 ? 'baru saja' : m < 60 ? `${m} mnt lalu` : m < 1440 ? `${Math.round(m / 60)} jam lalu` : `${Math.round(m / 1440)} hari lalu`;
};
function drawSync(busy = false) {
  const box = $('#syncBox'); if (!box) return;
  const t = state.tenant, info = String(t.last_sync_info || ''), gagal = info.startsWith('GAGAL');
  const isAdmin = state.role !== 'cs';
  if (!isAdmin) { box.hidden = true; box.innerHTML = ''; return; }   // v1.54.2: status Meta khusus owner/admin
  if (!t.ad_account_id) { box.hidden = !isAdmin; box.innerHTML = `<span class="sync-dot off"></span><div class="sync-txt"><small>Data Meta</small><b>belum terhubung</b></div>${isAdmin ? `<a class="sync-btn" href="#/pengaturan">${icon('gear')}Atur</a>` : ''}`; return; }
  box.hidden = false;
  const when = t.last_sync_at ? `${new Date(t.last_sync_at).toLocaleString('id-ID', { day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit' })} · ${lalu(t.last_sync_at)}` : 'belum pernah';
  box.title = `${info}${tzBeda(t.ad_tz) ? `\nZona akun iklan: ${t.ad_tz}` : ''}${t.auto_sync !== false ? '\nSinkron otomatis tiap 30 menit' : ''}`;
  box.innerHTML = `<span class="sync-dot ${gagal ? 'err' : ''}"></span>
    <div class="sync-txt"><small>Sinkron Meta${t.auto_sync !== false ? ' · otomatis' : ''}</small><b class="${gagal ? 'err' : ''}">${gagal ? 'Gagal · ' : ''}${esc(when)}</b></div>
    ${isAdmin ? `<button class="sync-btn ${busy ? 'spin' : ''}" id="syncBtn" ${busy ? 'disabled' : ''}>${icon('sync')}${busy ? 'Menyinkron…' : 'Sinkron'}</button>` : ''}`;
  const b = $('#syncBtn');
  if (b) b.onclick = async () => {
    drawSync(true);
    try {
      const md = metaDates(state.period, t.ad_tz);
      const r = await api.syncMeta(t.id, md.since, md.until);
      if (r.tz) t.ad_tz = r.tz;
      t.last_sync_at = new Date().toISOString(); t.last_sync_info = `${r.baris} baris`;
      toast(`Sinkron selesai: ${r.baris} baris, spend Rp${Number(r.spend || 0).toLocaleString('id-ID')}`);
      drawSync(); route();
    } catch (err) {
      t.last_sync_info = 'GAGAL: ' + err.message; toast(err.message, 'err'); drawSync();
    }
  };
}
// ambil ulang status sinkron (jadwal otomatis berjalan di server), paling sering 1x per menit
let lastPull = 0;
async function pullTenant() {
  if (Date.now() - lastPull < 60000) return;
  lastPull = Date.now();
  try {
    const list = await api.tenants();
    const fresh = list.find((x) => x.id === state.tenant.id);
    if (fresh) { Object.assign(state.tenant, { last_sync_at: fresh.last_sync_at, last_sync_info: fresh.last_sync_info, ad_tz: fresh.ad_tz, auto_sync: fresh.auto_sync, ad_account_id: fresh.ad_account_id }); drawSync(); }
  } catch { /* abaikan */ }
}

let seq = 0;
async function route() {
  // pindah antara aplikasi bisnis dan panel super admin
  if (modeSA() !== !!document.querySelector('.shell.sa')) {
    if (modeSA()) { if (!state.superadmin) { location.hash = '#/ringkasan'; return; } renderSA(); return routeSA(); }
    if (!state.tenant) { if (state.tenants?.length) return boot(); location.hash = '#/sa/ringkasan'; return; }
    renderShell();
  }
  if (modeSA()) return routeSA();
  if (!$('#page')) return;
  const id = (location.hash.replace(/^#\/?/, '').split('?')[0]) || 'ringkasan';
  const ok = PAGES.filter(allowed);
  if (!ok.length) { $('#page').innerHTML = '<div class="card"><b>Belum ada menu untuk akun ini</b><p class="muted">Minta owner/admin membuka akses menu di Tim & Akses.</p></div>'; return; }
  const page = ok.find((p) => p.id === id) || ok[0];
  // dari lonceng: balasan usulan/laporan → buka riwayat kiriman
  if (/[?&]masukan=1/.test(location.hash)) { history.replaceState(null, '', '#/' + page.id); setTimeout(() => bukaMasukan(state), 0); }
  $$('.side-nav a').forEach((a) => a.classList.toggle('active', a.dataset.page === page.id));
  // kelompok berisi menu aktif selalu terbuka
  const bukaSet = grupBuka();
  $$('.nav-grup').forEach((g) => {
    const on = !!g.querySelector(`a[data-page="${page.id}"]`), buka = on || bukaSet.has(g.dataset.grup);
    g.classList.toggle('aktif', on); g.classList.toggle('buka', buka); g.querySelector('.nav-head').setAttribute('aria-expanded', buka);
  });
  $('#pageTitle').textContent = page.label;
  // menu tanpa filter tanggal: sembunyikan pilihan tanggal, kotak sinkron Meta bergeser ke kanan
  tandaiBawah(page.id);
  $('#tglBtn').hidden = !['ringkasan', 'leads', 'klik', 'funnel', 'kinerja', 'log', 'pantau'].includes(page.id);
  $('#periodSeg').style.display = ['ringkasan', 'leads', 'klik', 'funnel', 'kinerja', 'log', 'pantau'].includes(page.id) ? '' : 'none';
  pullTenant();
  const el = $('#page');
  const my = ++seq;
  // belum berlangganan / langganan habis: semua menu terkunci kecuali Pengaturan › Langganan (super admin bebas)
  if (terkunci() && page.id !== 'pengaturan') {
    const t = state.tenant, biaya = Number(t.biaya_tambahan) || 0, habis = t.plan === 'pro' && t.plan_until && !t.perlu_aktivasi;
    el.innerHTML = `<div class="kunci-bisnis card">${icon('lock')}<h2>${habis ? 'Langganan berakhir' : 'Mulai berlangganan'}</h2>
      <p>${habis ? `Langganan "${esc(t.nama)}" berakhir ${new Date(t.plan_until).toLocaleDateString('id-ID', { day: 'numeric', month: 'long', year: 'numeric' })}. Perpanjang untuk membuka semua menu lagi. Data Anda tetap tersimpan.`
        : `Pilih paket (minimal 1 bulan) untuk mulai memakai Aventra Leads di "${esc(t.nama)}"${biaya ? `. Bisnis tambahan dikenai biaya aktivasi <b>Rp${biaya.toLocaleString('id-ID')}</b> sekali bayar` : ''}.`}</p>
      <a class="btn primary" href="#/pengaturan?tab=langganan">${icon('card')}${habis ? 'Perpanjang sekarang' : 'Pilih paket'}</a>
      ${state.tenants.length > 1 ? '<small class="muted">Ganti bisnis lewat pilihan bisnis di menu.</small>' : ''}</div>`;
    return;
  }
  el.innerHTML = '<div class="loading">Memuat…</div>';
  try {
    const mod = await page.load();
    if (my !== seq) return;
    el.innerHTML = '';
    await mod.render(el, { state, refresh: route });
  } catch (e) {
    el.innerHTML = `<div class="card"><b>Gagal memuat halaman</b><p class="muted">${esc(e.message)}</p></div>`;
  }
}

// ------------------------------------------------------------------ PANEL SUPER ADMIN (tanpa menu bisnis)
function modeSA() { return /^#\/sa(\/|$)/.test(location.hash); }
const SA_MENU = [
  { id: 'ringkasan', label: 'Ringkasan', icon: 'home' },
  { id: 'bisnis', label: 'Daftar Bisnis', pendek: 'Bisnis', icon: 'store' },
  { id: 'pengguna', label: 'Pengguna', icon: 'users' },
  { id: 'tagihan', label: 'Tagihan', icon: 'file' },
  { id: 'masukan', label: 'Usul & Bug', icon: 'spark' },
  { id: 'tutorial', label: 'Video Tutorial', icon: 'play' },
  { id: 'harga', label: 'Paket & Harga', icon: 'tag' },
  { id: 'promo', label: 'Kode Promo', icon: 'spark' },
  { id: 'bayar', label: 'Pembayaran Mayar', icon: 'card' },
  { id: 'bot', label: 'Bot Telegram', icon: 'send' },
  { id: 'email', label: 'Email (Gmail)', icon: 'mail' },
  { id: 'pixel', label: 'Pixel Landing', icon: 'target' },
  { id: 'umum', label: 'Pengaturan Umum', icon: 'gear' },
];
function renderSA() {
  const initial = (state.user?.email || '?').trim()[0].toUpperCase();
  warnaTema(true);
  root.innerHTML = `<div class="shell sa">
    <aside class="side" id="side">
      <div class="side-brand">
        <div class="brand-frame">${logo(LOGO_LIGHT, 'brand-logo')}<span class="brand-app sa">Super Admin</span></div>
      </div>
      <nav class="side-nav">${SA_MENU.map((m) => `<a href="#/sa/${m.id}" data-page="${m.id}"><i class="nav-ic">${icon(m.icon)}</i><span>${m.label}</span><em class="nav-go">${icon('chev')}</em></a>`).join('')}</nav>
      <div class="side-foot">
        <div class="me"><span class="avatar">${esc(initial)}</span><div><b>Super Admin</b><small>${esc(state.user?.email ?? '')}</small>
          <small class="me-role">v${APP_VERSION}${DEMO ? ' · DEMO' : ''}</small></div></div>
        ${state.tenants?.length ? `<a class="btn out block" href="#/ringkasan">${icon('store')}Buka aplikasi bisnis</a>` : ''}
        <button class="btn out block" id="logout">${icon('out')}Keluar</button>
      </div>
    </aside>
    <div class="scrim" id="scrim"></div>
    <div class="main">
      <header class="top">
        <button class="icon-btn only-m" id="menuBtn" aria-label="Menu">${icon('menu')}</button>
        <div class="top-title"><h1 id="pageTitle"></h1><small>Panel Super Admin · semua pengguna Aventra Leads</small></div>
        <div class="top-right"><div class="bell-box" id="bellBox"></div></div>
      </header>
      <main id="page" class="page"></main>
    </div>
    ${botnavHtml(SA_MENU.slice(0, 4), true)}
  </div>`;
  const side = $('#side'), scrim = $('#scrim');
  const toggle = (open) => { side.classList.toggle('open', open); scrim.classList.toggle('show', open); };
  $('#menuBtn').onclick = () => toggle(true);
  scrim.onclick = () => toggle(false);
  $$('.side-nav a').forEach((a) => a.addEventListener('click', () => toggle(false)));
  $('#logout').onclick = async () => { await api.signOut(); location.hash = ''; boot(); };
  $('#botLain').onclick = () => lainnyaSA();
  pasangLonceng($('#bellBox'), 'sa');
}
async function routeSA() {
  const id = location.hash.replace(/^#\/sa\/?/, '').split('?')[0];
  const m = SA_MENU.find((x) => x.id === id) || SA_MENU[0];
  $$('.side-nav a').forEach((a) => a.classList.toggle('active', a.dataset.page === m.id));
  tandaiBawah(m.id);
  $('#pageTitle').textContent = m.label;
  const el = $('#page'); const my = ++seq;
  el.innerHTML = '<div class="loading">Memuat…</div>';
  try {
    const mod = await import('./pages/superadmin.js');
    if (my !== seq) return;
    el.innerHTML = '';
    await mod.render(el, { state, sub: m.id });
  } catch (e) { el.innerHTML = `<div class="card"><b>Gagal memuat halaman</b><p class="muted">${esc(e.message)}</p></div>`; }
}

window.addEventListener('hashchange', route);
boot();
