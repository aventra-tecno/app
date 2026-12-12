// Aventra Leads · Super Admin (v1.25.0)
// Pengaturan untuk SEMUA pengguna: pembayaran Mayar, harga Pro, bot Telegram, masa uji coba, pengumuman,
// plus daftar bisnis, pengguna, dan tagihan. Semua aksi lewat RPC sa_* yang dicek is_superadmin() di database.
import { api } from '../api.js';
import { FUNCTIONS_URL } from '../config.js';
import { esc, num, rp, waktu, modal, toast, icon, copyText, $, $$ } from '../ui.js';

const tglPendek = (iso) => (iso ? new Date(iso).toLocaleDateString('id-ID', { day: 'numeric', month: 'short', year: 'numeric' }) : '-');
const sisaHari = (iso) => (iso ? Math.ceil((Date.parse(iso) - Date.now()) / 864e5) : null);
const lalu = (iso) => {
  if (!iso) return 'belum pernah';
  const m = Math.round((Date.now() - Date.parse(iso)) / 60000);
  return m < 60 ? `${Math.max(m, 0)} mnt lalu` : m < 1440 ? `${Math.round(m / 60)} jam lalu` : `${Math.round(m / 1440)} hari lalu`;
};

// dipanggil dari panel super admin (app.js · routeSA) dengan sub = bagian yang dibuka
export async function render(el, ctx) {
  if (!ctx.state.superadmin) { el.innerHTML = '<div class="card"><b>Khusus super admin</b></div>'; return; }
  const fn = { ringkasan, bisnis, pengguna, harga, bayar, bot, email, umum, tagihan }[ctx.sub] || ringkasan;
  el.innerHTML = '<div class="loading">Memuat…</div>';
  try { await fn(el, ctx); }
  catch (e) { el.innerHTML = `<div class="note bad"><div>${esc(e.message)}${/function|does not exist|relation/i.test(e.message) ? '. Jalankan update SQL terbaru dulu.' : ''}</div></div>`; }
}

// ---------------------------------------------------------------- Ringkasan
async function ringkasan(el) {
  const [r, rilis] = await Promise.all([api.sa('sa_ringkasan'), fetch('../gateway/versi.json?t=' + Date.now()).then((x) => (x.ok ? x.json() : null)).catch(() => null)]);
  const g = r.gateway || {};
  const hidup = g.last_seen && Date.now() - Date.parse(g.last_seen) < 120000;
  el.innerHTML = `
  <div class="kpis">
    <div class="kpi"><small>Bisnis terdaftar</small><b>${num(r.bisnis)}</b><span>${num(r.pengguna)} akun pengguna</span></div>
    <div class="kpi"><small>Pro berbayar</small><b>${num(r.pro)}</b><span>${num(r.uji_coba)} uji coba · ${num(r.gratis)} gratis</span></div>
    <div class="kpi"><small>Pendapatan bulan ini</small><b>${rp(r.pendapatan_bulan)}</b><span>total ${rp(r.pendapatan_total)}</span></div>
    <div class="kpi"><small>Chat masuk 7 hari</small><b>${num(r.chat_7hari)}</b><span>${num(r.nomor_wa)} nomor WA terhubung</span></div>
  </div>
  <div class="card mt">
    <h3>${icon('pulse')}Gateway WhatsApp</h3>
    <div class="sa-status">
      <div><span class="sync-dot ${hidup ? '' : 'err'}"></span><b>${hidup ? 'Online' : 'Offline'}</b><small>versi ${esc(g.versi || '-')} · detak ${lalu(g.last_seen)}</small></div>
      <div><span class="sync-dot ${!rilis || !g.versi || g.versi === rilis.versi ? '' : 'off'}"></span><b>${!rilis ? 'Versi terbaru tidak terbaca' : g.versi === rilis.versi ? 'Sudah versi terbaru' : `Versi baru v${esc(rilis.versi)} tersedia`}</b>
        <small>${rilis && g.versi !== rilis.versi ? 'gateway mengupdate sendiri dalam ≤ 30 menit, atau klik tombol di bawah' : 'gateway memeriksa update tiap 30 menit'}</small></div>
      <div><span class="sync-dot ${g.bot ? '' : 'off'}"></span><b>${g.bot ? '@' + esc(g.bot) : 'Bot Telegram belum aktif'}</b><small>${g.bot ? 'notifikasi Telegram berjalan' : 'isi token di menu Bot Telegram'}</small></div>
    </div>
    <div class="btn-row mt"><button class="btn" id="gwUp">${icon('download')}Update gateway sekarang</button>
      <small class="muted">Gateway mengunduh versi terbaru dari app.aventra.id, lalu menyala ulang sendiri (±10 detik, chat yang masuk selama itu tetap terbaca setelah menyala).</small></div>
    ${g.minta_update ? `<small class="muted">Permintaan update terakhir: ${lalu(g.minta_update)}</small>` : ''}
  </div>`;
  $('#gwUp', el).onclick = async () => {
    try { await api.sa('sa_minta_update_gateway'); toast('Permintaan dikirim. Gateway memeriksa dalam ±30 detik.'); }
    catch (e) { toast(/function|does not exist/i.test(e.message) ? 'Jalankan update-1.25.sql dulu' : e.message, 'err'); }
  };
}

