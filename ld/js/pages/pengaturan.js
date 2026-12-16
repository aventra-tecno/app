// Aventra Leads · Pengaturan
import { api } from '../api.js';
import { FUNCTIONS_URL, SCRIPT_URL } from '../config.js';
import { esc, num, waktu, jam, modal, toast, icon, copyText, metaDates, isPro, kunciPro, $, $$ } from '../ui.js';
import { loadTenantData, terkunci } from '../app.js';
import { lacak, cookieMeta } from '../pixel.js';
import { tombolBantuan, bukaTutorial, bukaVideo } from '../tutorial.js';
import { KATA, bukaKuisBidang, ringkasBidang } from '../bidang.js';

let tab = 'bisnis';
// v1.36.0: tab diringkas jadi 6, isi tab lama jadi bagian di dalamnya
const TABS = { bisnis: 'Bisnis', wa: 'WhatsApp', meta: 'Meta & Pixel', pasang: 'Landing Page', pantau: 'Pantau & Closing', langganan: 'Langganan' };
const ALIAS = { notif: 'bisnis', wagw: 'wa', ext: 'wa', pixel: 'meta', tes: 'pasang', api: 'pasang' };
const BAGIAN = {
  bisnis: [['bisnis', 'Profil bisnis', () => bisnis], ['notif', 'Notifikasi', () => notifTab]],
  wa: [['wa', '', () => wa], ['ext', 'Ekstensi WhatsApp Web (cadangan)', () => extTab]],
  meta: [['pixel', 'Pixel & Conversions API', () => pixel], ['meta', 'Data iklan Meta Ads', () => metaAds]],
  pasang: [['pasang', 'Pasang di landing page', () => pasang], ['tes', 'Tes pemasangan', () => tes], ['api', 'API untuk ERP', () => apiTab, (st) => st.superadmin || !st.fitur || st.fitur.api]],
  pantau: [['pantau', '', () => pantauTab]],
  langganan: [['langganan', '', () => langgananTab]],
};

export async function render(el, ctx) {
  let tuju = null;
  const set = (k) => { if (!k) return; if (ALIAS[k]) { tuju = k; k = ALIAS[k]; } if (TABS[k]) tab = k; };
  try { const lompat = sessionStorage.getItem('ld_set_tab'); if (lompat) { set(lompat); sessionStorage.removeItem('ld_set_tab'); } } catch { /* abaikan */ }
  const q = new URLSearchParams(location.hash.split('?')[1] || '');
  set(q.get('tab'));
  if (terkunci()) { tab = 'langganan'; tuju = null; }   // belum berlangganan / habis: hanya Langganan
  const tabs = terkunci() ? { langganan: TABS.langganan } : TABS;
  el.innerHTML = `<div class="tabs">${Object.entries(tabs).map(([k, v]) => `<button data-t="${k}" class="${k === tab ? 'on' : ''}">${v}</button>`).join('')}</div><div id="tabBody"></div>`;
  $('.tabs', el).onclick = (e) => {
    const b = e.target.closest('[data-t]'); if (!b) return;
    tab = b.dataset.t; tuju = null; clearInterval(tesTimer); clearInterval(gwTimer); $$('.tabs button', el).forEach((x) => x.classList.toggle('on', x === b)); draw();
  };
  const body = $('#tabBody', el);
  render.setDimuat = false;   // link video terbaru dimuat sekali tiap halaman Pengaturan dibuka
  const draw = async () => {
    const list = BAGIAN[tab].filter((x) => !x[3] || x[3](ctx.state));
    if (!render.setDimuat) { render.setDimuat = true; ctx.state.setting = await api.appSetting().catch(() => ctx.state.setting) || ctx.state.setting; }
    const vids = ctx.state.setting?.tutorial_video || {};
    body.innerHTML = list.map(([k, judul]) => `<section class="set-bag" id="bag-${k}"><div class="set-head">${judul && list.length > 1 ? `<h2 class="set-judul">${judul}</h2>` : '<span></span>'}${tombolBantuan(k, vids[k])}</div><div class="set-isi"></div></section>`).join('');
    body.onclick = (e) => {
      const t = e.target.closest('[data-tut]'); if (t) return bukaTutorial(t.dataset.tut, vids[t.dataset.tut]);
      const v = e.target.closest('[data-vid]'); if (v) bukaVideo(vids[v.dataset.vid], 'Video tutorial');
    };
    await Promise.all(list.map(([k, , fn]) => Promise.resolve(fn()(body.querySelector(`#bag-${k} > .set-isi`), ctx)).catch((e) => toast(e.message, 'err'))));
    if (tuju) { const t = body.querySelector(`#bag-${tuju}`); tuju = null; if (t) t.scrollIntoView({ behavior: 'smooth', block: 'start' }); }
  };
  draw();
}