// ---------------------------------------------------------------- Bisnis
async function bisnis(el) {
  const list = await api.sa('sa_bisnis');
  let q = '', f = '';
  const status = (b) => {
    if (b.perlu_aktivasi) return ['bad', 'Belum aktif'];
    const s = sisaHari(b.plan_until);
    if (b.aktif !== 'pro') return ['bad', b.plan === 'pro' ? 'Habis' : 'Gratis'];
    if (b.trial_mulai && !b.dibayar) return ['warn', `Uji coba · ${s} hr`];
    return ['ok', s == null ? 'Pro ∞' : `Pro · ${s} hr`];
  };
  const draw = () => {
    const rows = list.filter((b) => (!q || `${b.nama} ${b.prefix} ${b.owner_email}`.toLowerCase().includes(q))
      && (!f || (f === 'pro' && b.aktif === 'pro' && !(b.trial_mulai && !b.dibayar)) || (f === 'uji' && b.aktif === 'pro' && b.trial_mulai && !b.dibayar) || (f === 'free' && b.aktif !== 'pro')));
    el.innerHTML = `<div class="toolbar">
      <label class="search grow sa-search">${icon('search')}<input id="saQ" placeholder="Cari nama bisnis, awalan, atau email owner" value="${esc(q)}"></label>
      <select id="saF" class="mini"><option value="">Semua paket</option><option value="pro" ${f === 'pro' ? 'selected' : ''}>Pro berbayar</option><option value="uji" ${f === 'uji' ? 'selected' : ''}>Uji coba</option><option value="free" ${f === 'free' ? 'selected' : ''}>Gratis / habis</option></select>
    </div>
    <div class="card flush"><div class="tbl-wrap"><table class="tbl sa-tbl"><thead><tr><th>Bisnis</th><th>Owner</th><th>Paket</th><th class="r">Tim</th><th class="r">Nomor WA</th><th class="r">Klik 30h</th><th class="r">Chat 30h</th><th class="r">Dibayar</th><th>Daftar</th><th></th></tr></thead>
      <tbody>${rows.map((b) => { const [c, t] = status(b); return `<tr>
        <td data-l="Bisnis"><b>${esc(b.nama)}</b><small class="muted block">${esc(b.prefix)}</small></td>
        <td data-l="Owner">${esc(b.owner_email || '-')}</td>
        <td data-l="Paket"><span class="badge ${c}">${t}</span>${b.plan_until ? `<small class="muted block">s/d ${tglPendek(b.plan_until)}</small>` : ''}</td>
        <td class="r" data-l="Tim">${num(b.anggota)}</td>
        <td class="r" data-l="Nomor WA">${num(b.nomor_wa)}${b.batas_efektif ? `<small class="muted">/${num(b.batas_efektif)}</small>` : ''}<small class="muted block">${num(b.wa_terhubung)} terhubung</small></td>
        <td class="r" data-l="Klik 30h">${num(b.klik_30)}</td>
        <td class="r" data-l="Chat 30h">${num(b.chat_30)}</td>
        <td class="r" data-l="Dibayar">${b.dibayar ? rp(b.dibayar) : '<span class="muted">–</span>'}</td>
        <td data-l="Daftar">${tglPendek(b.created_at)}</td>
        <td><button class="btn sm" data-paket="${b.id}">${icon('edit')}Paket</button></td></tr>`; }).join('') || '<tr><td colspan="10" class="empty">Tidak ada bisnis yang cocok.</td></tr>'}</tbody></table></div></div>`;
    const qi = $('#saQ', el); qi.oninput = () => { q = qi.value.trim().toLowerCase(); const pos = qi.selectionStart; draw(); const n = $('#saQ', el); n.focus(); n.setSelectionRange(pos, pos); };
    $('#saF', el).onchange = (e) => { f = e.target.value; draw(); };
    $$('[data-paket]', el).forEach((btn) => (btn.onclick = () => ubahPaket(list.find((b) => b.id === btn.dataset.paket))));
  };
  const ubahPaket = (b) => {
    const dasar = b.plan_until && Date.parse(b.plan_until) > Date.now() ? new Date(b.plan_until) : new Date();
    const plus = (n) => { const d = new Date(dasar); d.setDate(d.getDate() + n); return d.toISOString().slice(0, 10); };
    const m = modal(`Paket · ${b.nama}`, `<form class="form" id="pf">
      <p class="muted small">Sekarang: <b>${status(b)[1]}</b>${b.plan_until ? ` (sampai ${tglPendek(b.plan_until)})` : ''}. Owner: ${esc(b.owner_email || '-')}</p>
      <div class="role-pick">
        <label class="role-opt"><input type="radio" name="plan" value="pro" ${b.plan === 'pro' ? 'checked' : ''}><span><b>Pro</b><small>Semua fitur</small></span></label>
        <label class="role-opt"><input type="radio" name="plan" value="free" ${b.plan !== 'pro' ? 'checked' : ''}><span><b>Gratis</b><small>Fitur Pro terkunci</small></span></label>
      </div>
      <div id="proBox">
        <div class="field-lbl">Tambah masa aktif dari ${b.plan_until && Date.parse(b.plan_until) > Date.now() ? 'tanggal berakhir' : 'hari ini'}</div>
        <div class="btn-row">${[[7, '+7 hari'], [30, '+1 bulan'], [90, '+3 bulan'], [365, '+1 tahun']].map(([n, l]) => `<button type="button" class="btn sm" data-plus="${plus(n)}">${l}</button>`).join('')}</div>
        <label>Aktif sampai<input type="date" name="sampai" value="${b.plan_until ? b.plan_until.slice(0, 10) : plus(30)}"></label>
        <label class="check"><input type="checkbox" name="selamanya" ${b.plan === 'pro' && !b.plan_until ? 'checked' : ''}><span>Tanpa batas waktu (mis. bisnis sendiri)</span></label>
      </div>
      <div class="field-lbl">Batas & aktivasi</div>
      <div class="row2"><label>Batas nomor WA khusus<input name="batas" type="number" min="0" max="200" value="${b.batas_wa ?? ''}" placeholder="ikut paket (${b.batas_efektif ?? '-'})"></label>
        <label>Biaya aktivasi (Rp)<input name="biaya" inputmode="numeric" value="${b.biaya_tambahan || 0}"></label></div>
      <small class="muted">Kosongkan batas = ikut aturan paket. 0 = tanpa batas.</small>
      <label class="check"><input type="checkbox" name="kunci" ${b.perlu_aktivasi ? 'checked' : ''}><span><b>Terkunci sampai bayar</b><small class="muted block">hilangkan centang untuk mengaktifkan bisnis tanpa pembayaran</small></span></label>
      <button class="btn primary block">Simpan</button></form>`);
    const fm = m.el.querySelector('#pf');
    const sync = () => { m.el.querySelector('#proBox').hidden = fm.plan.value !== 'pro'; fm.sampai.disabled = fm.selamanya.checked; };
    fm.onchange = sync; sync();
    m.el.querySelectorAll('[data-plus]').forEach((x) => (x.onclick = () => { fm.sampai.value = x.dataset.plus; fm.selamanya.checked = false; sync(); }));
    fm.onsubmit = async (e) => {
      e.preventDefault();
      const pro = fm.plan.value === 'pro';
      const sampai = pro && !fm.selamanya.checked ? new Date(fm.sampai.value + 'T23:59:59+07:00').toISOString() : null;
      if (pro && !fm.selamanya.checked && !fm.sampai.value) return toast('Isi tanggal aktif sampai', 'err');
      try {
        await api.sa('sa_atur_paket', { p_tenant: b.id, p_plan: fm.plan.value, p_sampai: sampai });
        const batas = fm.batas.value === '' ? null : Math.max(0, Number(fm.batas.value) || 0), biaya = Number(String(fm.biaya.value).replace(/\D/g, '')) || 0;
        await api.sa('sa_atur_bisnis', { p_tenant: b.id, p_batas_wa: batas, p_perlu_aktivasi: fm.kunci.checked, p_biaya: biaya });
        Object.assign(b, { plan: fm.plan.value, plan_until: sampai, aktif: pro && (!sampai || Date.parse(sampai) > Date.now()) ? 'pro' : 'free', batas_wa: batas, perlu_aktivasi: fm.kunci.checked, biaya_tambahan: biaya });
        if (batas !== null) b.batas_efektif = batas;
        m.close(); toast('Paket diperbarui'); draw();
      } catch (err) { toast(err.message, 'err'); }
    };
  };
  draw();
}

// ---------------------------------------------------------------- Pengguna
async function pengguna(el) {
  const list = await api.sa('sa_pengguna');
  let q = '';
  const draw = () => {
    const rows = list.filter((u) => !q || `${u.email} ${u.bisnis.map((b) => b.nama).join(' ')}`.toLowerCase().includes(q));
    el.innerHTML = `<div class="toolbar"><label class="search grow sa-search">${icon('search')}<input id="saQ" placeholder="Cari email atau nama bisnis" value="${esc(q)}"></label><span class="muted">${num(rows.length)} akun</span></div>
    <div class="card flush"><div class="tbl-wrap"><table class="tbl sa-tbl"><thead><tr><th>Email</th><th>Bisnis & peran</th><th>Daftar</th><th>Login terakhir</th><th>Status</th></tr></thead>
      <tbody>${rows.map((u) => `<tr>
        <td data-l="Email"><b>${esc(u.email)}</b>${u.superadmin ? ' <span class="badge info">super admin</span>' : ''}</td>
        <td data-l="Bisnis">${u.bisnis.map((b) => `<span class="mchip">${esc(b.nama)} · ${esc(b.role)}</span>`).join(' ') || '<span class="muted">belum punya bisnis</span>'}</td>
        <td data-l="Daftar">${tglPendek(u.dibuat)}</td>
        <td data-l="Login terakhir">${lalu(u.login_terakhir)}</td>
        <td data-l="Status">${u.terkonfirmasi ? '<span class="badge ok">Terkonfirmasi</span>' : `<button class="btn sm" data-konf="${u.id}">${icon('check')}Konfirmasi email</button>`}</td></tr>`).join('') || '<tr><td colspan="5" class="empty">Tidak ada akun yang cocok.</td></tr>'}</tbody></table></div></div>`;
    const qi = $('#saQ', el); qi.oninput = () => { q = qi.value.trim().toLowerCase(); const pos = qi.selectionStart; draw(); const n = $('#saQ', el); n.focus(); n.setSelectionRange(pos, pos); };
    $$('[data-konf]', el).forEach((b) => (b.onclick = async () => {
      try { await api.sa('sa_konfirmasi_email', { p_user: b.dataset.konf }); list.find((u) => u.id === b.dataset.konf).terkonfirmasi = true; toast('Email dikonfirmasi, pengguna sudah bisa login'); draw(); } catch (e) { toast(e.message, 'err'); }
    }));
  };
  draw();
}

// ---------------------------------------------------------------- Harga Pro
async function harga(el) {
  const list = await api.sa('sa_paket');
  el.innerHTML = `<div class="toolbar"><div class="grow muted">Harga yang tampil di tab <b>Langganan</b> semua bisnis.</div><button class="btn primary" id="hAdd">${icon('plus')}Paket baru</button></div>
  <div class="paket-grid">${list.map((p) => `<div class="paket-card ${p.aktif ? '' : 'off'}" data-k="${esc(p.kode)}">
    <b>${esc(p.nama)} ${p.aktif ? '' : '<span class="badge">nonaktif</span>'}</b><span class="harga">${rp(p.harga)}</span>
    <small>${num(p.hari)} hari · ${rp(Math.round(p.harga / Math.max(1, p.hari / 30)))}/bulan</small><small>${esc(p.catatan || '')}</small>
    <button class="btn sm" data-ubah="${esc(p.kode)}">${icon('edit')}Ubah</button></div>`).join('')}</div>`;
  const form = (p) => {
    const baru = !p; p = p || { kode: '', nama: '', harga: 0, hari: 30, catatan: '', urut: list.length + 1, aktif: true };
    const m = modal(baru ? 'Paket baru' : `Ubah ${p.nama}`, `<form class="form" id="hf">
      <div class="row2"><label>Kode<input name="kode" required pattern="[a-z0-9_]{2,30}" value="${esc(p.kode)}" ${baru ? '' : 'disabled'} placeholder="pro_6"></label>
        <label>Nama<input name="nama" required value="${esc(p.nama)}" placeholder="Pro 6 bulan"></label></div>
      <div class="row2"><label>Harga (Rp)<input name="harga" required inputmode="numeric" value="${p.harga}"></label>
        <label>Masa aktif (hari)<input name="hari" type="number" min="1" required value="${p.hari}"></label></div>
      <label>Keterangan singkat<input name="catatan" value="${esc(p.catatan || '')}" placeholder="Hemat ±10%"></label>
      <div class="row2"><label>Urutan<input name="urut" type="number" value="${p.urut ?? 0}"></label>
        <label class="check" style="align-self:end"><input type="checkbox" name="aktif" ${p.aktif ? 'checked' : ''}><span>Tampilkan ke pengguna</span></label></div>
      <p class="muted small">Mengubah harga tidak memengaruhi tagihan yang sudah dibuat.</p>
      <button class="btn primary block">Simpan</button></form>`);
    const f = m.el.querySelector('#hf');
    f.onsubmit = async (e) => {
      e.preventDefault();
      const h = Number(String(f.harga.value).replace(/\D/g, ''));
      if (h < 1000) return toast('Harga minimal Rp1.000', 'err');
      try {
        await api.sa('sa_simpan_paket', { p_kode: (f.kode.value || p.kode).trim(), p_nama: f.nama.value.trim(), p_harga: h, p_hari: Number(f.hari.value), p_catatan: f.catatan.value, p_urut: Number(f.urut.value) || 0, p_aktif: f.aktif.checked });
        m.close(); toast('Paket disimpan'); harga(el);
      } catch (err) { toast(err.message, 'err'); }
    };
  };
  $('#hAdd', el).onclick = () => form(null);
  $$('[data-ubah]', el).forEach((b) => (b.onclick = () => form(list.find((p) => p.kode === b.dataset.ubah))));
}