const codeBox = (txt) => `<div class="codebox"><pre>${esc(txt)}</pre><button class="btn sm" data-copy="${esc(txt)}">${icon('copy')}Salin</button></div>`;
// cermin aturan golongan di database (wa_kunjungan_proses) untuk kotak "Coba aturan"
const rapi = (x) => String(x || '').replace(/[*_~`]/g, '').replace(/\s+/g, ' ').toLowerCase();
const kena = (teks, daftar) => daftar.find((k) => k.trim() && rapi(teks).includes(rapi(k.trim())));
// cermin ada_tanggal() di database (v1.39): 9/12, 2026-12-09, 9 Des, Des 9, des26, Desember 2026 …
const BLN = '(jan|januari|january|feb|februari|february|mar|maret|march|apr|april|mei|may|jun|juni|june|jul|juli|july|agu|agt|ags|agus|agustus|aug|august|sep|sept|september|okt|oct|oktober|october|nov|nopember|november|des|dec|desember|december)';
const RE_TGL = [/(^|[^0-9])[0-3]?[0-9] *[/.-] *[01]?[0-9]([^0-9]|$)/, /(^|[^0-9])(19|20)[0-9]{2}[/.-][01]?[0-9][/.-][0-3]?[0-9]([^0-9]|$)/,
  new RegExp(`(^|[^0-9a-z])[0-3]?[0-9][ .,/-]*${BLN}([^a-z]|$)`), new RegExp(`(^|[^a-z])${BLN}[ .,/'-]*[0-9]{1,4}([^0-9]|$)`)];
const adaTanggal = (s) => { const t = String(s || '').toLowerCase(); return RE_TGL.some((r) => r.test(t)); };
export function golongan(pesan, nama, c) {
  let k;
  if ((k = kena(nama, c.abaikan_nama_kata)) || (k = kena(pesan, c.abaikan_kata))) return { cls: '', label: 'Tidak dihitung', alasan: `mengandung "${k}"` };
  if (c.lama_nama_tanggal && adaTanggal(nama)) return { cls: 'jn-lama', label: 'Cust lama', alasan: 'nama kontak bertanggal' };
  if ((k = kena(nama, c.lama_nama_kata))) return { cls: 'jn-lama', label: 'Cust lama', alasan: `nama kontak mengandung "${k}"` };
  if ((k = kena(pesan, c.lama_kata))) return { cls: 'jn-lama', label: 'Cust lama', alasan: `pesan mengandung "${k}"` };
  if (c.iklan_teks && (k = kena(pesan, c.teks))) return { cls: 'jn-iklan', label: 'Iklan', alasan: `teks iklan "${k}"` };
  return { cls: 'jn-organik', label: 'Organik', alasan: 'tidak ada kata yang cocok (chat iklan CTWA / kode promo → otomatis iklan, pernah closing → otomatis cust lama)' };
}
const bindCopy = (el) => $$('[data-copy]', el).forEach((b) => { b.onclick = () => copyText(b.dataset.copy); });

// ---------------------------------------------------------------- Bisnis
const PENUTUP = ['makasih', 'terima kasih', 'terimakasih', 'trimakasih', 'makasi', 'mksh', 'thanks', 'thank you', 'thx', 'tq', 'ok', 'oke', 'okay', 'okey', 'okee', 'siap', 'sip', 'baik', 'noted', 'mantap', 'ditunggu', 'sama sama'];
function bisnis(el, { state }) {
  const t = state.tenant;
  el.innerHTML = `<form class="card form narrow" id="f">
    <label>Nama bisnis<input name="nama" required value="${esc(t.nama)}"></label>
    <div class="row2">
      <label>Awalan kode promo<input name="prefix" required pattern="[A-Za-z]{2,4}" maxlength="4" value="${esc(t.prefix)}"></label>
      <label>Teks promo di pesan WA<input name="teks_promo" value="${esc(t.teks_promo)}"></label>
    </div>
    <p class="muted small">Contoh kode: <code>${esc(t.prefix)}-8X4YSH</code>. Jadikan kode sebagai <b>kode promo</b> supaya pelanggan tidak menghapusnya dari pesan.</p>
    <button class="btn primary">Simpan</button>
  </form>
  <div class="card narrow mt bd-card"><div class="bd-top"><div><small class="muted">Lini bisnis</small><b>${esc(ringkasBidang(t.profil))}</b></div>
    <button class="btn sm" id="bdUbah">${icon('edit')}${t.profil?.bidang ? 'Ubah' : 'Isi sekarang'}</button></div>
    <p class="muted small">Menyesuaikan istilah tahap & alasan di Leads, saran pelatihan di Kinerja CS, dan contoh-contoh di Pengaturan.</p></div>`;
  $('#bdUbah', el).onclick = () => bukaKuisBidang(t, async (profil) => { await api.updateTenant(t.id, { profil }); t.profil = profil; }, { bisaNanti: false })
    .then((p) => { if (p) bisnis(el, { state }); });
  const f = $('#f', el);
  f.onsubmit = async (e) => {
    e.preventDefault();
    const patch = { nama: f.nama.value.trim(), prefix: f.prefix.value.trim().toUpperCase(), teks_promo: f.teks_promo.value.trim() };
    try { await api.updateTenant(t.id, patch); Object.assign(t, patch); toast('Tersimpan'); } catch (err) { toast(err.message, 'err'); }
  };
}

// ---------------------------------------------------------------- Pixel
async function pixel(el, { state }) {
  const t = state.tenant;
  const ts = await api.tokenStatus(t.id);
  el.innerHTML = `<form class="card form narrow" id="f">
    <label>Pixel ID (dataset)<input name="pixel_id" inputmode="numeric" value="${esc(t.pixel_id || '')}" placeholder="123456789012345"></label>
    <label>Token Conversions API
      <input name="token" type="password" autocomplete="off" placeholder="${ts ? 'Token tersimpan · isi untuk mengganti' : 'Tempel token dari Events Manager'}">
    </label>
    <p class="small ${ts ? 'ok-text' : 'err-text'}">${ts ? `Token tersimpan sejak ${waktu(ts)}. Isinya tidak bisa dilihat lagi dari aplikasi.` : 'Token belum diisi. Event belum bisa dikirim ke Meta.'}</p>

    <label class="check"><input type="checkbox" name="lead_event" ${t.lead_event !== false ? 'checked' : ''}><span>Kirim event <b>Lead</b> ke Meta saat chat berkode tercatat (dari CS atau ekstensi WhatsApp)</span></label>
    <p class="muted small" style="margin:-6px 0 0 26px">Bisa dipakai campaign <b>Leads → Website → Lead</b> supaya Meta mencari orang yang benar-benar chat, bukan sekadar klik tombol WA.</p>
    <div class="backfill" id="backfill"></div>
    <div class="pxev">
      <label class="check"><input type="checkbox" name="pixel_browser" ${t.pixel_browser ? 'checked' : ''}><span><b>Kirim event Pixel dari landing page lewat script</b></span></label>
      <p class="muted small" style="margin:-4px 0 4px 26px">Kode dasar Pixel ikut dipasang otomatis kalau halaman belum punya. Kalau sudah ada kode Pixel manual, script hanya menambah event yang dipilih (PageView tidak dobel).</p>
      <div class="pxev-list" id="pxev">${EVENTS.map(([n, d]) => {
        const cur = evAktif(t).find((x) => x.e === n);
        return `<div class="pxev-row ${cur ? 'on' : ''}"><label class="check"><input type="checkbox" data-ev="${n}" ${cur ? 'checked' : ''}><span><b>${n}</b><small class="muted block">${d}</small></span></label>
          ${n === 'PageView' ? '<span class="muted small">saat halaman dibuka</span>' : `<select data-w="${n}">${Object.entries(KAPAN).map(([k, v]) => `<option value="${k}" ${(cur?.w || DEF_W[n] || 'load') === k ? 'selected' : ''}>${v}</option>`).join('')}</select>`}</div>`;
      }).join('')}
        <div class="pxev-row fixed"><span><b>Contact</b><small class="muted block">klik tombol WA · otomatis, browser + server</small></span><span class="badge ok">selalu</span></div>
        <div class="pxev-row fixed"><span><b>Lead</b><small class="muted block">chat berkode tercatat · dari server</small></span><span class="badge ${t.lead_event !== false ? 'ok' : ''}">${t.lead_event !== false ? 'aktif' : 'mati'}</span></div>
        <div class="pxev-row fixed"><span><b>Purchase</b><small class="muted block">CS menandai lunas · dari server</small></span><span class="badge ok">selalu</span></div>
      </div>
      <p class="muted small">Event pilihan dikirim dari browser pengunjung, tidak perlu disetel lagi di Events Manager. Event dengan <b>"Saat klik tombol khusus"</b> perlu atribut di tombolnya, lihat tab <b>Landing Page</b>. Perubahan terasa di landing page paling lambat 5 menit.</p>
    </div>
    <label>Nama konten (content_name) untuk event Pixel<input name="vc_name" value="${esc(t.vc_name || '')}" placeholder="mis. ${esc(KATA.layanan || 'Layanan')} ${esc(state.wa[0]?.label || '')}"></label>
    <label>Test event code (opsional)<input name="test_event_code" value="${esc(t.test_event_code || '')}" placeholder="TEST12345"></label>
    <p class="muted small">Isi hanya saat uji coba, lalu kosongkan lagi. Selama terisi, event hanya muncul di tab <b>Test events</b> Events Manager dan tidak dipakai untuk optimasi iklan.</p>
    <div class="btn-row"><button class="btn primary">Simpan</button>${ts ? '<button type="button" class="btn danger-ghost" id="hapus">Hapus token</button>' : ''}</div>
  </form>
  <div class="card narrow help">
    <h3>Cara mengambil token</h3>
    <ol><li>Buka <b>Events Manager</b> → pilih Pixel/dataset bisnis ini.</li>
    <li>Tab <b>Settings</b> → bagian <b>Conversions API</b> → <b>Generate access token</b>.</li>
    <li>Salin token, tempel di atas, lalu Simpan.</li></ol>
  </div>`;
  const f = $('#f', el);
  f.onsubmit = async (e) => {
    e.preventDefault();
    try {
      const patch = {
        pixel_id: f.pixel_id.value.replace(/\D/g, '') || null, test_event_code: f.test_event_code.value.trim() || null,
        pixel_browser: f.pixel_browser.checked, vc_name: f.vc_name.value.trim() || null,
        pixel_events: $$('[data-ev]', f).filter((c) => c.checked).map((c) => ({ e: c.dataset.ev, w: c.dataset.ev === 'PageView' ? 'load' : $(`[data-w="${c.dataset.ev}"]`, f).value })),
        lead_event: f.lead_event.checked,
      };
      await api.updateTenant(t.id, patch); Object.assign(t, patch);
      if (f.token.value.trim()) await api.saveToken(t.id, f.token.value.trim());
      toast('Tersimpan'); pixel(el, { state });
    } catch (err) { toast(err.message, 'err'); }
  };
  $('#pxev', el).onchange = (e) => { const c = e.target.closest('[data-ev]'); if (c) c.closest('.pxev-row').classList.toggle('on', c.checked); };
  const h = $('#hapus', el);
  if (h) h.onclick = async () => { if (!confirm('Hapus token? Event berhenti terkirim ke Meta.')) return; await api.saveToken(t.id, ''); pixel(el, { state }); };

  // kirim susulan event Lead untuk chat lama (maks. 7 hari, batas Meta)
  const bf = $('#backfill', el);
  const drawBf = async () => {
    let list = [];
    try { list = await api.pendingLeads(t.id); } catch { bf.innerHTML = ''; return; }
    if (!list.length) { bf.innerHTML = '<span class="ok-text small">✓ Semua chat berkode 7 hari terakhir sudah terkirim sebagai Lead.</span>'; return; }
    bf.innerHTML = `<div><b>${list.length} chat berkode</b> dalam 7 hari terakhir belum terkirim sebagai Lead.${t.test_event_code ? ' <span class="err-text">Kosongkan Test event code dulu supaya tidak masuk ke Test events.</span>' : ''}</div>
      <button type="button" class="btn sm primary" id="bfGo">Kirim sekarang</button>`;
    $('#bfGo', bf).onclick = async (e) => {
      const b = e.target; b.disabled = true;
      let ok = 0, lewat = 0, gagal = 0;
      for (let i = 0; i < list.length; i++) {
        b.textContent = `Mengirim ${i + 1}/${list.length}…`;
        try { const r = await api.sendLead(list[i].id); if (r?.terkirim) ok++; else if (r?.lewati) lewat++; else gagal++; } catch { gagal++; }
      }
      toast(`Lead terkirim: ${ok}${lewat ? ` · dilewati ${lewat}` : ''}${gagal ? ` · gagal ${gagal} (lihat Log Event Meta)` : ''}`, gagal ? 'warn' : 'ok');
      drawBf();
    };
  };
  drawBf();
}

// ---------------------------------------------------------------- Meta Ads (v1.2.0)
async function metaAds(el, { state }) {
  const t = state.tenant;
  const ts = await api.adsTokenStatus(t.id);
  el.innerHTML = `<div class="grid2 g-top">
  <form class="card form" id="f">
    <label>ID akun iklan<input name="acct" inputmode="numeric" value="${esc(t.ad_account_id || '')}" placeholder="1234567890 (tanpa act_)"></label>
    <label>Token Meta Ads (izin ads_read)
      <input name="token" type="password" autocomplete="off" placeholder="${ts ? 'Token tersimpan · isi untuk mengganti' : 'Tempel token system user'}"></label>
    <p class="small ${ts ? 'ok-text' : 'err-text'}">${ts ? `Token tersimpan sejak ${waktu(ts)}.` : 'Token belum diisi.'}</p>
    <label class="check"><input type="checkbox" name="auto" ${t.auto_sync !== false ? 'checked' : ''}> Sinkron otomatis (mengikuti jadwal, default tiap 30 menit)</label>
    <div class="note ${!t.last_sync_at ? '' : String(t.last_sync_info || '').startsWith('GAGAL') ? 'bad' : 'ok'}" style="${t.last_sync_at ? '' : 'display:none'}">
      <div>Sinkron terakhir: <b>${waktu(t.last_sync_at)}</b><br><small>${esc(t.last_sync_info || '')}</small></div></div>
    <div class="btn-row"><button class="btn primary">Simpan</button><button type="button" class="btn" id="tes">Simpan & sinkron 7 hari</button></div>
    <div id="hasil"></div>
  </form>
  <div class="card help">
    <h3>Cara mengambil token (sekali, tidak kedaluwarsa)</h3>
    <ol class="small">
      <li>Business Settings → <b>Users → System users</b> → Add (peran Admin).</li>
      <li><b>Assign assets</b>: pilih <b>akun iklan</b> bisnis ini (View performance cukup) dan app Meta Anda.</li>
      <li><b>Generate new token</b> → pilih app → centang izin <code>ads_read</code> → masa berlaku <b>Never</b>.</li>
      <li>Salin token, tempel di sini, lalu Simpan.</li>
      <li>ID akun iklan: Ads Manager → pojok kiri atas, angka setelah <code>act=</code> di alamat browser.</li>
    </ol>
    <p class="muted small">Data yang ditarik: spend, impresi, klik link, landing page view, ViewContent, Contact, chat dimulai, Purchase per iklan per hari. Dipakai di menu <b>Funnel & Target</b>.</p>
    <p class="muted small"><b>Sinkron otomatis</b> menarik data 3 hari terakhir setiap jam, supaya konversi yang telat masuk ikut diperbarui.</p>
  </div></div>`;
  const f = $('#f', el);
  const simpan = async () => {
    const acct = f.acct.value.replace(/\D/g, '') || null;
    await api.updateTenant(t.id, { ad_account_id: acct, auto_sync: f.auto.checked }); t.ad_account_id = acct; t.auto_sync = f.auto.checked;
    if (f.token.value.trim()) await api.saveAdsToken(t.id, f.token.value.trim());
  };
  f.onsubmit = async (e) => { e.preventDefault(); try { await simpan(); toast('Tersimpan'); metaAds(el, { state }); } catch (err) { toast(err.message, 'err'); } };
  $('#tes', el).onclick = async () => {
    const out = $('#hasil', el);
    out.innerHTML = '<div class="loading">Menyinkron…</div>';
    try {
      await simpan();
      const md = metaDates('7d', t.ad_tz);
      const r = await api.syncMeta(t.id, md.since, md.until);
      if (r.tz) t.ad_tz = r.tz;
      t.last_sync_at = new Date().toISOString(); t.last_sync_info = `${r.baris} baris`;
      out.innerHTML = `<div class="note ok"><div>Berhasil: ${r.baris} baris data, spend ${Number(r.spend).toLocaleString('id-ID')}. Buka menu <b>Funnel & Target</b>.</div></div>`;
    } catch (err) { out.innerHTML = `<div class="note bad"><div>${esc(err.message)}</div></div>`; }
  };
}

// ---------------------------------------------------------------- Nomor WA
// ---------------------------------------------------------------- Pasang
function pasang(el, { state }) {
  const t = state.tenant;
  const w = state.wa[0];
  const script = `<script src="${SCRIPT_URL}" data-key="${t.public_key}" defer></script>`;
  const btn = `<a href="https://wa.me/${w?.phone || '62xxxxxxxxxx'}" data-aventra-wa="${w?.label || 'SBY'}">Chat WhatsApp</a>`;
  const params = 'utm_source=facebook&utm_medium=paid&utm_campaign={{campaign.name}}&utm_content={{ad.name}}&ad_id={{ad.id}}&ad_name={{ad.name}}&campaign_name={{campaign.name}}';
  el.innerHTML = `<div class="card cek-lp">
      <h3>${icon('search')}Cek pemasangan di landing page</h3>
      <p class="muted small">Masukkan alamat landing page. Aventra membuka halamannya lalu memeriksa script, Pixel, tombol WhatsApp, dan event.</p>
      <form class="input-btn form" id="cekF"><input name="url" inputmode="url" placeholder="https://domainanda.com/promo" value="${esc(lpTerakhir(t.id))}" required>
        <button class="btn primary" id="cekB">${icon('search')}Cek sekarang</button></form>
      <div id="cekHasil"></div>
    </div>
    <div class="steps">
    <div class="card"><h3><span class="num">1</span>Tempel script sebelum &lt;/body&gt; di landing page</h3>${codeBox(script)}
      <p class="muted small">Kalau Meta Pixel juga terpasang, event Contact dari browser dan dari server otomatis digabung (tidak dobel).</p></div>
    <div class="card"><h3><span class="num">2</span>Tombol WhatsApp</h3>${codeBox(btn)}
      <p class="muted small">Link <code>wa.me</code> yang sudah ada juga otomatis tertangkap. Pakai <code>data-aventra-wa="LABEL"</code> kalau satu halaman punya beberapa nomor.</p></div>
    <div class="card"><h3><span class="num">3</span>Isi "URL parameters" di setiap iklan Meta</h3>${codeBox(params)}
      <p class="muted small">Ads Manager → level iklan → Tracking → URL parameters. Dari sini laporan "Per iklan" terisi otomatis.</p></div>
    <div class="card"><h3><span class="num">4</span>Event Pixel</h3>
      ${t.pixel_browser ? `<p class="small ok-text">Event Pixel lewat script <b>aktif</b> (Pixel ${esc(t.pixel_id || '')}). Yang dikirim:</p>
        <ul class="small pxev-sum">${evAktif(t).map((x) => `<li><b>${esc(x.e)}</b> · ${x.e === 'PageView' ? 'saat halaman dibuka' : KAPAN[x.w].toLowerCase()}</li>`).join('')}<li><b>Contact</b> · saat klik tombol WA</li></ul>
        ${evAktif(t).filter((x) => x.w === 'klik').map((x) => `<p class="muted small">Tombol untuk <b>${esc(x.e)}</b>: tambahkan atribut ini di tombolnya</p>${codeBox(`<button data-aventra-event="${x.e}">${x.e === 'AddToCart' ? 'Pesan sekarang' : x.e === 'InitiateCheckout' ? 'Lanjut pesan' : 'Klik di sini'}</button>`)}`).join('')}
        <p class="muted small">Ubah daftar event di tab <b>Meta &amp; Pixel</b>. Tidak perlu kode tambahan selain script di langkah 1.</p>`
        : `<p class="muted small">Pilih salah satu: nyalakan <b>Kirim event Pixel lewat script</b> di tab Meta &amp; Pixel lalu pilih event-nya (paling mudah), atau tempel kode ini di &lt;head&gt;:</p>${codeBox(pixelCode(t))}`}
      <p class="muted small">Jangan menambahkan <code>fbq('track','Contact')</code> sendiri: Contact sudah dikirim script, tanpa dobel.</p></div>
    <div class="card"><h3><span class="num">5</span>Uji</h3>
      <p class="small">Pakai <b>Cek pemasangan</b> di atas untuk memeriksa kodenya, lalu bagian <b>Tes pemasangan</b> di bawah untuk mencoba klik sungguhan dan melihat event yang masuk.</p></div>
  </div>`;
  bindCopy(el);
  $('#cekF', el).onsubmit = async (e) => {
    e.preventDefault();
    const url = e.target.url.value.trim();
    const b = $('#cekB', el), box = $('#cekHasil', el);
    b.disabled = true; b.innerHTML = `${icon('sync')}Memeriksa…`;
    box.innerHTML = '<div class="cek-loading"><span></span>Membuka halaman dan memeriksa kode…</div>';
    try {
      const r = await api.cekLp(t.id, url);
      try { localStorage.setItem('av_lp_' + t.id, url); } catch { /* abaikan */ }
      const IKON = { ok: 'check', warn: 'alert', bad: 'x', info: 'info' };
      const JUDUL = { ok: 'Semua terpasang dengan benar', warn: 'Terpasang, tapi ada yang perlu dirapikan', bad: 'Ada yang belum terpasang' };
      const n = (s) => r.hasil.filter((h) => h.status === s).length;
      box.innerHTML = `<div class="cek-skor ${r.skor}">${icon(IKON[r.skor])}<div><b>${JUDUL[r.skor]}</b>
          <small>${n('bad') ? `${n('bad')} masalah · ` : ''}${n('warn') ? `${n('warn')} peringatan · ` : ''}${n('ok')} beres · dicek ${jam(r.dicek)} · <a href="${esc(r.url)}" target="_blank" rel="noopener">${esc(r.url.replace(/^https?:\/\//, '').slice(0, 60))}</a></small></div></div>
        <ul class="cek-list">${r.hasil.map((h) => `<li class="${h.status}">${icon(IKON[h.status])}<div><b>${esc(h.judul)}</b>${h.detail ? `<small>${esc(h.detail)}</small>` : ''}</div></li>`).join('')}</ul>
        <p class="muted small">Pengecekan membaca kode halaman saja. Untuk memastikan event benar-benar masuk ke Meta, lanjutkan ke bagian <b>Tes pemasangan</b> di bawah.</p>`;
    } catch (err) {
      box.innerHTML = `<div class="note bad"><div>${esc(err.message)}</div></div>`;
    }
    b.disabled = false; b.innerHTML = `${icon('search')}Cek sekarang`;
  };
}
const lpTerakhir = (tid) => { try { return localStorage.getItem('av_lp_' + tid) || ''; } catch { return ''; } };

const pixelCode = (t) => `<script>
!function(f,b,e,v,n,t,s){if(f.fbq)return;n=f.fbq=function(){n.callMethod?
n.callMethod.apply(n,arguments):n.queue.push(arguments)};if(!f._fbq)f._fbq=n;
n.push=n;n.loaded=!0;n.version='2.0';n.queue=[];t=b.createElement(e);t.async=!0;
t.src=v;s=b.getElementsByTagName(e)[0];s.parentNode.insertBefore(t,s)}(window,
document,'script','https://connect.facebook.net/en_US/fbevents.js');
fbq('init', '${t.pixel_id || 'PIXEL_ID'}');
fbq('track', 'PageView');
fbq('track', 'ViewContent', {content_name: '${(t.vc_name || t.nama).replace(/'/g, '')}'});
</script>`;

// ---------------------------------------------------------------- Tes
let tesTimer = null;
async function tes(el, { state }) {
  const t = state.tenant;
  const lpKey = `ld_lp_${t.id}`;
  const lp = localStorage.getItem(lpKey) || '';
  el.innerHTML = `<div class="grid2 g-top">
    <div class="stack">
      <div class="card">
        <h3><span class="num">1</span>Mode tes Meta</h3>
        <div id="modeTes"></div>
      </div>
      <div class="card">
        <h3><span class="num">2</span>Buat link tes</h3>
        <form class="form" id="lf">
          <label>Alamat landing page<input name="url" type="url" required placeholder="https://mahyrarelaksia.com/mahyra-sby" value="${esc(lp)}"></label>
          <button class="btn primary">Buat link tes</button>
        </form>
        <div id="linkOut"></div>
      </div>
      <div class="card help">
        <h3><span class="num">3</span>Lakukan tes</h3>
        <ol class="small"><li>Buka link tes dari HP (tab penyamaran), klik tombol WA. Pesan WA harus berisi kode promo.</li>
        <li>Catat chat lewat menu <b>Leads &amp; Closing → Chat masuk</b> memakai kode itu, lalu klik <b>Lunas</b> dengan nilai kecil (mis. 1.000).</li>
        <li>Lihat hasilnya di samping. Setelah semua hijau: <b>matikan mode tes</b> dan <b>hapus data tes</b>.</li></ol>
      </div>
    </div>
    <div class="card">
      <div class="card-head flat"><h3>Hasil tes 24 jam terakhir</h3><small class="muted" id="upd"></small></div>
      <div id="hasil"><div class="loading">Memuat…</div></div>
      <button class="btn danger-ghost block" id="hapusTes" style="margin-top:12px">Hapus data tes</button>
    </div>
  </div>`;

  const drawMode = () => {
    const box = $('#modeTes', el);
    box.innerHTML = t.test_event_code
      ? `<div class="note warn"><div>Mode tes <b>AKTIF</b> · kode <code>${esc(t.test_event_code)}</code><br><small>Event hanya masuk tab Test events dan tidak dipakai optimasi iklan.</small></div></div>
         <button class="btn block" id="off" style="margin-top:10px">Matikan mode tes</button>`
      : `<p class="muted small">Ambil kode dari Events Manager → Pixel → tab <b>Test events</b>.</p>
         <div class="input-btn"><input id="code" placeholder="TEST12345"><button class="btn primary" id="on">Aktifkan</button></div>`;
    const off = $('#off', box), on = $('#on', box);
    if (off) off.onclick = async () => { await api.updateTenant(t.id, { test_event_code: null }); t.test_event_code = null; drawMode(); toast('Mode tes dimatikan'); };
    if (on) on.onclick = async () => {
      const v = $('#code', box).value.trim(); if (!v) return;
      await api.updateTenant(t.id, { test_event_code: v }); t.test_event_code = v; drawMode(); toast('Mode tes aktif');
    };
  };
  drawMode();

  const f = $('#lf', el);
  const makeLink = () => {
    const raw = f.url.value.trim(); if (!raw) return;
    localStorage.setItem(lpKey, raw);
    const id = 'TES' + Math.random().toString(36).slice(2, 8).toUpperCase();
    let link;
    try {
      const u = new URL(raw); u.searchParams.set('fbclid', id); u.searchParams.set('utm_content', 'TES-AVENTRA'); link = u.toString();
    } catch { toast('Alamat tidak valid', 'err'); return; }
    $('#linkOut', el).innerHTML = `${codeBox(link)}<div class="btn-row" style="margin-top:8px">
      <a class="btn" href="${esc(link)}" target="_blank" rel="noopener">Buka di tab baru</a>
      <a class="btn" href="https://wa.me/?text=${encodeURIComponent(link)}" target="_blank" rel="noopener">Kirim ke WA saya</a></div>`;
    bindCopy($('#linkOut', el));
  };
  f.onsubmit = (e) => { e.preventDefault(); makeLink(); };
  if (lp) makeLink();

  const waLabel = Object.fromEntries(state.wa.map((w) => [w.id, w.label]));
  const ok = (b, txt) => `<span class="badge ${b ? 'ok' : 'bad'}">${b ? '✓' : '✗'} ${txt}</span>`;
  const load = async () => {
    if (!el.isConnected) { clearInterval(tesTimer); return; }
    const cs = await api.testClicks(t.id);
    const ls = await api.leadsForClicks(cs.map((c) => c.id));
    const byClick = Object.fromEntries(ls.map((l) => [l.click_id, l]));
    $('#hasil', el).innerHTML = cs.length ? cs.map((c) => {
      const l = byClick[c.id];
      return `<div class="tes-row"><div><b>${esc(c.kode)}</b> <span class="tag">${esc(waLabel[c.wa_number_id] || '-')}</span>
        <small class="muted block">${jam(c.created_at)} · ${esc(c.page_url || '')}</small></div>
        <div class="tes-badges">${ok(true, 'Klik tercatat')}${ok(!!c.fbc, 'Jejak iklan')}${ok(c.contact_sent, 'Contact ke Meta')}
        ${ok(!!l, 'Chat dicatat')}${ok(!!l?.purchase_sent_at, 'Purchase ke Meta')}</div></div>`;
    }).join('') : '<p class="empty muted">Belum ada klik tes. Buka link tes lalu klik tombol WA.</p>';
    $('#upd', el).textContent = 'diperbarui ' + jam(new Date().toISOString());
  };
  clearInterval(tesTimer);
  await load();
  tesTimer = setInterval(load, 5000);

  $('#hapusTes', el).onclick = async () => {
    if (!confirm('Hapus semua klik tes (fbclid berawalan TES) beserta chat & log-nya?')) return;
    try { const n = await api.deleteTestData(t.id); toast(`${n} klik tes dihapus`); load(); } catch (err) { toast(err.message, 'err'); }
  };
}

// ---------------------------------------------------------------- API
async function apiTab(el, { state }) {
  if (!state.superadmin && state.fitur && !state.fitur.api) {
    el.innerHTML = `<div class="kunci-bisnis card">${icon('lock')}<h2>Akses API khusus paket Scale</h2><p>Hubungkan ERP atau sistem kasir Anda ke Aventra Leads untuk mengirim closing & omzet otomatis.</p>
      <a class="btn primary" href="#/pengaturan?tab=langganan">${icon('card')}Lihat paket Scale</a></div>`;
    return;
  }
  const keys = await api.keys(state.tenant.id);
  const curl = `curl -X POST ${FUNCTIONS_URL}/convert \\
  -H "Authorization: Bearer ak_xxxxxxxx" \\
  -H "Content-Type: application/json" \\
  -d '{"kode":"${state.tenant.prefix}-8X4YSH","phone":"081234567890","nilai":135000,"order_ref":"INV-001"}'`;
  el.innerHTML = `<div class="grid2">
    <div class="card flush">
      <div class="card-head"><h3>Kunci API</h3><button class="btn primary sm" id="new">${icon('plus')}Buat kunci</button></div>
      <table class="tbl"><thead><tr><th>Nama</th><th>Awalan</th><th>Terakhir dipakai</th><th></th></tr></thead>
      <tbody>${keys.map((k) => `<tr data-id="${k.id}"><td data-l="Nama"><b>${esc(k.nama)}</b></td><td data-l="Awalan"><code>${esc(k.prefix)}…</code></td>
        <td data-l="Dipakai">${k.revoked ? '<span class="badge bad">Dicabut</span>' : k.last_used ? waktu(k.last_used) : '<span class="muted">belum</span>'}</td>
        <td class="act">${k.revoked ? '' : '<button class="btn danger-ghost sm" data-a="cabut">Cabut</button>'}</td></tr>`).join('') || '<tr><td colspan="4" class="empty">Belum ada kunci</td></tr>'}</tbody></table>
    </div>
    <div class="card help">
      <h3>Kirim closing dari ERP</h3>
      <p class="muted small">Panggil saat order <b>lunas</b>. Kirim <code>kode</code> kalau ada; tanpa kode, nomor HP dipakai untuk mencocokkan. Satu chat hanya dikirim sekali ke Meta.</p>
      ${codeBox(curl)}
    </div>
  </div>`;
  bindCopy(el);
  $('#new', el).onclick = async () => {
    const nama = prompt('Nama kunci (mis. ERP kantor)', 'ERP'); if (nama === null) return;
    try {
      const key = await api.createKey(state.tenant.id, nama);
      const m = modal('Kunci API baru', `<p>Simpan sekarang. Kunci ini <b>tidak akan ditampilkan lagi</b>.</p>${codeBox(key)}`);
      bindCopy(m.el);
      apiTab(el, { state });
    } catch (err) { toast(err.message, 'err'); }
  };
  $('tbody', el).onclick = async (e) => {
    const b = e.target.closest('[data-a="cabut"]'); if (!b) return;
    if (!confirm('Cabut kunci ini? ERP yang memakainya berhenti bisa mengirim.')) return;
    await api.revokeKey(b.closest('tr').dataset.id); apiTab(el, { state });
  };
}

// ---------------------------------------------------------------- Ekstensi WhatsApp (v1.11.0)
const EXT_ZIP = 'ext/aventra-leads-wa.zip';
async function extTab(el, { state }) {
  el.innerHTML = '<div class="loading">Memuat…</div>';
  let st;
  try { st = await api.extStatus(state.tenant.id); } catch (e) { el.innerHTML = `<div class="note bad"><div>${esc(e.message)}. Jalankan update-1.11.sql dulu.</div></div>`; return; }
  const pro = st.plan === 'pro';
  const nama = state.fitur?.nama || 'Aktif';
  el.innerHTML = `<div class="grid2 g-top">
    <div class="stack">
      <div class="card ext-plan ${pro ? 'pro' : ''}">
        <div class="ext-plan-top"><div><small>Paket bisnis ini</small><b>${pro ? esc(nama) : 'Belum berlangganan'}</b></div></div>
        <p class="muted">${pro ? `Catat otomatis tanpa batas${st.plan_until ? ` · aktif sampai <b>${new Date(st.plan_until).toLocaleDateString('id-ID', { day: 'numeric', month: 'long', year: 'numeric' })}</b>` : ''}.` : 'Aktif setelah berlangganan.'}</p>
      </div>
      <div class="card">
        <h3>Yang bisa dilakukan ekstensi</h3>
        <ul class="cek-list">
          <li>Mengenali kode promo di WhatsApp Web</li>
          <li>Mencatat chat berkode ke Leads otomatis</li>
          <li>Panel di samping chat: ubah tahap & alasan</li>
          <li>Tandai Lunas + nilai → Purchase ke Meta</li>
        </ul>
      </div>
    </div>
    <div class="card help">
      <h3>Cara pasang di Chrome laptop CS</h3>
      <ol>
        <li><a class="btn sm primary" href="${EXT_ZIP}" download>Unduh ekstensi</a> lalu <b>ekstrak</b> zip-nya ke satu folder.</li>
        <li>Buka <code>chrome://extensions</code>, nyalakan <b>Developer mode</b> (kanan atas).</li>
        <li>Klik <b>Load unpacked</b> → pilih folder hasil ekstrak.</li>
        <li>Klik ikon <b>Aventra Leads</b> di toolbar → masuk dengan akun Aventra → pilih bisnis.</li>
        <li>Buka <b>web.whatsapp.com</b> di Chrome yang sama dan biarkan tabnya terbuka. CS boleh tetap membalas dari HP.</li>
      </ol>
      <p class="muted small">Ekstensi adalah cadangan bila nomor belum disambungkan lewat Scan QR.</p>
    </div>
  </div>`;
}

// ---------------------------------------------------------------- Nomor WA + Scan QR (v1.16.0: tab digabung)
let gwTimer = 0;
const GW_STATUS = {
  baru: ['Menyiapkan QR…', 'warn'], qr: ['Menunggu scan', 'warn'], terhubung: ['Tersambung', 'ok'],
  terputus: ['Menyambung ulang…', 'warn'], keluar: ['Terputus', 'bad'], error: ['Perlu scan ulang', 'bad'],
};
const nHp = (p) => { const d = String(p || '').replace(/\D/g, ''); return d.startsWith('0') ? '62' + d.slice(1) : d.startsWith('8') ? '62' + d : d; };

async function wa(el, ctx) {
  const { state } = ctx;
  const t = state.tenant;
  clearInterval(gwTimer);
  let gwSiap = true;

  const draw = async (paksa = false) => {
    if (!el.isConnected) return clearInterval(gwTimer);
    let sesi = [], gw = null, batas = 0;
    try { [sesi, gw, batas] = await Promise.all([api.waSessions(t.id), api.gatewayStatus().catch(() => null), api.batasWa(t.id)]); }
    catch { gwSiap = false; }
    if (!paksa && document.activeElement?.closest?.('#waBox select')) return;
    const online = gw?.last_seen && Date.now() - Date.parse(gw.last_seen) < 90e3;
    // sesi lama (sebelum v1.16) dicocokkan lewat nomor HP lalu ditautkan
    for (const s of sesi) if (!s.wa_number_id && s.phone) {
      const w = state.wa.find((x) => nHp(x.phone) === nHp(s.phone));
      if (w) { s.wa_number_id = w.id; api.linkWaSession(s.id, w.id).catch(() => {}); }
    }
    const sesiOf = (w) => sesi.find((s) => s.wa_number_id === w.id);
    const lepas = sesi.filter((s) => !s.wa_number_id || !state.wa.some((w) => w.id === s.wa_number_id));

    const kartu = (w) => {
      const s = sesiOf(w);
      const [lbl, cls] = s ? GW_STATUS[s.status] || [s.status, ''] : ['Belum scan', ''];
      const beda = s?.status === 'terhubung' && s.phone && nHp(s.phone) !== nHp(w.phone);
      return `<div class="card wa-card" data-w="${w.id}">
        <div class="wa-card-top">
          <div class="wa-id"><span class="wa-ic">${icon('chat')}</span><div><b>${esc(w.label)}</b><small>+${esc(nHp(w.phone))}</small></div></div>
          <div class="wa-badges">${w.aktif ? '<span class="badge ok" title="Dipakai tombol WA di landing page">Landing aktif</span>' : '<span class="badge">Landing nonaktif</span>'}
            <span class="badge ${cls}" title="Status sambungan scan QR (baca chat otomatis)">${icon('chat')}${lbl}</span></div>
        </div>
        <p class="wa-tmpl">${esc(w.template)}</p>
        ${s?.status === 'qr' && s.qr ? `<div class="gw-qr"><img src="${esc(s.qr)}" alt="QR WhatsApp"><ol>
          <li>Buka <b>WhatsApp Business</b> di HP nomor <b>${esc(w.label)}</b>.</li><li>Ketuk <b>⋮ / Setelan → Perangkat tertaut</b>.</li>
          <li>Ketuk <b>Tautkan perangkat</b>, lalu arahkan kamera ke QR ini.</li><li>QR berganti otomatis setiap ±20 detik.</li></ol></div>` : ''}
        ${s?.status === 'baru' ? `<div class="note warn"><div>${online ? 'Menyiapkan QR… tunggu beberapa detik.' : 'Gateway offline. Jalankan program WA Gateway di VPS dulu.'}</div></div>` : ''}
        ${beda ? `<div class="note bad"><div>Yang di-scan nomor <b>+${esc(s.phone)}</b>, bukan nomor ini. Putuskan lalu scan dari HP yang benar.</div></div>` : ''}
        ${s?.info && !['qr', 'baru', 'terhubung'].includes(s.status) ? `<p class="muted small">${esc(s.info)}</p>` : ''}
        ${s ? `<div class="gw-meta"><span>Chat tercatat otomatis <b>${num(s.chat_tercatat || 0)}</b></span>${s.last_seen && s.status === 'terhubung' ? `<span>aktif ${waktu(s.last_seen)}</span>` : ''}</div>` : ''}
        <div class="btn-row">
          ${!s || ['keluar', 'error', 'terputus'].includes(s.status) ? `<button class="btn sm primary" data-a="scan">${icon('chat')}${s ? 'Scan ulang' : 'Scan QR'}</button>` : ''}
          ${s?.status === 'terhubung' ? '<button class="btn sm danger-ghost" data-a="putus">Putuskan</button>' : ''}
          ${s && s.status !== 'terhubung' ? '<button class="btn sm" data-a="batal">Batalkan</button>' : ''}
          <button class="btn sm" data-a="ubah">${icon('edit')}Ubah</button>
        </div></div>`;
    };

    el.innerHTML = `<div id="waBox">
      <div class="card wa-top">
        <div class="gw-st ${online ? 'on' : 'off'}"><span></span><div><b>WA Gateway ${!gwSiap ? 'belum dipasang' : online ? 'online' : 'offline'}</b>
          <small>${!gwSiap ? 'Jalankan update-1.14.sql & update-1.16.sql untuk fitur scan QR' : gw?.last_seen ? `detak terakhir ${waktu(gw.last_seen)}${gw.versi ? ` · v${esc(gw.versi)}` : ''}` : 'program gateway belum pernah berjalan di VPS'}</small></div></div>
        <div class="wa-top-r">
          <label class="wa-simpan">Simpan isi chat Inbox<select id="simpan">${[30, 60, 90, 180].map((d) => `<option value="${d}" ${(t.wa_simpan_hari || 60) === d ? 'selected' : ''}>${d} hari</option>`).join('')}</select></label>
          ${batas ? `<span class="badge ${state.wa.length >= batas ? 'bad' : 'ok'}" title="Batas nomor WA paket bisnis ini">${state.wa.length}/${batas} nomor</span>` : ''}
          <button class="btn primary" id="add" ${batas && state.wa.length >= batas ? 'data-penuh="1"' : ''}>${icon('plus')}Tambah nomor</button>
        </div>
      </div>
      <div class="wa-grid">${state.wa.map(kartu).join('') || '<div class="card empty muted">Belum ada nomor. Klik <b>Tambah nomor</b>.</div>'}</div>
      ${lepas.length ? `<h3 class="wa-sub">Sambungan tanpa nomor</h3><div class="wa-grid">${lepas.map((s) => `<div class="card wa-card"><div class="wa-card-top"><div class="wa-id"><span class="wa-ic">${icon('chat')}</span><div><b>${esc(s.label || 'Nomor WhatsApp')}</b><small>${s.phone ? '+' + esc(s.phone) : 'belum tersambung'}</small></div></div><span class="badge ${(GW_STATUS[s.status] || [])[1] || ''}">${(GW_STATUS[s.status] || [s.status])[0]}</span></div>
        <p class="muted small">Tambahkan nomor ini di daftar atas supaya chat-nya terhubung ke nomor CS yang benar.</p><div class="btn-row"><button class="btn sm" data-del="${s.id}">${icon('trash')}Hapus sambungan</button></div></div>`).join('')}</div>` : ''}
      <div class="card help wa-help"><h3>Cara kerja</h3><ol>
        <li><b>Nomor WA</b> dipakai tombol WhatsApp di landing page (template wajib memuat <code>{kode}</code>, <code>{promo}</code> diganti teks promo).</li>
        <li><b>Scan QR</b> sama seperti membuka WhatsApp Web. Setelah tersambung, semua chat tampil di <b>Inbox WA</b> dan chat dari iklan ditandai otomatis. CS tetap membalas dari HP.</li></ol>
        <div class="note warn"><div>Gateway memakai API WhatsApp tidak resmi. Nomor yang memakainya bisa diblokir WhatsApp. Uji 1 nomor dulu selama 1–2 minggu.</div></div></div>
    </div>`;

    $('#add', el).onclick = (e) => {
      if (e.currentTarget.dataset.penuh) return toast(`Batas paket ini ${batas} nomor WA. Naik paket di tab Langganan untuk menambah.`, 'err');
      ubah();
    };
    $('#simpan', el).onchange = async (e) => {
      try { await api.updateTenant(t.id, { wa_simpan_hari: Number(e.target.value) }); t.wa_simpan_hari = Number(e.target.value); toast('Tersimpan'); } catch (err) { toast(err.message, 'err'); }
    };
    $$('[data-w] [data-a]', el).forEach((b) => (b.onclick = async () => {
      const w = state.wa.find((x) => x.id === b.closest('[data-w]').dataset.w);
      const s = sesiOf(w);
      try {
        if (b.dataset.a === 'ubah') return ubah(w);
        if (b.dataset.a === 'scan') { await scan(w, s); toast('Menyiapkan QR…'); }
        if (b.dataset.a === 'putus') { if (!confirm(`Putuskan ${w.label} dari gateway? Chat berhenti tercatat otomatis.`)) return; await api.cmdWaSession(s.id, 'logout'); toast('Diputuskan'); }
        if (b.dataset.a === 'batal') { await api.delWaSession(s.id); }
        draw(true);
      } catch (err) { toast(err.message, 'err'); }
    }));
    $$('[data-del]', el).forEach((b) => (b.onclick = async () => {
      if (!confirm('Hapus sambungan ini? Gateway akan keluar dari WhatsApp di nomor tersebut.')) return;
      try { await api.delWaSession(b.dataset.del); draw(true); } catch (err) { toast(err.message, 'err'); }
    }));
  };

  const scan = async (w, s) => {
    if (!gwSiap) throw new Error('Jalankan update-1.14.sql & update-1.16.sql dulu');
    if (s) await api.cmdWaSession(s.id, 'restart');
    else await api.addWaSession(t.id, w.label, w.id);
  };

  const ubah = (w = {}) => {
    const m = modal(w.id ? 'Ubah nomor WA' : 'Tambah nomor WA', `<form class="form" id="wf">
      <div class="row2"><label>Label (mis. SBY)<input name="label" required value="${esc(w.label || '')}"></label>
      <label>Nomor WA<input name="phone" required inputmode="tel" value="${esc(w.phone || '')}" placeholder="0857xxxx"></label></div>
      <label>Template pesan<textarea name="template" rows="3" required>${esc(w.template || `Halo ${t.nama}, saya mau pesan. Kode promo: {kode} ({promo})`)}</textarea></label>
      <label class="check"><input type="checkbox" name="aktif" ${w.aktif !== false ? 'checked' : ''}> Aktif di tombol WA landing page</label>
      <div class="btn-row">
        ${w.id ? '<button class="btn primary">Simpan</button><button type="button" class="btn danger-ghost" id="del">Hapus</button>'
          : `<button class="btn primary" data-scan="1">${icon('chat')}Simpan & Scan QR</button><button class="btn">Simpan saja</button>`}
      </div>
    </form>`);
    const f = m.el.querySelector('#wf');
    f.onsubmit = async (e) => {
      e.preventDefault();
      if (!f.template.value.includes('{kode}')) { toast('Template harus memuat {kode}', 'err'); return; }
      const mauScan = e.submitter?.dataset.scan === '1';
      try {
        const row = { label: f.label.value.trim().toUpperCase(), phone: f.phone.value, template: f.template.value.trim(), aktif: f.aktif.checked };
        const baru = await api.saveWa(w.id ? { id: w.id, ...row } : { tenant_id: t.id, ...row });
        if (w.id) { const s = (await api.waSessions(t.id).catch(() => [])).find((x) => x.wa_number_id === w.id); if (s && s.label !== row.label) api.linkWaSession(s.id, w.id, row.label).catch(() => {}); }
        m.close(); await loadTenantData();
        if (mauScan && baru?.id) { try { await scan(baru, null); toast('Tersimpan. Menyiapkan QR…'); } catch (err) { toast(err.message, 'err'); } }
        else toast('Tersimpan');
        draw(true);
      } catch (err) { toast(err.message, 'err'); }
    };
    const d = m.el.querySelector('#del');
    if (d) d.onclick = async () => { if (!confirm('Hapus nomor ini?')) return; await api.deleteWa(w.id); m.close(); await loadTenantData(); draw(true); };
  };

  el.innerHTML = '<div class="loading">Memuat…</div>';
  await draw(true);
  gwTimer = setInterval(draw, 3000);
}

// ---------------------------------------------------------------- daftar event Pixel (v1.15.0)
const EVENTS = [
  ['PageView', 'Halaman dibuka'],
  ['ViewContent', 'Melihat isi halaman / layanan'],
  ['Search', 'Mencari sesuatu'],
  ['AddToCart', 'Menambah ke keranjang / mau pesan'],
  ['AddToWishlist', 'Menyimpan ke favorit'],
  ['InitiateCheckout', 'Mulai proses pesan'],
  ['AddPaymentInfo', 'Mengisi info pembayaran'],
  ['CompleteRegistration', 'Selesai daftar'],
  ['Schedule', 'Membuat jadwal / booking'],
  ['FindLocation', 'Mencari lokasi'],
  ['CustomizeProduct', 'Memilih varian / paket'],
  ['SubmitApplication', 'Mengirim formulir'],
  ['Subscribe', 'Berlangganan'],
  ['StartTrial', 'Mulai coba gratis'],
  ['Donate', 'Donasi'],
];
const KAPAN = { load: 'Saat halaman dibuka', scroll: 'Saat scroll 50% halaman', lama: 'Setelah 30 detik di halaman', wa: 'Saat klik tombol WA', klik: 'Saat klik tombol khusus' };
const DEF_W = { ViewContent: 'load', Search: 'klik', AddToCart: 'wa', InitiateCheckout: 'wa', Schedule: 'wa', FindLocation: 'klik', CustomizeProduct: 'klik', SubmitApplication: 'klik' };
const evAktif = (t) => (Array.isArray(t.pixel_events) ? t.pixel_events : [{ e: 'PageView', w: 'load' }, { e: 'ViewContent', w: 'load' }]);

// ---------------------------------------------------------------- Pantau teks & aturan closing (v1.21.0, Premium)
const PRESET = [
  { nama: 'Transfer ke rekening pribadi', mode: 'kata', siapa: 'cs', kata: ['transfer ke saya', 'tf ke saya', 'transfer ke rekening saya', 'rekening saya', 'rek saya', 'rek pribadi', 'dana saya', 'ovo saya', 'gopay saya', 'shopeepay saya'] },
  { nama: 'Nomor rekening di luar rekening resmi', mode: 'rekening', siapa: 'semua', kata: ['no. order', 'no order', 'nomor order', 'no. pesanan', 'id pesanan', 'invoice', 'no. resi', 'resi', 'kode booking', 'no. transaksi'] },
  { nama: 'Pesan yang dihapus CS', mode: 'hapus', siapa: 'cs', kata: [] },
  { nama: 'Ajak pindah nomor / di luar kantor', mode: 'kata', siapa: 'cs', kata: ['chat ke nomor ini', 'wa pribadi', 'nomor saya yang lain', 'langsung ke saya aja', 'jangan lewat admin'] },
  { nama: 'Pelanggan komplain', mode: 'kata', siapa: 'pelanggan', kata: ['kecewa', 'komplain', 'tidak puas', 'refund', 'uang kembali', 'penipu'] },
];
const MODE = { kata: 'Kata / kalimat', rekening: 'Nomor rekening asing', hapus: 'Pesan dihapus', regex: 'Pola (regex, lanjutan)' };
const SIAPA = { cs: 'Ditulis CS', pelanggan: 'Ditulis pelanggan', semua: 'CS & pelanggan' };
const baris = (s) => s.split(/\n|,/).map((x) => x.trim()).filter(Boolean);

async function pantauTab(el, { state }) {
  const t = state.tenant;
  if (!isPro(t)) { el.innerHTML = kunciPro('Pantau teks & closing rate'); return; }
  el.innerHTML = '<div class="loading">Memuat…</div>';
  let aturan;
  try { aturan = await api.pantauAturan(t.id); }
  catch (e) { el.innerHTML = `<div class="note bad"><div>${esc(e.message)}. Jalankan update-1.20.sql dulu.</div></div>`; return; }
  const cfg = { semua: false, teks: [], nama_tanggal: false, order: [], order_mode: 'semua', jeda_hari: 3, lama_leads: true, lama_nama_tanggal: false, iklan_teks: true,
    lama_kata: [], lama_nama_kata: [], abaikan_kata: [], abaikan_nama_kata: [], abaikan_nomor: [], balas_auto: [], balas_auto_detik: 0, iklan_lanjut_hari: 30, ...(t.closing_cfg || {}) };

  const draw = () => {
    el.innerHTML = `<div class="grid2 g-top pantau-set">
        <div class="card">
          <h3>${icon('eye')}Pantau teks</h3>
          <p class="muted small">Gateway memeriksa setiap pesan CS & pelanggan. Yang cocok masuk menu <b>Pantau Chat</b> (hanya owner/admin) dan tetap tersimpan walau pesannya dihapus.</p>
          <div class="pa-list">${aturan.map((a) => `<div class="pa-row ${a.aktif ? '' : 'off'}" data-id="${a.id}">
              <label class="switch"><input type="checkbox" data-a="aktif" ${a.aktif ? 'checked' : ''}><span></span></label>
              <div class="pa-mid"><b>${esc(a.nama)}</b><small>${MODE[a.mode]} · ${SIAPA[a.siapa]}${a.mode === 'kata' ? ` · ${a.kata.length} kata` : a.mode === 'rekening' && a.kata.length ? ` · ${a.kata.length} pengecualian` : ''}</small>
                ${['kata', 'rekening'].includes(a.mode) && a.kata.length ? `<span class="pa-kata">${a.mode === 'rekening' ? '<small class="muted">abaikan baris berisi:</small> ' : ''}${a.kata.slice(0, 6).map((k) => `<code>${esc(k)}</code>`).join(' ')}${a.kata.length > 6 ? ' …' : ''}</span>` : ''}</div>
              <button class="btn sm" data-a="ubah">${icon('edit')}</button>
            </div>`).join('') || '<p class="muted small">Belum ada aturan. Mulai dari contoh di bawah.</p>'}</div>
          <div class="btn-row"><button class="btn primary sm" id="paAdd">${icon('plus')}Aturan baru</button>
            ${PRESET.filter((p) => !aturan.some((a) => a.nama === p.nama)).map((p, i) => `<button class="btn sm" data-preset="${PRESET.indexOf(p)}">+ ${esc(p.nama)}</button>`).join('')}</div>
        </div>
        <form class="card form" id="rek" style="align-self:start">
          <h3>Rekening resmi usaha</h3>
          <p class="muted small">Nomor rekening / e-wallet resmi. Aturan "Nomor rekening asing" tidak menandai nomor di daftar ini.</p>
          <label>Satu nomor per baris (angka saja)<textarea name="rek" rows="3" placeholder="7350441111&#10;1234567890">${esc((t.rekening_resmi || []).join('\n'))}</textarea></label>
          <button class="btn primary sm">Simpan rekening</button>
        </form>
    </div>
      <form class="card form mt" id="cl">
        <h3>${icon('award')}Aturan closing rate CS</h3>
        <p class="muted small">Terpisah dari Leads. Hasilnya di menu <b>Kinerja CS</b>, <b>Data Chat</b>, dan tanda golongan di <b>Inbox WA</b>. Semua kata: cukup <b>mengandung</b>, huruf besar-kecil sama saja.</p>
        <fieldset><legend>1. Chat mulai dihitung (Kinerja CS) jika…</legend>
          <label class="check"><input type="checkbox" name="semua" ${cfg.semua ? 'checked' : ''}><span><b>Semua chat baru dari pelanggan</b><small class="muted block">setiap pelanggan yang chat dihitung</small></span></label>
          <label class="check"><input type="checkbox" name="pakai_teks" ${cfg.teks.length && cfg.hitung_teks !== false ? 'checked' : ''}><span><b>Pesan pelanggan mengandung kata iklan</b><small class="muted block">daftar kata di kartu <b>Iklan</b> di bawah</small></span></label>
          <label class="check"><input type="checkbox" name="nama_tanggal" ${cfg.nama_tanggal ? 'checked' : ''}><span><b>Nama kontak mengandung tanggal</b><small class="muted block">centang hanya bila CS menyimpan kontak pelanggan dengan tanggal</small></span></label>
          <div class="tgl-contoh" id="tglBox" ${cfg.nama_tanggal || cfg.lama_nama_tanggal ? '' : 'hidden'}>
            <label>Contoh nama kontak di HP CS Anda<input id="tglContoh" value="${esc(cfg.contoh_nama || '')}" placeholder="ketik seperti CS menyimpan kontak"></label>
            <small id="tglHasil" class="muted"></small>
          </div>
        </fieldset>
        <fieldset><legend>2. Kata kunci golongan chat</legend>
          <div class="kw-urut"><small class="muted">Diperiksa berurutan:</small><span style="background:#F3F4F6;color:#374151">1 Abaikan</span>→<span class="tg jn-lama">2 Cust lama (pernah closing)</span>→<span class="tg jn-iklan">3 Iklan</span>→<span class="tg jn-organik">4 Organik (sisanya)</span></div>
          <div class="kw-grid">
            <div class="kw-card">
              <h4><i class="kw-dot" style="background:#9CA3AF"></i>Abaikan (tidak dihitung)</h4>
              <small class="muted">Kurir, supplier, lamaran kerja, spam…</small>
              <label>Pesan pelanggan mengandung<textarea name="abaikan_kata" rows="3" placeholder="paket untuk&#10;kurir&#10;lowongan">${esc(cfg.abaikan_kata.join('\n'))}</textarea></label>
              <label>Nama kontak di HP CS mengandung<textarea name="abaikan_nama_kata" rows="2" placeholder="kurir&#10;supplier">${esc(cfg.abaikan_nama_kata.join('\n'))}</textarea></label>
              <label>Nomor HP (satu per baris, boleh diberi nama)<textarea name="abaikan_nomor" rows="3" placeholder="0812 3456 7890 = Kurir JNE&#10;6285712345678 = Supplier kain">${esc((cfg.abaikan_nomor || []).map((x) => { const [n, ...l] = String(x).split('|'); return l.length ? `${n} = ${l.join('|')}` : n; }).join('\n'))}</textarea></label>
            </div>
            <div class="kw-card">
              <h4><i class="kw-dot" style="background:#7C5CE0"></i>Cust lama</h4>
              <small class="muted">Otomatis: <b>pernah closing</b> sebelumnya (dari iklan maupun organik).</small>
              <label class="check"><input type="checkbox" name="lama_leads" ${cfg.lama_leads ? 'checked' : ''}><span>Pernah <b>lunas</b> di menu Leads</span></label>
              <label class="check"><input type="checkbox" name="lama_nama_tanggal" ${cfg.lama_nama_tanggal ? 'checked' : ''}><span>Nama kontak <b>mengandung tanggal</b><small class="muted block">hanya bila CS menyimpan kontak dengan tanggal</small></span></label>
              <label>Pesan pertama mengandung<textarea name="lama_kata" rows="2" placeholder="order lagi&#10;langganan&#10;seperti biasa">${esc(cfg.lama_kata.join('\n'))}</textarea></label>
              <label>Nama kontak mengandung<textarea name="lama_nama_kata" rows="2" placeholder="member&#10;lgn">${esc(cfg.lama_nama_kata.join('\n'))}</textarea></label>
            </div>
            <div class="kw-card">
              <h4><i class="kw-dot" style="background:#2563EB"></i>Cust baru iklan</h4>
              <small class="muted">Otomatis: chat dari iklan CTWA atau membawa kode promo landing page. Chat organik yang kemudian membawa tanda iklan ikut jadi iklan.</small>
              <label>Pesan pertama mengandung (teks iklan)<textarea name="teks" rows="3" placeholder="${esc(KATA.teksIklan || 'Halo, saya mau tanya promo')}">${esc(cfg.teks.join('\n'))}</textarea></label>
              <label class="check"><input type="checkbox" name="iklan_teks" ${cfg.iklan_teks ? 'checked' : ''}><span>Pakai kata di atas untuk golongan <b>Iklan</b></span></label>
            </div>
            <div class="kw-card">
              <h4><i class="kw-dot" style="background:#16A34A"></i>Closing (format order dari CS)</h4>
              <small class="muted">Dihitung closing & 1 orderan setiap CS mengirim pesan ini.</small>
              <div class="fo-list" id="foList"></div>
              <button type="button" class="btn sm fo-tambah" id="foTambah">${icon('plus')}Tambah format lain (atau)</button>
              <div class="fo-uji"><label>Uji pesan<textarea id="foUji" rows="2" placeholder="Tempel contoh formulir / format order di sini"></textarea></label>
                <label>Dikirim oleh<select id="foUjiOleh"><option value="cs">CS</option><option value="pelanggan">Pelanggan</option></select></label></div>
              <small id="foHasil" class="muted"></small>
              <label>Penanda nomor order (satu per baris)<textarea name="order_ref" rows="2" placeholder="No. Order">${esc((cfg.order_ref || ['No. Order', 'No Order', 'Nomor Order', 'Order ID', 'No. Invoice', 'Invoice']).join('\n'))}</textarea></label>
              <small class="muted">Format order dengan nomor order yang sama (kirim ulang, reschedule, ubah layanan) tetap dihitung 1 orderan.</small>
            </div>
          </div>
          <label>Chat dihitung masuk lagi (kunjungan baru) jika pelanggan diam minimal
            <span class="inline-num"><input name="jeda_hari" type="number" min="1" max="60" value="${esc(cfg.jeda_hari)}"> hari</span></label>
          <label>Chat belum closing tetap golongan awalnya (iklan tetap iklan) bila chat lagi dalam
            <span class="inline-num"><input name="iklan_lanjut_hari" type="number" min="1" max="120" value="${esc(cfg.iklan_lanjut_hari || 30)}"> hari</span></label>
        </fieldset>
        <fieldset><legend>Kecepatan balas CS</legend>
          <small class="muted">Salam otomatis / balas cepat WhatsApp Business tidak dihitung sebagai balasan CS.</small>
          <label>Abaikan balasan CS yang berisi<textarea name="balas_auto" rows="2" placeholder="Terima kasih telah menghubungi&#10;Halo, selamat datang di">${esc((cfg.balas_auto || []).join('\n'))}</textarea></label>
          <label>Abaikan juga balasan yang terkirim kurang dari … detik setelah pesan pelanggan
            <span class="inline-num"><input name="balas_auto_detik" type="number" min="0" max="120" value="${esc(cfg.balas_auto_detik || 0)}"> detik</span></label>
          <small class="muted">0 = mati. Saran 5 detik bila memakai salam otomatis.</small>
          <label class="check"><input type="checkbox" name="jk_aktif" ${cfg.jam_kerja?.aktif ? 'checked' : ''}><span><b>Hitung waktu balas hanya di jam kerja CS</b><small class="muted block">chat jam 22.00 yang dibalas 08.05 dihitung 5 menit, bukan 10 jam</small></span></label>
          <div class="jk-row">
            <label>Mulai<input name="jk_mulai" type="time" value="${esc(cfg.jam_kerja?.mulai || '08:00')}"></label>
            <label>Selesai<input name="jk_selesai" type="time" value="${esc(cfg.jam_kerja?.selesai || '21:00')}"></label>
            <label>Zona waktu<select name="jk_zona">${[['Asia/Jakarta', 'WIB'], ['Asia/Makassar', 'WITA (Bali, Makassar)'], ['Asia/Jayapura', 'WIT']].map(([v, l]) => `<option value="${v}" ${(cfg.jam_kerja?.zona || 'Asia/Jakarta') === v ? 'selected' : ''}>${l}</option>`).join('')}</select></label>
          </div>
          <label>Pesan pelanggan yang artinya <b>chat sudah selesai</b> (tidak dihitung menunggu balasan)
            <textarea name="penutup" rows="4">${esc((cfg.penutup?.length ? cfg.penutup : PENUTUP).join('\n'))}</textarea></label>
          <small class="muted">Satu per baris. Cocok bila pesan terakhir pelanggan hanya berisi kata ini (+ "kak", emoji, dll.), tanpa tanda tanya. Stiker & emoji saja juga dianggap selesai. CS juga bisa menekan <b>Tandai selesai</b> di Inbox WA.</small>
        </fieldset>
        <fieldset><legend>3. Coba aturan</legend>
          <div class="row2"><label>Pesan pertama pelanggan<input id="kwPesan" placeholder="mis. Halo kak mau order lagi"></label>
            <label>Nama kontak di HP CS<input id="kwNama" placeholder="mis. Budi member 9/12"></label></div>
          <div id="kwHasil" class="muted small">Ketik contoh pesan untuk melihat golongannya.</div>
        </fieldset>
        <p class="muted small">Tanda format WhatsApp (*tebal*, _miring_, ~coret~) diabaikan saat mencocokkan kata.</p>
        <div class="btn-row"><button class="btn primary">Simpan aturan closing</button>
          <button type="button" class="btn" id="clUlang">${icon('sync')}Hitung ulang closing 30 hari</button></div>
      </form>`;
    $('#clUlang', el).onclick = async (e) => {
      const b = e.currentTarget; b.disabled = true;
      try {
        const r = await api.hitungUlangClosing(t.id, 30);
        toast(r.order || r.closing_rate ? `Selesai: ${r.order} order baru & ${r.closing_rate} closing ditambahkan` : 'Selesai: tidak ada closing yang terlewat');
      } catch (err) { toast(/function|does not exist/i.test(err.message) ? 'Jalankan update-1.36.sql dulu' : err.message, 'err'); }
      b.disabled = false;
    };

    $('#paAdd', el).onclick = () => ubah({ nama: '', mode: 'kata', siapa: 'cs', kata: [], aktif: true });
    $$('[data-preset]', el).forEach((b) => (b.onclick = async () => {
      try { aturan.push(await api.simpanAturan({ tenant_id: t.id, aktif: true, ...PRESET[b.dataset.preset] })); toast('Aturan ditambahkan'); draw(); } catch (e) { toast(e.message, 'err'); }
    }));
    $$('.pa-row', el).forEach((r) => {
      const a = aturan.find((x) => x.id === r.dataset.id);
      r.querySelector('[data-a=aktif]').onchange = async (e) => {
        try { await api.simpanAturan({ id: a.id, aktif: e.target.checked }); a.aktif = e.target.checked; r.classList.toggle('off', !a.aktif); } catch (err) { toast(err.message, 'err'); }
      };
      r.querySelector('[data-a=ubah]').onclick = () => ubah(a);
    });
    $('#rek', el).onsubmit = async (e) => {
      e.preventDefault();
      const rek = baris(e.target.rek.value).map((x) => x.replace(/\D/g, '')).filter((x) => x.length >= 6);
      try { await api.updateTenant(t.id, { rekening_resmi: rek }); t.rekening_resmi = rek; toast('Tersimpan'); } catch (err) { toast(err.message, 'err'); }
    };
    $('#cl', el).onsubmit = async (e) => {
      e.preventDefault();
      const f = e.target;
      const baru = { semua: f.semua.checked, teks: baris(f.teks.value), nama_tanggal: f.nama_tanggal.checked, order_grup: grupOrder(), order: [...new Set(grupOrder().flatMap((g) => g.kata))], order_ref: baris(f.order_ref.value), order_mode: 'semua',
        jeda_hari: Math.min(60, Math.max(1, Number(f.jeda_hari.value) || 3)), lama_leads: f.lama_leads.checked, lama_nama_tanggal: f.lama_nama_tanggal.checked, iklan_teks: f.iklan_teks.checked,
        lama_kata: baris(f.lama_kata.value), lama_nama_kata: baris(f.lama_nama_kata.value), abaikan_kata: baris(f.abaikan_kata.value), abaikan_nama_kata: baris(f.abaikan_nama_kata.value),
        abaikan_nomor: baris(f.abaikan_nomor.value).map((x) => {
          const m = x.match(/^\s*([+\d][\d\s().-]*\d)\s*(?:[=|:]\s*|-\s+|\s+)?(.*)$/);
          if (!m) return null;
          const n = m[1].replace(/\D/g, '').replace(/^0/, '62').replace(/^8/, '628');
          const lbl = m[2].replace(/\|/g, '/').trim();
          return n.length >= 8 ? (lbl ? `${n}|${lbl}` : n) : null;
        }).filter(Boolean),
        balas_auto: baris(f.balas_auto.value), penutup: baris(f.penutup.value), jam_kerja: { aktif: f.jk_aktif.checked, mulai: f.jk_mulai.value || '08:00', selesai: f.jk_selesai.value || '21:00', zona: f.jk_zona.value }, contoh_nama: ($('#tglContoh', el)?.value || '').trim(), balas_auto_detik: Math.min(120, Math.max(0, Number(f.balas_auto_detik.value) || 0)),
        iklan_lanjut_hari: Math.min(120, Math.max(1, Number(f.iklan_lanjut_hari.value) || 30)) };
      baru.hitung_teks = f.pakai_teks.checked;   // teks iklan dipakai untuk "mulai dihitung" hanya bila dicentang
      if (f.pakai_teks.checked && !baru.teks.length) { toast('Isi kata iklan di kartu Iklan, atau hilangkan centang nomor 1', 'err'); return; }
      if (baru.jam_kerja?.aktif && baru.jam_kerja.selesai <= baru.jam_kerja.mulai) { toast('Jam selesai harus lebih dari jam mulai', 'err'); return; }
      if (!baru.semua && !baru.hitung_teks && !baru.nama_tanggal) { toast('Pilih minimal satu cara chat dihitung (nomor 1)', 'err'); return; }
      if (!baru.order.length) { toast('Isi kata format order', 'err'); return; }
      try { await api.updateTenant(t.id, { closing_cfg: baru }); t.closing_cfg = baru; Object.assign(cfg, baru); toast('Aturan closing disimpan'); } catch (err) { toast(err.message, 'err'); }
    };
    const coba = () => {
      const f = $('#cl', el), p = $('#kwPesan', el).value, n = $('#kwNama', el).value, out = $('#kwHasil', el);
      if (!p && !n) { out.innerHTML = 'Ketik contoh pesan untuk melihat golongannya.'; return; }
      const c = { teks: baris(f.teks.value), iklan_teks: f.iklan_teks.checked, lama_nama_tanggal: f.lama_nama_tanggal.checked,
        lama_kata: baris(f.lama_kata.value), lama_nama_kata: baris(f.lama_nama_kata.value), abaikan_kata: baris(f.abaikan_kata.value), abaikan_nama_kata: baris(f.abaikan_nama_kata.value) };
      const g = golongan(p, n, c);
      out.innerHTML = `<span class="tg ${g.cls}">${g.label}</span> <span class="muted">${esc(g.alasan)}</span>`;
    };
    { const fc = $('#cl', el), box = $('#tglBox', el), inp = $('#tglContoh', el), out = $('#tglHasil', el);
      const cek = () => {
        box.hidden = !(fc.nama_tanggal.checked || fc.lama_nama_tanggal.checked);
        const v = inp.value.trim();
        out.innerHTML = !v ? 'Ketik satu contoh supaya terlihat apakah tanggalnya dikenali.' : adaTanggal(v)
          ? `<span class="ok-txt">${icon('check')}Tanggal dikenali</span>` : '<span class="bad-txt">Tanggal tidak dikenali. Pakai format seperti 9/12, 12 Des, des26, atau 2026-12-09 — atau matikan centang ini dan isi <b>Nama kontak mengandung</b>.</span>';
      };
      fc.nama_tanggal.addEventListener('change', cek); fc.lama_nama_tanggal.addEventListener('change', cek); inp.oninput = cek; cek(); }
    // ---- format order: Format 1 ATAU Format 2 ... (semua kata dalam satu format harus ada) ----
    const keObj = (g) => (Array.isArray(g) ? { kata: g.slice(), oleh: 'cs', wajib: [] } : { kata: [...(g.kata || [])], oleh: g.oleh || 'cs', wajib: [...(g.wajib || [])] });
    let grup = Array.isArray(cfg.order_grup) && cfg.order_grup.length ? cfg.order_grup.map(keObj)
      : cfg.order_mode === 'salah_satu' ? cfg.order.map((k) => keObj([k])) : [keObj(cfg.order.slice())];
    if (!grup.length) grup = [keObj([])];
    const foList = $('#foList', el);
    const ambilGrup = () => {
      $$('.fo-item', foList).forEach((it) => {
        const i = Number(it.dataset.i);
        grup[i] = { kata: baris(it.querySelector('[data-k=kata]').value), oleh: it.querySelector('[data-k=oleh]').value, wajib: baris(it.querySelector('[data-k=wajib]').value.replace(/,/g, '\n')) };
      });
    };
    const grupOrder = () => { ambilGrup(); return grup.filter((g) => g.kata.length); };
    const isianTerisi = (teks, label) => {
      const lb = rapi(label).trim(); if (!lb) return true;
      const pola = new RegExp('(?:^|\\s)' + lb.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '\\s*:?\\s*(.*)$');
      return String(teks || '').replace(/[*_~`]/g, '').split('\n').some((b) => {
        const m = b.toLowerCase().match(pola); if (!m) return false;
        let v = m[1];
        if (/^[a-z.]+( [a-z.]+){0,2}\s*:/.test(v)) return false;
        v = v.replace(/\s+[a-z.]+( [a-z.]+){0,2}\s*:.*$/, '');
        return v.replace(/[^a-z0-9]/g, '').length >= 2;
      });
    };
    const OLEH = { cs: 'CS', pelanggan: 'Pelanggan', semua: 'CS atau pelanggan' };
    const ujiOrder = () => {
      const p = $('#foUji', el).value, siapa = $('#foUjiOleh', el).value, out = $('#foHasil', el);
      if (!p.trim()) { out.innerHTML = 'Tempel contoh pesan untuk melihat apakah dihitung closing.'; return; }
      const r = rapi(p); const g = grupOrder();
      const alasan = g.map((k) => {
        if (!(k.oleh === 'semua' || k.oleh === siapa)) return `hanya dihitung bila dikirim ${OLEH[k.oleh]}`;
        const kurang = k.kata.filter((x) => !r.includes(rapi(x).trim()));
        if (kurang.length) return 'kurang: ' + kurang.map((x) => '"' + esc(x) + '"').join(', ');
        const kosong = k.wajib.filter((x) => !isianTerisi(p, x));
        if (kosong.length) return 'isian belum terisi: ' + kosong.map((x) => '"' + esc(x) + '"').join(', ');
        return '';
      });
      const i = alasan.indexOf('');
      out.innerHTML = i >= 0 ? `<span class="ok-txt">${icon('check')}Dihitung closing · cocok dengan Format ${i + 1}</span>`
        : `<span class="bad-txt">Tidak dihitung closing.${alasan.map((a, j) => ` Format ${j + 1}: ${a}.`).join('')}</span>`;
    };
    const drawFo = () => {
      foList.innerHTML = grup.map((g, i) => `${i ? '<div class="fo-atau"><span>ATAU</span></div>' : ''}
        <div class="fo-item" data-i="${i}"><div class="fo-top"><b>Format ${i + 1}</b>${grup.length > 1 ? `<button type="button" class="btn sm ghost" data-fo-hapus="${i}">${icon('trash')}Hapus</button>` : ''}</div>
        <textarea data-k="kata" rows="3" placeholder="${i ? 'Formulir Pemesanan&#10;Rincian Order' : 'FORMAT ORDER&#10;Nama&#10;Alamat'}">${esc(g.kata.join('\n'))}</textarea>
        <small class="muted">Satu kata/kalimat per baris · semua harus ada di pesan</small>
        <div class="fo-opsi">
          <label>Dikirim oleh<select data-k="oleh">${Object.entries(OLEH).map(([k, v]) => `<option value="${k}" ${g.oleh === k ? 'selected' : ''}>${v}</option>`).join('')}</select></label>
          <label>Isian wajib terisi<input data-k="wajib" value="${esc(g.wajib.join(', '))}" placeholder="mis. Nama"></label>
        </div>
        <small class="muted">Isian wajib: formulir kosong (mis. "Nama :" belum diisi) tidak dihitung closing. Kosongkan bila tidak perlu.</small></div>`).join('');
      $$('[data-fo-hapus]', foList).forEach((b) => (b.onclick = () => { ambilGrup(); grup.splice(Number(b.dataset.foHapus), 1); drawFo(); ujiOrder(); }));
    };
    drawFo(); ujiOrder();
    $('#foTambah', el).onclick = () => { ambilGrup(); grup.push(keObj([])); drawFo(); foList.querySelector(`.fo-item[data-i="${grup.length - 1}"] textarea`).focus(); };
    foList.addEventListener('input', ujiOrder); foList.addEventListener('change', ujiOrder); $('#foUji', el).oninput = ujiOrder; $('#foUjiOleh', el).onchange = ujiOrder;
    $('#kwPesan', el).oninput = coba; $('#kwNama', el).oninput = coba; $('#cl', el).addEventListener('input', (e) => { if (e.target.tagName === 'TEXTAREA' || e.target.type === 'checkbox') coba(); });
  };

  const ubah = (a) => {
    const m = modal(a.id ? 'Ubah aturan pantau' : 'Aturan pantau baru', `<form class="form" id="paf">
      <label>Nama aturan<input name="nama" required maxlength="60" value="${esc(a.nama)}" placeholder="mis. Transfer ke rekening pribadi"></label>
      <div class="row2"><label>Jenis<select name="mode">${Object.entries(MODE).map(([k, v]) => `<option value="${k}" ${a.mode === k ? 'selected' : ''}>${v}</option>`).join('')}</select></label>
        <label>Pesan yang diperiksa<select name="siapa">${Object.entries(SIAPA).map(([k, v]) => `<option value="${k}" ${a.siapa === k ? 'selected' : ''}>${v}</option>`).join('')}</select></label></div>
      <label id="pafKata">Kata / kalimat (satu per baris, huruf besar-kecil sama saja)<textarea name="kata" rows="5" placeholder="transfer ke saya&#10;rekening saya">${esc(a.kata.join('\n'))}</textarea></label>
      <p class="muted small" id="pafInfo"></p>
      <div class="btn-row"><button class="btn primary">Simpan</button>${a.id ? '<button type="button" class="btn danger-ghost" id="pafDel">Hapus aturan</button>' : ''}</div></form>`);
    const f = m.el.querySelector('#paf');
    const sync = () => {
      const md = f.mode.value;
      f.querySelector('#pafKata').hidden = !['kata', 'regex', 'rekening'].includes(md);
      f.kata.placeholder = md === 'rekening' ? 'no. order\nresi\ninvoice' : 'transfer ke saya\nrekening saya';
      f.querySelector('#pafKata').firstChild.textContent = md === 'rekening' ? 'Abaikan baris yang mengandung (satu per baris), mis. No. Order, Resi, Invoice' : 'Kata / kalimat (satu per baris, huruf besar-kecil sama saja)';
      f.querySelector('#pafInfo').textContent = { kata: 'Pesan yang mengandung salah satu kata di atas akan ditandai.', regex: 'Isi 1 pola regex di baris pertama (untuk pengguna lanjutan).',
        rekening: 'Menandai deretan 10–16 angka selain nomor HP, rekening resmi, dan kode yang menempel huruf (mis. TBN-0912-006972). Baris yang berisi kata pengecualian di atas tidak diperiksa.', hapus: 'Menandai pesan yang dihapus "untuk semua orang". Isi pesan aslinya tetap tersimpan.' }[md];
    };
    f.mode.onchange = sync; sync();
    f.onsubmit = async (e) => {
      e.preventDefault();
      const kata = ['kata', 'regex', 'rekening'].includes(f.mode.value) ? (f.mode.value === 'regex' ? [f.kata.value.split('\n')[0].trim()] : baris(f.kata.value)) : [];
      if (['kata', 'regex'].includes(f.mode.value) && !kata.filter(Boolean).length) { toast('Isi minimal satu kata', 'err'); return; }
      const row = { nama: f.nama.value.trim(), mode: f.mode.value, siapa: f.siapa.value, kata };
      try {
        const hasil = await api.simpanAturan(a.id ? { id: a.id, ...row } : { tenant_id: t.id, aktif: true, ...row });
        if (a.id) Object.assign(a, hasil || row); else aturan.push(hasil);
        m.close(); toast('Tersimpan'); draw();
      } catch (err) { toast(err.message, 'err'); }
    };
    const del = m.el.querySelector('#pafDel');
    if (del) del.onclick = async () => {
      if (!confirm('Hapus aturan ini? Temuan lama tetap tersimpan.')) return;
      try { await api.hapusAturan(a.id); aturan = aturan.filter((x) => x.id !== a.id); m.close(); draw(); } catch (err) { toast(err.message, 'err'); }
    };
  };
  draw();
}

// ---------------------------------------------------------------- Notifikasi Telegram (v1.24.0)
async function notifTab(el, ctx) {
  const t = ctx.state.tenant;
  el.innerHTML = '<div class="loading">Memuat…</div>';
  let gw, tujuan;
  try { [gw, tujuan] = await Promise.all([api.gatewayStatus(), api.tgTujuan(t.id)]); }
  catch (e) { el.innerHTML = `<div class="note bad"><div>${esc(e.message)}. Jalankan update-1.23.sql dulu.</div></div>`; return; }
  const bot = gw?.bot;
  const cfg = { pantau: true, putus: true, lambat_menit: 0, ...(t.notif_cfg || {}) };
  const pro = isPro(t);
  const link = (jenis) => `https://t.me/${bot}?${jenis}=${t.tg_kode}`;
  el.innerHTML = `<div class="grid2 g-top">
    <div class="stack">
      <div class="card">
        <h3>${icon('send')}Hubungkan Telegram</h3>
        ${!bot ? `<div class="note warn"><div><b>Bot Telegram belum aktif di gateway.</b> Buat bot di @BotFather, isi <code>TELEGRAM_BOT_TOKEN</code> di file <code>.env</code> gateway (VPS), lalu jalankan ulang gateway. Panduan ada di README gateway bagian 4.</div></div>` : `
        <div class="tg-step"><span class="num">1</span><div class="grow"><b>Kode bisnis</b>
          <div class="kode-box mt-s">${t.tg_kode ? `<code>${esc(t.tg_kode)}</code><button class="btn sm" data-copy="/start ${esc(t.tg_kode)}">${icon('copy')}Salin</button>` : ''}
            <button class="btn sm" id="tgKode">${icon('sync')}${t.tg_kode ? 'Ganti kode' : 'Buat kode'}</button></div></div></div>
        ${t.tg_kode ? `<div class="tg-step mt"><span class="num">2</span><div class="grow"><b>Buka bot @${esc(bot)}</b>
          <div class="btn-row mt-s"><a class="btn tg" href="${link('start')}" target="_blank" rel="noopener">${icon('send')}Hubungkan Telegram saya</a>
            <a class="btn" href="${link('startgroup')}" target="_blank" rel="noopener">${icon('team')}Tambah ke grup</a></div>
          <small class="muted">Tekan <b>Start</b> di Telegram. Untuk grup: pilih grupnya, lalu kirim <code>/start ${esc(t.tg_kode)}</code> di grup bila bot tidak membalas.</small></div></div>
        <div class="tg-step mt"><span class="num">3</span><div class="grow"><b>Tunggu balasan "✅ Terhubung"</b> lalu klik <a href="#" id="tgMuat">muat ulang daftar</a>.</div></div>` : ''}`}
      </div>
      <div class="card">
        <h3>${icon('bell')}Tujuan notifikasi</h3>
        <div class="tg-list">${tujuan.map((x) => `<div class="tg-row ${x.aktif ? '' : 'off'}" data-id="${x.id}">
            <label class="switch"><input type="checkbox" data-a="aktif" ${x.aktif ? 'checked' : ''}><span></span></label>
            <div class="grow"><b>${esc(x.nama || x.chat_id)}</b><small>${String(x.chat_id).startsWith('-') ? 'Grup' : 'Pribadi'} · sejak ${waktu(x.created_at)}</small></div>
            <button class="btn sm danger-ghost" data-a="hapus" title="Hapus">${icon('trash')}</button></div>`).join('') || '<p class="muted small">Belum ada chat Telegram yang terhubung.</p>'}</div>
      </div>
    </div>
    <form class="card form" id="nf">
      <h3>${icon('bell')}Kirim notifikasi saat…</h3>
      <label class="check"><input type="checkbox" name="putus" ${cfg.putus ? 'checked' : ''}><span><b>Nomor WA terputus / tersambung lagi</b><small class="muted block">Chat tidak tercatat selama nomor terputus. Dikirim setelah 5 menit terputus.</small></span></label>
      <label class="check ${pro ? '' : 'off'}"><input type="checkbox" name="pantau" ${cfg.pantau ? 'checked' : ''} ${pro ? '' : 'disabled'}><span><b>Ada temuan Pantau Chat</b><small class="muted block">mis. CS mengirim rekening asing atau menghapus pesan. Dicek tiap menit.</small></span></label>
      <label class="${pro ? '' : 'off'}">Chat pelanggan belum dibalas lebih dari
        <select name="lambat" ${pro ? '' : 'disabled'}>${[[0, 'Jangan kirim'], [10, '10 menit'], [15, '15 menit'], [30, '30 menit'], [60, '1 jam'], [120, '2 jam']].map(([v, l]) => `<option value="${v}" ${Number(cfg.lambat_menit) === v ? 'selected' : ''}>${l}</option>`).join('')}</select></label>
      <p class="muted small">Satu chat hanya diingatkan sekali sampai pelanggan mengirim pesan baru.</p>
      <button class="btn primary">Simpan</button>
    </form>
  </div>`;
  bindCopy(el);
  const ulang = () => notifTab(el, ctx);
  const kb = $('#tgKode', el);
  if (kb) kb.onclick = async () => {
    if (t.tg_kode && !confirm('Ganti kode? Chat yang sudah terhubung tetap menerima notifikasi.')) return;
    try { t.tg_kode = await api.buatKodeTelegram(t.id); ulang(); } catch (e) { toast(e.message, 'err'); }
  };
  const mu = $('#tgMuat', el); if (mu) mu.onclick = (e) => { e.preventDefault(); ulang(); };
  $$('.tg-row', el).forEach((r) => {
    r.querySelector('[data-a=aktif]').onchange = async (e) => { try { await api.tgAktif(r.dataset.id, e.target.checked); r.classList.toggle('off', !e.target.checked); } catch (err) { toast(err.message, 'err'); } };
    r.querySelector('[data-a=hapus]').onclick = async () => { if (!confirm('Hapus tujuan ini?')) return; try { await api.tgHapus(r.dataset.id); ulang(); } catch (err) { toast(err.message, 'err'); } };
  });
  $('#nf', el).onsubmit = async (e) => {
    e.preventDefault();
    const f = e.target;
    const baru = { putus: f.putus.checked, pantau: f.pantau.checked, lambat_menit: Number(f.lambat.value) || 0 };
    try { await api.updateTenant(t.id, { notif_cfg: baru }); t.notif_cfg = baru; toast('Tersimpan'); } catch (err) { toast(err.message, 'err'); }
  };
}

// ---------------------------------------------------------------- Langganan (Mayar) (v1.24.0)
export async function langgananTab(el, ctx) {
  const t = ctx.state.tenant;
  el.innerHTML = '<div class="loading">Memuat…</div>';
  let paket, tagihan, tingkat, bonus;
  try { [paket, tagihan, tingkat, bonus] = await Promise.all([api.hargaPaket(), api.tagihan(t.id), api.tingkatPaket(), api.bonus(t.id)]); }
  catch (e) { el.innerHTML = `<div class="note bad"><div>${esc(e.message)}. Jalankan update-1.31.sql dulu.</div></div>`; return; }
  paket = paket.filter((p) => p.tingkat && p.hari >= 30);
  tingkat = tingkat.filter((k) => k.aktif !== false && paket.some((p) => p.tingkat === k.kode));
  const pro = isPro(t);
  const sisa = t.plan_until ? Math.ceil((Date.parse(t.plan_until) - Date.now()) / 864e5) : null;
  const rp = (n) => 'Rp' + Number(n || 0).toLocaleString('id-ID');
  const STATUS = { menunggu: ['warn', 'Menunggu bayar'], lunas: ['ok', 'Lunas'], batal: ['', 'Batal'] };
  const namaTk = tingkat.find((k) => k.kode === t.tingkat)?.nama || (pro ? 'Aktif' : '');
  const DUR = [[1, '1 bulan'], [3, '3 bulan'], [6, '6 bulan'], [12, '1 tahun']].filter(([b]) => paket.some((p) => p.bulan === b));
  let bulan = DUR.some(([b]) => b === 12) ? 12 : DUR[0]?.[0];
  let pilih = tingkat.some((k) => k.kode === t.tingkat) ? t.tingkat : (tingkat[1] || tingkat[0])?.kode;
  // paket yang dipilih di landing page
  try {
    const [k, b] = String(localStorage.getItem('ld_paket_pilihan') || '').split('_');
    if (!pro && tingkat.some((x) => x.kode === k)) { pilih = k; if (DUR.some(([d]) => d === Number(b))) bulan = Number(b); }
  } catch { /* abaikan */ }
  const fiturList = (k) => [
    [true, `${k.batas_wa ? `${k.batas_wa} nomor WA CS` : 'Nomor WA CS tanpa batas'}${k.batas_bisnis > 1 ? ' per bisnis' : ''}`],
    [k.batas_bisnis > 1, k.batas_bisnis > 1 ? `Bisa tambah bisnis (maks. ${k.batas_bisnis})` : 'Tambah bisnis'],
    [true, 'Semua fitur: Inbox, Leads, Data Chat, Pantau, Kinerja, CAPI'],
    [k.grup, 'Grup konsultasi tools & iklan'],
    [k.grup, 'Dibantu pasang via Zoom'],
    [k.zoom_iklan, 'Zoom teknik iklan Meta terbaru'],
    [k.api, 'Akses API (ERP / sistem lain)'],
  ];
  const BONUS = [['grup', 'Grup konsultasi tools & iklan', 'Gabung grup', 'team'], ['pasang', 'Dibantu pasang via Zoom', 'Jadwalkan', 'chat'], ['zoom', 'Zoom teknik iklan Meta terbaru', 'Ikuti kelas', 'pulse']];
  const adaBonus = BONUS.some(([k]) => bonus?.[k]?.url || bonus?.[k]?.tg);
  const ST_GRUP = { bergabung: ['ok', 'Sudah bergabung'], diundang: ['info', 'Link terkirim di Telegram'], dikeluarkan: ['', 'Dikeluarkan (langganan habis)'], keluar: ['', 'Sudah keluar'] };
  const tombolBonus = (k, b) => k === 'grup' && bonus.grup?.tg
    ? `${bonus.grup.status && ST_GRUP[bonus.grup.status] ? `<span class="badge ${ST_GRUP[bonus.grup.status][0]}">${ST_GRUP[bonus.grup.status][1]}</span>` : ''}
       ${bonus.grup.status === 'bergabung' ? '' : `<button type="button" class="btn sm primary" id="gabungTg">${icon('send')}Gabung grup Telegram</button>`}`
    : `<a class="btn sm primary" href="${esc(bonus[k].url)}" target="_blank" rel="noopener">${b}</a>`;
  el.innerHTML = `<div class="stack">
    ${terkunci() ? `<div class="kunci-bisnis card">${icon('lock')}<h2>${t.plan_until && !t.perlu_aktivasi ? 'Perpanjang langganan' : 'Pilih paket langganan'}</h2><p>Minimal 1 bulan. Setelah pembayaran diterima, semua menu langsung terbuka.</p></div>` : ''}
    <div class="status-paket ${pro ? '' : 'free'}">${icon(pro ? 'award' : 'lock')}<div class="grow">
      <b>${pro ? `Paket ${esc(namaTk)}` : 'Belum berlangganan'}</b>
      <small>${pro ? (sisa != null ? `Aktif sampai ${new Date(t.plan_until).toLocaleDateString('id-ID', { day: 'numeric', month: 'long', year: 'numeric' })} · sisa ${sisa} hari` : 'Aktif tanpa batas waktu') : 'Pilih paket di bawah untuk membuka semua menu'}</small></div></div>
    ${pro && adaBonus ? `<div class="card"><h3>${icon('award')}Bonus paket Anda</h3><div class="bonus-list">${BONUS.filter(([k]) => bonus[k]?.url || bonus[k]?.tg).map(([k, l, b, ic]) => `
      <div class="bonus-row"><span class="bonus-ic">${icon(ic)}</span><div class="grow"><b>${l}</b>${bonus[k].ket ? `<small>${esc(bonus[k].ket)}</small>` : ''}${k === 'grup' && bonus.grup?.tg ? '<small>Link pribadi dari bot, berlaku selama langganan aktif.</small>' : ''}</div>
        ${tombolBonus(k, b)}</div>`).join('')}</div></div>` : ''}
    ${t.induk_id ? `<div class="note"><div>Bisnis ini termasuk langganan <b>${esc(namaTk)}</b> bisnis utama Anda. Masa aktifnya mengikuti bisnis utama, jadi perpanjang dari bisnis utama.</div></div>` : `
    <form class="card form" id="bf">
      <h3>${icon('card')}${pro ? 'Perpanjang / ganti paket' : 'Pilih paket'}</h3>
      <div class="seg dur-seg" id="dur">${DUR.map(([b, l]) => `<button type="button" data-b="${b}">${l}</button>`).join('')}</div>
      <div class="tk-grid" id="tkGrid"></div>
      ${Number(t.biaya_tambahan) ? `<div class="note warn"><div>Tagihan pertama ditambah <b>biaya aktivasi ${rp(t.biaya_tambahan)}</b> (sekali bayar).</div></div>` : ''}
      <label>Nomor HP untuk tagihan<input name="hp" required inputmode="tel" placeholder="08xxxxxxxxxx"></label>
      <div id="lgPromoHint"></div>
      <div class="bl-kode"><label class="fi"><span class="fi-ic">${icon('tag')}</span><input name="promo" maxlength="20" placeholder="Kode promo (opsional)" autocomplete="off"></label><button type="button" class="btn" id="lgPakai">Pakai</button></div>
      <div class="bl-ringkas" id="lgRingkas"></div>
      <p class="muted small">Bayar lewat Mayar (QRIS, transfer bank, e-wallet). Masa aktif ditambahkan dari tanggal berakhir sekarang, jadi sisa hari tidak hilang. Ganti paket berlaku sejak pembayaran diterima.</p>
      <button class="btn primary" id="bayarBtn">${icon('card')}Bayar sekarang</button>
    </form>`}
    <div class="card"><h3>Riwayat tagihan</h3>
      ${tagihan.length ? `<div class="tbl-wrap"><table class="tbl"><thead><tr><th>Tanggal</th><th>Paket</th><th>Jumlah</th><th>Status</th><th></th></tr></thead><tbody>
        ${tagihan.map((g) => `<tr><td>${waktu(g.created_at)}</td><td>${esc(g.nama_paket || g.paket)}</td><td>${rp(g.harga)}</td>
          <td><span class="badge ${STATUS[g.status]?.[0] || ''}">${STATUS[g.status]?.[1] || g.status}</span></td>
          <td>${g.status === 'menunggu' ? `${g.link && g.link !== '#' ? `<a class="btn sm" href="${esc(g.link)}" target="_blank" rel="noopener">Bayar</a> ` : ''}<button class="btn sm" data-cek="${g.id}">Cek</button>` : ''}</td></tr>`).join('')}
      </tbody></table></div>` : '<p class="muted small">Belum ada tagihan.</p>'}
    </div>
  </div>`;
  const gambarPaket = () => {
    const grid = $('#tkGrid', el); if (!grid) return;
    $$('#dur button', el).forEach((b) => b.classList.toggle('on', Number(b.dataset.b) === bulan));
    grid.innerHTML = tingkat.map((k) => {
      const p = paket.find((x) => x.tingkat === k.kode && x.bulan === bulan), p1 = paket.find((x) => x.tingkat === k.kode && x.bulan === 1);
      return `<label class="tk-card ${p ? '' : 'off'} ${k.kode === 'growth' ? 'rekom' : ''}">
        <input type="radio" name="tk" value="${k.kode}" ${k.kode === pilih && p ? 'checked' : ''} ${p ? '' : 'disabled'}>
        ${k.kode === t.tingkat && pro ? '<span class="tk-pita saya">Paket Anda</span>' : k.kode === 'growth' ? '<span class="tk-pita">Paling dipilih</span>' : ''}
        <b class="tk-nama">${esc(k.nama)}</b><small>${esc(k.slogan || '')}</small>
        <div class="tk-harga">${p ? rp(p.harga) : '—'}${p && bulan > 1 ? `<small>≈ ${rp(Math.round(p.harga / bulan / 1000) * 1000)}/bulan</small>` : '<small>/bulan</small>'}</div>
        ${p && p1 && bulan > 1 && p.harga < p1.harga * bulan ? `<span class="badge ok">Hemat ${rp(p1.harga * bulan - p.harga)}</span>` : ''}
        <ul class="tk-fitur">${fiturList(k).map(([ok, l]) => `<li class="${ok ? '' : 'tidak'}">${l}</li>`).join('')}</ul></label>`;
    }).join('');
    grid.querySelectorAll('input[name=tk]').forEach((r) => (r.onchange = () => { pilih = r.value; ringkasLg(); }));
    ringkasLg();
  };
  // kode promo (v1.59.0)
  let promoOk = null;
  async function ringkasLg() {
    const box = $('#lgRingkas', el), fm = $('#bf', el); if (!box || !fm) return;
    const p = paket.find((x) => x.tingkat === pilih && x.bulan === bulan), kode = fm.promo.value.trim().toUpperCase();
    promoOk = null;
    if (!p) { box.innerHTML = ''; return; }
    let r = null;
    if (kode) { try { r = await api.cekPromo(kode, p.kode); } catch (err) { r = { ok: false, alasan: err.message }; } }
    if (kode !== fm.promo.value.trim().toUpperCase()) return;
    if (r?.ok) promoOk = r.kode;
    const biaya = Number(t.biaya_tambahan) || 0, total = (r?.ok ? r.total : p.harga) + biaya;
    box.innerHTML = `<div><span>Harga paket</span><b>${rp(p.harga)}</b></div>${biaya ? `<div><span>Biaya aktivasi</span><b>${rp(biaya)}</b></div>` : ''}
      ${r?.ok ? `<div class="hemat"><span>Promo ${esc(r.kode)}${r.jenis === 'persen' ? ` (${r.nilai}%)` : ''}</span><b>−${rp(r.potongan)}</b></div>` : ''}
      ${r && !r.ok ? `<p class="bl-promo-gagal">${icon('alert')}${esc(r.alasan || 'Kode promo tidak berlaku')}</p>` : ''}
      <div class="total"><span>Total dibayar</span><b>${rp(total)}</b></div>
      ${p.bulan > 1 ? `<p class="bl-perbulan">Setara <b>${rp(Math.round((r?.ok ? r.total : p.harga) / p.bulan))}/bulan</b> selama ${p.bulan === 12 ? '1 tahun' : p.bulan + ' bulan'}${biaya ? ' (di luar biaya aktivasi)' : ''}</p>` : ''}`;
  }
  if ($('#dur', el)) { $('#dur', el).onclick = (e) => { const b = e.target.closest('[data-b]'); if (b) { bulan = Number(b.dataset.b); gambarPaket(); } }; gambarPaket(); }
  if ($('#bf', el)) {
    const fm = $('#bf', el);
    $('#lgPakai', el).onclick = ringkasLg;
    fm.promo.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); ringkasLg(); } });
    fm.promo.addEventListener('input', () => { if (!fm.promo.value.trim()) ringkasLg(); });
    api.promoLanding().then((ps) => {
      const h = $('#lgPromoHint', el); if (!h || !ps.length) return;
      h.innerHTML = `<div class="bl-promo-hint">${ps.slice(0, 2).map((x) => `<div><span class="bl-gift">${icon('spark')}</span><span class="grow"><b>${esc(x.judul || 'Promo')}</b><small>Kode <b class="pm-kode">${esc(x.kode)}</b>${x.keterangan ? ' · ' + esc(x.keterangan) : ''}</small></span><button type="button" class="btn sm" data-tempel="${esc(x.kode)}">Tempel</button></div>`).join('')}</div>`;
      h.querySelectorAll('[data-tempel]').forEach((b) => (b.onclick = () => { fm.promo.value = b.dataset.tempel; ringkasLg(); }));
    });
  }
  const segar = async () => {
    const fresh = (await api.tenants()).find((x) => x.id === t.id);
    if (fresh) Object.assign(t, { plan: fresh.plan, plan_until: fresh.plan_until });
  };
  const cek = async (id, diam = false) => {
    try {
      const r = await api.langganan({ aksi: 'cek', tagihan_id: id });
      if (r.status === 'lunas') {
        if (r.tagihan_id) lacak('purchase', 'Purchase', { currency: 'IDR', value: r.harga, content_name: r.paket }, 'tagihan_' + r.tagihan_id);
        await segar(); toast('Pembayaran diterima. Paket aktif ✓'); setTimeout(() => location.reload(), 1500);
      }
      else if (!diam) toast('Belum ada pembayaran untuk tagihan ini', 'err');
    } catch (e) { if (!diam) toast(e.message, 'err'); }
  };
  $$('[data-cek]', el).forEach((b) => (b.onclick = () => cek(b.dataset.cek)));
  const gt = $('#gabungTg', el);
  if (gt) gt.onclick = async () => {
    const w = window.open('about:blank', '_blank');   // buka tab dulu supaya tidak diblokir popup
    try { const r = await api.mintaGabungGrup(t.id); if (w) w.location = r.url; else location.href = r.url; toast('Tekan Start di bot Telegram untuk menerima link grup'); }
    catch (err) { if (w) w.close(); toast(err.message, 'err'); }
  };
  const bf = $('#bf', el);
  if (bf) bf.onsubmit = async (e) => {
    e.preventDefault();
    const f = e.target, btn = f.querySelector('#bayarBtn');
    const p = paket.find((x) => x.tingkat === f.tk?.value && x.bulan === bulan);
    if (!p) return toast('Pilih paket dulu', 'err');
    if (pro && t.tingkat && p.tingkat !== t.tingkat && !confirm(`Ganti paket ke ${tingkat.find((k) => k.kode === p.tingkat)?.nama}? Fitur dan batas nomor WA mengikuti paket baru setelah pembayaran diterima.`)) return;
    btn.disabled = true; btn.textContent = 'Membuat tagihan…';
    lacak('checkout', 'InitiateCheckout', { currency: 'IDR', value: p.harga, content_name: p.nama, content_ids: [p.kode], content_type: 'product' });
    try {
      if (f.promo.value.trim() && !promoOk) { await ringkasLg(); if (!promoOk) { btn.disabled = false; btn.innerHTML = `${icon('card')}Bayar sekarang`; return toast('Kode promo tidak berlaku. Hapus atau ganti kodenya.', 'err'); } }
      const r = await api.langganan({ aksi: 'buat', tenant_id: t.id, paket: p.kode, hp: f.hp.value, kode_promo: promoOk || undefined, ...cookieMeta() });
      if (r.link) location.href = r.link; else { toast('Tagihan dibuat (mode demo)'); langgananTab(el, ctx); }
    } catch (err) { toast(err.message, 'err'); btn.disabled = false; btn.innerHTML = `${icon('card')}Bayar sekarang`; }
  };
  // kembali dari halaman Mayar: cek otomatis
  const q = new URLSearchParams(location.hash.split('?')[1] || '');
  const kembali = q.get('tagihan');
  if (kembali && tagihan.some((g) => g.id === kembali && g.status === 'menunggu')) {
    history.replaceState(null, '', location.pathname + location.search + '#/pengaturan?tab=langganan');
    cek(kembali, true);
  }
}