// ---------------------------------------------------------------- Pembayaran Mayar
async function bayar(el) {
  const [rah, set] = await Promise.all([api.sa('sa_status_rahasia'), api.appSetting()]);
  const R = Object.fromEntries(rah.map((r) => [r.kunci, r]));
  const mode = set.mayar_mode || 'production';
  const urlDasar = `${FUNCTIONS_URL}/langganan?token=`;
  const st = (r) => (r?.terisi ? `<span class="badge ok">Terisi ${esc(r.akhir || '')}</span> <small class="muted">${lalu(r.updated_at)}</small>` : '<span class="badge bad">Belum diisi</span>');
  el.innerHTML = `<div class="grid2 g-top">
    <form class="card form" id="mk">
      <h3>${icon('card')}Kunci API Mayar</h3>
      <p class="muted small">Dari dashboard Mayar › <b>Integration › API Key</b>. Kunci disimpan di database dan tidak pernah tampil lagi di aplikasi (hanya 4 huruf terakhir).</p>
      <div>${st(R.mayar_api_key)}</div>
      <label>Mode
        <select name="mode"><option value="production" ${mode === 'production' ? 'selected' : ''}>Production (web.mayar.id · uang asli)</option><option value="sandbox" ${mode === 'sandbox' ? 'selected' : ''}>Sandbox (web.mayar.io · uji coba)</option></select></label>
      <label>Kunci API baru<input name="key" type="password" autocomplete="off" placeholder="${R.mayar_api_key?.terisi ? 'kosongkan bila tidak diganti' : 'tempel kunci API Mayar'}"></label>
      <small class="muted">Kunci sandbox hanya berlaku di mode Sandbox, dan sebaliknya. Kalau tidak cocok, pembayaran gagal dengan pesan "401".</small>
      <button class="btn primary">Simpan</button>
    </form>
    <div class="card form">
      <h3>${icon('send')}Webhook Mayar</h3>
      <p class="muted small">Supaya Pro aktif otomatis setelah pelanggan bayar. Status pembayaran tetap dicek ulang ke Mayar, jadi webhook palsu tidak bisa mengaktifkan Pro.</p>
      <div>${st(R.mayar_webhook_token)}</div>
      <div id="whBox">${R.mayar_webhook_token?.terisi ? `<p class="muted small">Alamat webhook sudah dibuat. Alamat lengkap hanya tampil sekali saat dibuat. Lupa atau mau ganti? Buat ulang, lalu tempel alamat barunya di Mayar.</p>` : ''}</div>
      <form class="form" id="tf">
        <label>Teruskan webhook ke aplikasi lain (opsional) ${R.mayar_webhook_teruskan?.terisi ? `<span class="badge ok">Terisi ${esc(R.mayar_webhook_teruskan.akhir || '')}</span>` : ''}
          <input name="url" type="password" autocomplete="off" placeholder="${R.mayar_webhook_teruskan?.terisi ? 'kosongkan bila tidak diganti' : 'https://…supabase.co/functions/v1/tagihan?hook=…'}"></label>
        <small class="muted">Mayar hanya punya <b>satu</b> alamat webhook per akun. Kalau akun Mayar ini juga dipakai aplikasi lain (mis. Stok Gudang Sparepart), tempel alamat webhook aplikasi itu di sini. Pembayaran yang bukan milik Aventra Leads diteruskan ke sana.</small>
        <div class="btn-row"><button class="btn sm">Simpan alamat terusan</button>${R.mayar_webhook_teruskan?.terisi ? '<button type="button" class="btn sm danger-ghost" id="tfHapus">Hapus</button>' : ''}</div>
      </form>
      <button class="btn ${R.mayar_webhook_token?.terisi ? '' : 'primary'}" id="whBuat">${icon('sync')}${R.mayar_webhook_token?.terisi ? 'Buat ulang alamat webhook' : 'Buat alamat webhook'}</button>
      <ol class="small sa-ol">
        <li>Buka dashboard Mayar (${mode === 'sandbox' ? 'web.mayar.io' : 'web.mayar.id'}) › <b>Integration › Webhook</b>.</li>
        <li>Tempel alamat webhook dari tombol di atas, pilih event <b>payment.received</b>, simpan.</li>
        <li>Pastikan Edge Function <b>langganan</b> sudah di-deploy dengan <b>Verify JWT OFF</b>.</li>
      </ol>
    </div>
  </div>`;
  $('#mk', el).onsubmit = async (e) => {
    e.preventDefault();
    const f = e.target;
    try {
      await api.sa('sa_simpan_setting', { p_kunci: 'mayar_mode', p_nilai: f.mode.value });
      if (f.key.value.trim()) await api.sa('sa_simpan_rahasia', { p_kunci: 'mayar_api_key', p_nilai: f.key.value.trim() });
      toast('Pengaturan Mayar disimpan'); bayar(el);
    } catch (err) { toast(err.message, 'err'); }
  };
  $('#tf', el).onsubmit = async (e) => {
    e.preventDefault();
    const v = e.target.url.value.trim();
    if (!/^https:\/\/\S+$/.test(v)) return toast('Isi alamat lengkap yang diawali https://', 'err');
    try { await api.sa('sa_simpan_rahasia', { p_kunci: 'mayar_webhook_teruskan', p_nilai: v }); toast('Alamat terusan disimpan'); bayar(el); }
    catch (err) { toast(/check constraint/i.test(err.message) ? 'Jalankan update-1.26.sql dulu' : err.message, 'err'); }
  };
  const th = $('#tfHapus', el);
  if (th) th.onclick = async () => { if (!confirm('Hapus alamat terusan?')) return; try { await api.sa('sa_simpan_rahasia', { p_kunci: 'mayar_webhook_teruskan', p_nilai: '' }); bayar(el); } catch (err) { toast(err.message, 'err'); } };
  $('#whBuat', el).onclick = async () => {
    if (R.mayar_webhook_token?.terisi && !confirm('Buat alamat baru? Alamat lama di Mayar langsung tidak berlaku, jadi harus diganti di Mayar juga.')) return;
    try {
      const t = await api.sa('sa_buat_token_webhook');
      const url = urlDasar + t;
      $('#whBox', el).innerHTML = `<div class="note warn"><div><b>Salin sekarang.</b> Alamat ini hanya tampil sekali.</div></div>
        <div class="codebox"><pre>${esc(url)}</pre><button class="btn sm" id="whSalin">${icon('copy')}Salin</button></div>`;
      $('#whSalin', el).onclick = () => copyText(url);
      $('#whBuat', el).remove();
    } catch (err) { toast(err.message, 'err'); }
  };
}

// ---------------------------------------------------------------- Bot Telegram
async function bot(el) {
  const [rah, ring, saTg, set] = await Promise.all([api.sa('sa_status_rahasia'), api.sa('sa_ringkasan'),
    api.sa('sa_telegram_daftar').catch(() => null), api.appSetting()]);
  const R = rah.find((r) => r.kunci === 'telegram_bot_token');
  const g = ring.gateway || {};
  el.innerHTML = `<div class="grid2 g-top">
    <form class="card form" id="bf">
      <h3>${icon('send')}Bot Telegram untuk notifikasi</h3>
      <p class="muted small">Satu bot dipakai semua bisnis. Gateway membaca token ini tiap 1 menit, jadi tidak perlu restart.</p>
      <div>${R?.terisi ? `<span class="badge ok">Token terisi ${esc(R.akhir || '')}</span>` : '<span class="badge bad">Token belum diisi</span>'}
        ${g.bot ? ` · aktif sebagai <a href="https://t.me/${esc(g.bot)}" target="_blank" rel="noopener"><b>@${esc(g.bot)}</b></a>` : R?.terisi ? ' · <span class="muted">menunggu gateway (maks. 1 menit; pastikan gateway v1.5.1)</span>' : ''}</div>
      <label>Token bot baru<input name="token" type="password" autocomplete="off" placeholder="123456789:AA…"></label>
      <div class="btn-row"><button class="btn primary">Simpan token</button>${R?.terisi ? '<button type="button" class="btn danger-ghost" id="bHapus">Hapus token</button>' : ''}</div>
    </form>
    <div class="card help">
      <h3>Cara membuat bot</h3>
      <ol>
        <li>Di Telegram, buka <b>@BotFather</b> → kirim <code>/newbot</code>.</li>
        <li>Beri nama (mis. <i>Aventra Notifikasi</i>) dan username berakhiran <code>bot</code>.</li>
        <li>Salin token yang diberikan, tempel di kiri, lalu simpan.</li>
        <li>Opsional: <code>/setuserpic</code> untuk logo dan <code>/setdescription</code> untuk keterangan bot.</li>
      </ol>
      <p class="muted small">Setelah aktif, setiap owner menghubungkan Telegram-nya sendiri dari Pengaturan › Notifikasi.</p>
    </div>
  </div>
  <div class="card mt" id="saTg"></div>`;
  telegramSA($('#saTg', el), g.bot, saTg, set.sa_notif);
  $('#bf', el).onsubmit = async (e) => {
    e.preventDefault();
    const v = e.target.token.value.trim();
    if (!/^\d{5,}:[\w-]{20,}$/.test(v)) return toast('Format token tidak sesuai (contoh 123456789:AAE…)', 'err');
    try { await api.sa('sa_simpan_rahasia', { p_kunci: 'telegram_bot_token', p_nilai: v }); toast('Token disimpan. Bot aktif dalam ±1 menit.'); bot(el); } catch (err) { toast(err.message, 'err'); }
  };
  const h = $('#bHapus', el);
  if (h) h.onclick = async () => { if (!confirm('Hapus token? Notifikasi Telegram semua bisnis berhenti.')) return; try { await api.sa('sa_simpan_rahasia', { p_kunci: 'telegram_bot_token', p_nilai: '' }); bot(el); } catch (err) { toast(err.message, 'err'); } };
}

// Telegram untuk super admin sendiri: gateway mati, nomor terputus, order & pembayaran, bisnis baru
const SA_JENIS = [['gateway', 'Gateway WhatsApp mati / menyala lagi', 'Dicek dari Supabase tiap 5 menit, jadi tetap terkirim walau VPS mati'],
  ['putus', 'Nomor WA bisnis mana pun terputus / tersambung lagi', 'Perangkat dikeluarkan dari HP CS atau sesi error'],
  ['order', 'Order baru (tagihan dibuat)', 'Pengguna menekan Bayar sekarang di tab Langganan'],
  ['bayar', 'Pembayaran masuk', 'Tagihan lunas lewat Mayar'],
  ['daftar', 'Bisnis baru daftar', 'Termasuk email pemiliknya']];
async function telegramSA(box, botName, daftar, cfg) {
  if (!daftar) { box.innerHTML = '<div class="note warn"><div>Jalankan <b>update-1.27.sql</b> dulu untuk notifikasi Telegram super admin.</div></div>'; return; }
  const on = { gateway: true, putus: true, order: true, bayar: true, daftar: true, ...(cfg || {}) };
  const kode = await api.sa('sa_kode_telegram', { p_baru: false });
  box.innerHTML = `<h3>${icon('shield')}Telegram Super Admin</h3>
    <div class="grid2 g-top">
      <div class="stack">
        ${!botName ? '<div class="note warn"><div>Isi token bot di atas dan pastikan gateway v1.7.0 berjalan, lalu muat ulang halaman ini.</div></div>' : `
        <div class="tg-step"><span class="num">1</span><div class="grow"><b>Kode super admin</b>
          <div class="kode-box mt-s"><code>${esc(kode)}</code><button class="btn sm" data-copy="/start ${esc(kode)}">${icon('copy')}Salin</button><button class="btn sm" id="saKodeBaru">${icon('sync')}Ganti</button></div>
          <small class="muted">Kode ini rahasia: siapa pun yang memakainya ikut menerima notifikasi super admin.</small></div></div>
        <div class="tg-step mt"><span class="num">2</span><div class="grow"><b>Hubungkan</b>
          <div class="btn-row mt-s"><a class="btn tg" href="https://t.me/${esc(botName)}?start=${esc(kode)}" target="_blank" rel="noopener">${icon('send')}Hubungkan Telegram saya</a>
          <a class="btn" href="https://t.me/${esc(botName)}?startgroup=${esc(kode)}" target="_blank" rel="noopener">${icon('team')}Ke grup</a></div>
          <small class="muted">Tekan Start di Telegram, tunggu balasan "✅ Terhubung ke Super Admin", lalu <a href="#" id="saMuat">muat ulang daftar</a>.</small></div></div>`}
        <div class="tg-list mt">${daftar.map((x) => `<div class="tg-row ${x.aktif ? '' : 'off'}" data-chat="${esc(x.chat_id)}">
          <label class="switch"><input type="checkbox" data-a="aktif" ${x.aktif ? 'checked' : ''}><span></span></label>
          <div class="grow"><b>${esc(x.nama || x.chat_id)}</b><small>${String(x.chat_id).startsWith('-') ? 'Grup' : 'Pribadi'} · sejak ${tglPendek(x.created_at)}</small></div>
          <button class="btn sm danger-ghost" data-a="hapus">${icon('trash')}</button></div>`).join('') || '<p class="muted small">Belum ada Telegram super admin yang terhubung.</p>'}</div>
      </div>
      <form class="form" id="saJenis">
        <div class="field-lbl">Kirim ke Telegram super admin saat…</div>
        ${SA_JENIS.map(([k, l, d]) => `<label class="check"><input type="checkbox" name="${k}" ${on[k] ? 'checked' : ''}><span><b>${l}</b><small class="muted block">${d}</small></span></label>`).join('')}
        <small class="muted">Semua kejadian tetap tercatat di lonceng 🔔 pojok kanan atas, walau tidak dikirim ke Telegram.</small>
        <button class="btn primary">Simpan</button>
      </form>
    </div>`;
  box.querySelectorAll('[data-copy]').forEach((b) => (b.onclick = () => copyText(b.dataset.copy)));
  const segar = async () => telegramSA(box, botName, await api.sa('sa_telegram_daftar'), cfg);
  const kb = box.querySelector('#saKodeBaru');
  if (kb) kb.onclick = async () => { if (!confirm('Ganti kode? Telegram yang sudah terhubung tetap menerima notifikasi.')) return; try { await api.sa('sa_kode_telegram', { p_baru: true }); segar(); } catch (e) { toast(e.message, 'err'); } };
  const mu = box.querySelector('#saMuat'); if (mu) mu.onclick = (e) => { e.preventDefault(); segar(); };
  box.querySelectorAll('.tg-row').forEach((r) => {
    r.querySelector('[data-a=aktif]').onchange = async (e) => { try { await api.sa('sa_telegram_atur', { p_chat: r.dataset.chat, p_aktif: e.target.checked, p_hapus: false }); r.classList.toggle('off', !e.target.checked); } catch (err) { toast(err.message, 'err'); } };
    r.querySelector('[data-a=hapus]').onclick = async () => { if (!confirm('Hapus Telegram ini dari notifikasi super admin?')) return; try { await api.sa('sa_telegram_atur', { p_chat: r.dataset.chat, p_aktif: false, p_hapus: true }); segar(); } catch (err) { toast(err.message, 'err'); } };
  });
  box.querySelector('#saJenis').onsubmit = async (e) => {
    e.preventDefault();
    const f = e.target; cfg = Object.fromEntries(SA_JENIS.map(([k]) => [k, f[k].checked]));
    try { await api.sa('sa_simpan_setting', { p_kunci: 'sa_notif', p_nilai: cfg }); toast('Tersimpan'); } catch (err) { toast(err.message, 'err'); }
  };
}

// ---------------------------------------------------------------- Email (Gmail SMTP)
const TPL_RESET = `<h2>Buat password baru</h2>
<p>Halo, ada permintaan membuat password baru untuk akun Aventra Leads Anda.</p>
<p><a href="{{ .ConfirmationURL }}" style="display:inline-block;background:#25D366;color:#063B2C;font-weight:bold;padding:12px 22px;border-radius:12px;text-decoration:none">Buat password baru</a></p>
<p>Abaikan email ini kalau Anda tidak memintanya. Link berlaku 1 jam.</p>`;
const TPL_DAFTAR = `<h2>Konfirmasi email Anda</h2>
<p>Terima kasih sudah mendaftar di Aventra Leads. Klik tombol di bawah untuk mengaktifkan akun.</p>
<p><a href="{{ .ConfirmationURL }}" style="display:inline-block;background:#25D366;color:#063B2C;font-weight:bold;padding:12px 22px;border-radius:12px;text-decoration:none">Aktifkan akun</a></p>`;
async function email(el, ctx) {
  const [rah, set] = await Promise.all([api.sa('sa_status_rahasia'), api.appSetting()]);
  const R = Object.fromEntries(rah.map((r) => [r.kunci, r]));
  if (!('smtp_user' in R)) { el.innerHTML = '<div class="note warn"><div>Jalankan <b>update-1.28.sql</b> dulu.</div></div>'; return; }
  const cfg = { nama: 'Aventra Leads', tagihan: true, lunas: true, salin_admin: true, ...(set.email_cfg || {}) };
  const salin = (label, v) => `<div class="sa-copy"><small>${label}</small><code>${esc(v)}</code><button type="button" class="btn sm" data-copy="${esc(v)}">${icon('copy')}</button></div>`;
  el.innerHTML = `<div class="grid2 g-top">
    <form class="card form" id="ef">
      <h3>${icon('mail')}Gmail pengirim</h3>
      <p class="muted small">Dipakai untuk email <b>tagihan</b> dan <b>bukti bayar</b> ke pemilik bisnis. Batas Gmail biasa ±500 email/hari.</p>
      <label>Alamat Gmail<input name="user" type="email" value="${esc(R.smtp_user?.akhir || '')}" placeholder="aventra.leads@gmail.com"></label>
      <label>Sandi aplikasi (App Password) ${R.smtp_pass?.terisi ? `<span class="badge ok">Terisi ${esc(R.smtp_pass.akhir || '')}</span>` : '<span class="badge bad">Belum diisi</span>'}
        <input name="pass" type="password" autocomplete="off" placeholder="${R.smtp_pass?.terisi ? 'kosongkan bila tidak diganti' : '16 huruf, mis. abcd efgh ijkl mnop'}"></label>
      <label>Nama pengirim<input name="nama" value="${esc(cfg.nama)}"></label>
      <div class="field-lbl">Kirim email saat…</div>
      <label class="check"><input type="checkbox" name="tagihan" ${cfg.tagihan ? 'checked' : ''}><span><b>Tagihan dibuat</b><small class="muted block">berisi tombol Bayar sekarang (link Mayar)</small></span></label>
      <label class="check"><input type="checkbox" name="lunas" ${cfg.lunas ? 'checked' : ''}><span><b>Pembayaran diterima</b><small class="muted block">bukti bayar + tanggal Pro aktif sampai</small></span></label>
      <label class="check"><input type="checkbox" name="salin_admin" ${cfg.salin_admin ? 'checked' : ''}><span>Kirim salinan (BCC) ke Gmail pengirim</span></label>
      <div class="btn-row"><button class="btn primary">Simpan</button><button type="button" class="btn" id="eTes">${icon('send')}Kirim email tes</button></div>
      <small class="muted">Email tes dikirim ke ${esc(ctx.state.user?.email || 'email Anda')}. Edge Function <b>langganan</b> versi terbaru harus sudah di-deploy.</small>
    </form>
    <div class="card help">
      <h3>Cara membuat App Password Gmail</h3>
      <ol>
        <li>Login Gmail pengirim → buka <b>myaccount.google.com/security</b>.</li>
        <li>Aktifkan <b>Verifikasi 2 Langkah</b> (wajib).</li>
        <li>Buka <b>myaccount.google.com/apppasswords</b> → beri nama "Aventra" → <b>Buat</b>.</li>
        <li>Salin 16 huruf yang muncul, tempel di kolom Sandi aplikasi. Jangan pakai password Gmail biasa.</li>
      </ol>
    </div>
  </div>
  <div class="card mt help">
    <h3>${icon('lock')}Email lupa password & konfirmasi daftar</h3>
    <p class="muted small">Email ini dikirim langsung oleh Supabase (bukan dari aplikasi), jadi Gmail yang sama dipasang sekali di dashboard Supabase. Tanpa ini, Supabase hanya mengirim beberapa email per jam dan sering tidak sampai.</p>
    <ol>
      <li>Supabase → <b>Authentication → Emails → SMTP Settings</b> → nyalakan <b>Enable custom SMTP</b>, isi:
        <div class="sa-copies">${salin('Sender email', R.smtp_user?.akhir || 'alamat Gmail di atas')}${salin('Sender name', cfg.nama)}${salin('Host', 'smtp.gmail.com')}${salin('Port', '465')}${salin('Username', R.smtp_user?.akhir || 'alamat Gmail di atas')}</div>
        Password = App Password yang sama → <b>Save</b>.</li>
      <li><b>Authentication → URL Configuration</b>: Site URL <code>https://app.aventra.id/app/ld/</code>, dan tambahkan di Redirect URLs:
        <div class="sa-copies">${salin('Redirect URL', 'https://app.aventra.id/app/ld/**')}</div></li>
      <li><b>Authentication → Emails → Templates</b> (opsional, agar berbahasa Indonesia):
        <div class="sa-copies">${salin('Reset Password · Subject', 'Buat password baru Aventra Leads')}${salin('Confirm signup · Subject', 'Aktifkan akun Aventra Leads')}</div>
        <div class="btn-row mt-s"><button type="button" class="btn sm" data-copy="${esc(TPL_RESET)}">${icon('copy')}Salin isi template Reset Password</button><button type="button" class="btn sm" data-copy="${esc(TPL_DAFTAR)}">${icon('copy')}Salin isi template Confirm signup</button></div></li>
      <li>Coba: logout → <b>Lupa password?</b> → masukkan email → cek kotak masuk (juga folder Spam).</li>
    </ol>
  </div>`;
  el.querySelectorAll('[data-copy]').forEach((b) => (b.onclick = () => copyText(b.dataset.copy)));
  $('#ef', el).onsubmit = async (e) => {
    e.preventDefault();
    const f = e.target;
    const user = f.user.value.trim().toLowerCase(), pass = f.pass.value.replace(/\s+/g, '');
    if (user && !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(user)) return toast('Alamat Gmail tidak valid', 'err');
    if (pass && pass.length !== 16) return toast('App Password Gmail berisi 16 huruf', 'err');
    try {
      if (user !== (R.smtp_user?.akhir || '')) await api.sa('sa_simpan_rahasia', { p_kunci: 'smtp_user', p_nilai: user });
      if (pass) await api.sa('sa_simpan_rahasia', { p_kunci: 'smtp_pass', p_nilai: pass });
      await api.sa('sa_simpan_setting', { p_kunci: 'email_cfg', p_nilai: { nama: f.nama.value.trim() || 'Aventra Leads', tagihan: f.tagihan.checked, lunas: f.lunas.checked, salin_admin: f.salin_admin.checked } });
      toast('Pengaturan email disimpan'); email(el, ctx);
    } catch (err) { toast(err.message, 'err'); }
  };
  $('#eTes', el).onclick = async (e) => {
    const b = e.currentTarget; b.disabled = true; b.textContent = 'Mengirim…';
    try { await api.langganan({ aksi: 'tes_email' }); toast(`Email tes terkirim ke ${ctx.state.user?.email}. Cek kotak masuk / Spam.`); }
    catch (err) { toast(/Username and Password not accepted|535/i.test(err.message) ? 'Gmail menolak: periksa alamat & App Password (bukan password biasa)' : err.message, 'err'); }
    finally { b.disabled = false; b.innerHTML = `${icon('send')}Kirim email tes`; }
  };
}

// ---------------------------------------------------------------- Umum
async function umum(el, ctx) {
  const [set, admin] = await Promise.all([api.appSetting(), api.sa('sa_daftar_superadmin')]);
  const nd = { pantau: true, putus: true, lambat_menit: 0, ...(set.notif_default || {}) };
  const ab = { tambahan_wajib_bayar: true, biaya_tambahan: 0, batas_wa_free: 1, batas_wa_pro: 3, ...(set.aturan_bisnis || {}) };
  el.innerHTML = `<div class="grid2 g-top">
    <form class="card form" id="uf">
      <h3>${icon('gear')}Pengaturan semua bisnis</h3>
      <label>Masa uji coba Pro untuk bisnis baru<span class="inline-num"><input name="trial" type="number" min="0" max="90" value="${esc(set.trial_hari ?? 14)}"> hari</span></label>
      <small class="muted">0 = tanpa uji coba. Satu pemilik hanya dapat uji coba sekali.</small>
      <label>Alamat aplikasi (kembali setelah bayar)<input name="app" value="${esc(set.app_url || 'https://app.aventra.id/app/ld/')}"></label>
      <div class="field-lbl">Notifikasi bawaan bisnis baru</div>
      <label class="check"><input type="checkbox" name="putus" ${nd.putus ? 'checked' : ''}><span>Nomor WA terputus</span></label>
      <label class="check"><input type="checkbox" name="pantau" ${nd.pantau ? 'checked' : ''}><span>Temuan Pantau Chat</span></label>
      <label>Chat belum dibalas<select name="lambat">${[[0, 'Mati'], [15, '15 menit'], [30, '30 menit'], [60, '1 jam']].map(([v, l]) => `<option value="${v}" ${Number(nd.lambat_menit) === v ? 'selected' : ''}>${l}</option>`).join('')}</select></label>
      <div class="field-lbl">Bisnis tambahan (bisnis ke-2 dst milik owner yang sama)</div>
      <label class="check"><input type="checkbox" name="wajib" ${ab.tambahan_wajib_bayar ? 'checked' : ''}><span><b>Wajib berlangganan dulu</b><small class="muted block">bisnis baru terkunci sampai paket Pro dibayar (tanpa uji coba)</small></span></label>
      <label>Biaya aktivasi bisnis tambahan (Rp, sekali bayar)<input name="biaya" inputmode="numeric" value="${esc(ab.biaya_tambahan || 0)}" placeholder="0 = tanpa biaya"></label>
      <div class="field-lbl">Batas nomor WA CS per bisnis</div>
      <div class="row2"><label>Paket Gratis<input name="wa_free" type="number" min="0" max="200" value="${esc(ab.batas_wa_free)}"></label>
        <label>Paket Pro / uji coba<input name="wa_pro" type="number" min="0" max="200" value="${esc(ab.batas_wa_pro)}"></label></div>
      <small class="muted">0 = tanpa batas. Bisa diubah khusus per bisnis di menu Daftar Bisnis › Paket. Nomor yang sudah ada tidak dihapus.</small>
      <label>Pengumuman untuk semua pengguna<textarea name="umum" rows="3" placeholder="mis. Pemeliharaan server Minggu 02.00–03.00 WIB">${esc(set.pengumuman || '')}</textarea></label>
      <small class="muted">Tampil sebagai bilah kuning di atas setiap halaman. Kosongkan untuk menyembunyikan.</small>
      <button class="btn primary">Simpan</button>
    </form>
    <div class="card form">
      <h3>${icon('lock')}Super admin</h3>
      <div class="tg-list">${admin.map((e) => `<div class="tg-row"><div class="grow"><b>${esc(e)}</b>${e === ctx.state.user?.email ? '<small>Anda</small>' : ''}</div>
        ${e === ctx.state.user?.email ? '' : `<button class="btn sm danger-ghost" data-del="${esc(e)}">${icon('trash')}</button>`}</div>`).join('')}</div>
      <form class="row2" id="af"><input name="email" type="email" required placeholder="email@contoh.com"><button class="btn">${icon('plus')}Tambah</button></form>
      <small class="muted">Super admin bisa melihat semua bisnis dan mengubah pengaturan ini. Tambahkan hanya orang yang dipercaya.</small>
    </div>
  </div>`;
  $('#uf', el).onsubmit = async (e) => {
    e.preventDefault();
    const f = e.target;
    try {
      await api.sa('sa_simpan_setting', { p_kunci: 'trial_hari', p_nilai: Math.max(0, Math.min(90, Number(f.trial.value) || 0)) });
      await api.sa('sa_simpan_setting', { p_kunci: 'app_url', p_nilai: f.app.value.trim() });
      await api.sa('sa_simpan_setting', { p_kunci: 'notif_default', p_nilai: { putus: f.putus.checked, pantau: f.pantau.checked, lambat_menit: Number(f.lambat.value) } });
      await api.sa('sa_simpan_setting', { p_kunci: 'pengumuman', p_nilai: f.umum.value.trim() });
      await api.sa('sa_simpan_setting', { p_kunci: 'aturan_bisnis', p_nilai: { tambahan_wajib_bayar: f.wajib.checked, biaya_tambahan: Number(String(f.biaya.value).replace(/\D/g, '')) || 0,
        batas_wa_free: Math.max(0, Number(f.wa_free.value) || 0), batas_wa_pro: Math.max(0, Number(f.wa_pro.value) || 0) } });
      toast('Tersimpan');
    } catch (err) { toast(err.message, 'err'); }
  };
  $('#af', el).onsubmit = async (e) => {
    e.preventDefault();
    try { await api.sa('sa_atur_superadmin', { p_email: e.target.email.value.trim(), p_tambah: true }); umum(el, ctx); } catch (err) { toast(err.message, 'err'); }
  };
  $$('[data-del]', el).forEach((b) => (b.onclick = async () => {
    if (!confirm(`Hapus ${b.dataset.del} dari super admin?`)) return;
    try { await api.sa('sa_atur_superadmin', { p_email: b.dataset.del, p_tambah: false }); umum(el, ctx); } catch (err) { toast(err.message, 'err'); }
  }));
}

// ---------------------------------------------------------------- Tagihan
async function tagihan(el) {
  const list = await api.sa('sa_tagihan', { p_limit: 200 });
  const S = { menunggu: ['warn', 'Menunggu'], lunas: ['ok', 'Lunas'], batal: ['', 'Batal'] };
  el.innerHTML = `<div class="card flush"><div class="tbl-wrap"><table class="tbl sa-tbl"><thead><tr><th>Tanggal</th><th>Bisnis</th><th>Paket</th><th class="r">Jumlah</th><th>Status</th><th>Lunas</th><th>ID Mayar</th></tr></thead>
    <tbody>${list.map((g) => `<tr><td data-l="Tanggal">${waktu(g.created_at)}</td><td data-l="Bisnis"><b>${esc(g.bisnis)}</b></td><td data-l="Paket">${esc(g.paket)}</td>
      <td class="r" data-l="Jumlah">${rp(g.harga)}</td><td data-l="Status"><span class="badge ${S[g.status]?.[0] || ''}">${S[g.status]?.[1] || g.status}</span></td>
      <td data-l="Lunas">${g.lunas_at ? waktu(g.lunas_at) : '-'}</td><td data-l="ID Mayar"><code class="small">${esc((g.mayar_id || '-').slice(0, 8))}</code></td></tr>`).join('') || '<tr><td colspan="7" class="empty">Belum ada tagihan.</td></tr>'}</tbody></table></div></div>`;
}
