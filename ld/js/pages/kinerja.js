// Aventra Leads · Kinerja CS (v1.12.0)
import { api } from '../api.js';
import { esc, rp, num, range, TAHAP, ALASAN, isPro, $ } from '../ui.js';
import { KATA } from '../bidang.js';
import { api as _api } from '../api.js';

let mode = localStorage.getItem('ld_kinerja_mode') || 'cs';

// saran latihan per tahap tempat chat paling sering berhenti
const SARAN = {
  A: 'Banyak pelanggan diam setelah disapa. Balas < 5 menit, sapaan pertama langsung tanya kebutuhan + kirim harga.',
  B: 'Banyak yang hilang setelah tanya harga. Latih jawaban harga: sebut manfaat & promo, lalu langsung tawarkan jadwal.',
  C: 'Macet di bahas jadwal. Tawarkan 2 pilihan jam yang pasti (mis. 19.00 atau 20.30), jangan pertanyaan terbuka.',
  D: 'Sudah sepakat tapi batal. Kirim konfirmasi + DP/ringkasan pesanan, dan follow up 1 jam sebelum jadwal.',
};
const pct = (a, b) => (b ? (a / b * 100).toFixed(1).replace('.', ',') + '%' : '-');
const jamStr = (ms) => {
  if (!Number.isFinite(ms)) return '-';
  const m = Math.round(ms / 60000);
  return m < 60 ? `${m} mnt` : m < 1440 ? `${(m / 60).toFixed(1).replace('.', ',')} jam` : `${(m / 1440).toFixed(1).replace('.', ',')} hari`;
};
const median = (a) => { if (!a.length) return NaN; const s = [...a].sort((x, y) => x - y); const i = s.length >> 1; return s.length % 2 ? s[i] : (s[i - 1] + s[i]) / 2; };

export async function render(el, { state }) {
  const tid = state.tenant.id;
  const { from, to } = range(state.period);
  const [leads, team] = await Promise.all([api.leads(tid, from, to), api.members(tid).catch(() => [])]);
  const who = Object.fromEntries(team.filter((m) => m.user_id).map((m) => [m.user_id, m]));
  const waLabel = Object.fromEntries(state.wa.map((w) => [w.id, w.label]));

  const key = (l) => (mode === 'cs' ? (l.cs_id || '-') : (l.wa_number_id || '-'));
  const label = (k) => {
    if (mode === 'cs') {
      if (k === '-') return { n: 'Tanpa CS', s: 'tercatat otomatis / sebelum v1.12' };
      const m = who[k]; return { n: m?.nama || m?.email || 'Anggota', s: m?.jabatan || m?.email || '' };
    }
    return { n: k === '-' ? 'Tanpa nomor' : (waLabel[k] || 'Nomor'), s: k === '-' ? '' : 'nomor WA' };
  };

  const g = {};
  leads.forEach((l) => {
    const x = (g[key(l)] ??= { k: key(l), chat: 0, st: { A: 0, B: 0, C: 0, D: 0, E: 0 }, omzet: 0, waktu: [], alasan: {} });
    x.chat++; x.st[l.stage] = (x.st[l.stage] || 0) + 1;
    if (l.paid_at) { x.omzet += l.nilai || 0; x.waktu.push(Date.parse(l.paid_at) - Date.parse(l.created_at)); }
    if (!l.paid_at && l.alasan) x.alasan[l.alasan] = (x.alasan[l.alasan] || 0) + 1;
  });
  const rows = Object.values(g).map((x) => {
    const close = x.st.E, gagal = x.chat - close;
    const stuck = ['A', 'B', 'C', 'D'].map((s) => [s, x.st[s]]).sort((a, b) => b[1] - a[1])[0];
    const topAl = Object.entries(x.alasan).sort((a, b) => b[1] - a[1]).slice(0, 2);
    return { ...x, close, gagal, rate: x.chat ? close / x.chat : 0, stuck, topAl, med: median(x.waktu) };
  }).sort((a, b) => b.close - a.close || b.chat - a.chat);

  // ringkasan tim
  const T = rows.reduce((a, x) => ({ chat: a.chat + x.chat, close: a.close + x.close, omzet: a.omzet + x.omzet }), { chat: 0, close: 0, omzet: 0 });
  const best = rows.filter((x) => x.chat >= 5 && x.k !== '-').sort((a, b) => b.rate - a.rate)[0];
  const alTim = {};
  rows.forEach((x) => Object.entries(x.alasan).forEach(([k, v]) => { alTim[k] = (alTim[k] || 0) + v; }));
  const alTop = Object.entries(alTim).sort((a, b) => b[1] - a[1]);
  const medTim = median(rows.flatMap((x) => x.waktu));
  const maxAl = Math.max(1, ...alTop.map(([, v]) => v));

  el.innerHTML = `
  <div class="toolbar">
    <div class="seg" id="kmode"><button data-m="cs" class="${mode === 'cs' ? 'on' : ''}">Per CS</button><button data-m="wa" class="${mode === 'wa' ? 'on' : ''}">Per nomor WA</button></div>
  </div>
  <div class="kpis">
    <div class="kpi"><small>Closing rate tim</small><b>${pct(T.close, T.chat)}</b><span>${num(T.close)} closing dari ${num(T.chat)} chat</span></div>
    <div class="kpi"><small>${mode === 'cs' ? 'CS' : 'Nomor'} terbaik</small><b class="kp-name">${best ? esc(label(best.k).n) : '-'}</b><span>${best ? `closing rate ${pct(best.close, best.chat)}` : 'minimal 5 chat'}</span></div>
    <div class="kpi"><small>Alasan gagal terbanyak</small><b class="kp-name">${alTop[0] ? esc(ALASAN[alTop[0][0]]) : '-'}</b><span>${alTop[0] ? `${num(alTop[0][1])} chat` : 'isi kolom alasan di Leads'}</span></div>
    <div class="kpi"><small>Waktu chat → closing</small><b>${jamStr(medTim)}</b><span>median tim</span></div>
  </div>

  <div class="card flush">
    <div class="card-head"><h3>${mode === 'cs' ? 'Kinerja per CS' : 'Kinerja per nomor WA'}</h3><small class="muted">Tahap = posisi terakhir chat</small></div>
    <table class="tbl kin"><thead><tr><th>${mode === 'cs' ? 'CS' : 'Nomor'}</th><th class="r">Chat</th><th>Sebaran tahap</th><th class="r">Closing</th><th class="r">Omzet</th>
      <th class="r">Ke closing</th><th>Alasan teratas</th></tr></thead>
    <tbody>${rows.map((x) => {
      const L = label(x.k);
      const bar = ['A', 'B', 'C', 'D', 'E'].map((s) => x.st[s] ? `<i class="s${s}" style="flex:${x.st[s]}" title="${s} · ${TAHAP[s]}: ${x.st[s]}"></i>` : '').join('');
      return `<tr>
        <td data-l="${mode === 'cs' ? 'CS' : 'Nomor'}"><div class="kin-who"><span class="avatar">${esc((L.n || '?')[0].toUpperCase())}</span><div><b>${esc(L.n)}</b><small>${esc(L.s)}</small></div></div></td>
        <td class="r" data-l="Chat"><b>${num(x.chat)}</b></td>
        <td data-l="Tahap"><div class="stbar">${bar}</div></td>
        <td class="r" data-l="Closing"><b>${num(x.close)}</b> <span class="badge ${x.rate >= 0.25 ? 'ok' : x.rate >= 0.15 ? 'warn' : 'bad'}">${pct(x.close, x.chat)}</span></td>
        <td class="r" data-l="Omzet">${rp(x.omzet)}</td>
        <td class="r" data-l="Ke closing">${jamStr(x.med)}</td>
        <td data-l="Alasan">${x.topAl.map(([k, v]) => `<span class="mchip">${esc(ALASAN[k])} · ${v}</span>`).join(' ') || '<span class="muted">–</span>'}</td>
      </tr>`;
    }).join('') || '<tr><td colspan="7" class="empty">Belum ada chat di periode ini</td></tr>'}</tbody></table>
    <div class="stlegend">${['A', 'B', 'C', 'D', 'E'].map((s) => `<span><i class="s${s}"></i>${s} · ${TAHAP[s]}</span>`).join('')}</div>
  </div>

  <div class="grid2 mt">
    <div class="card">
      <h3>Saran latihan</h3>
      <div class="saran">${rows.filter((x) => x.chat >= 3 && x.gagal).map((x) => {
        const [s, n] = x.stuck;
        const tips = KATA.saran?.[s]?.length ? KATA.saran[s] : [SARAN[s]];
        const alK = x.topAl?.[0]?.[0];
        return `<div class="saran-row"><span class="tag t${s}">${s}</span><div><b>${esc(label(x.k).n)}</b>: ${pct(n, x.chat)} chat berhenti di tahap <b>${esc(TAHAP[s])}</b>.
          <ul class="saran-list">${tips.map((t) => `<li>${esc(t)}</li>`).join('')}${alK && KATA.saranAlasan?.[alK] ? `<li class="saran-al"><b>${esc(ALASAN[alK])}:</b> ${esc(KATA.saranAlasan[alK].split(': ').slice(1).join(': ') || KATA.saranAlasan[alK])}</li>` : ''}</ul></div></div>`;
      }).join('') || '<p class="muted">Belum cukup data (minimal 3 chat per orang).</p>'}</div>
    </div>
    <div class="card">
      <h3>Alasan belum closing (tim)</h3>
      <div class="bars">${alTop.map(([k, v]) => `<div class="bar-row al"><span></span><span>${esc(ALASAN[k])}</span><div class="bar"><i style="width:${v / maxAl * 100}%"></i></div><b>${v}</b></div>`).join('') || '<p class="muted">CS belum mengisi alasan di menu Leads & Closing.</p>'}</div>
    </div>
  </div>
  <div id="kbWa" class="mt"></div>
  <div id="crWa" class="mt"></div>`;
  kecepatanBalas($('#kbWa', el), state, from, to);
  closingRateWa($('#crWa', el), state, from, to);

  $('#kmode', el).onclick = (e) => {
    const b = e.target.closest('[data-m]'); if (!b) return;
    mode = b.dataset.m; localStorage.setItem('ld_kinerja_mode', mode); render(el, { state });
  };
}

// ---------------------------------------------------------------- v1.24.0: Kecepatan balas CS (dari chat WA, Premium)
const dtk = (d) => (d == null ? '-' : d < 60 ? `${d} dtk` : d < 3600 ? `${Math.round(d / 60)} mnt` : `${(d / 3600).toFixed(1).replace('.', ',')} jam`);
const kelasBalas = (d) => (d == null ? '' : d <= 300 ? 'balas-ok' : d <= 1800 ? 'balas-lambat' : 'balas-buruk');
async function kecepatanBalas(el, state, from, to) {
  const t = state.tenant;
  if (!isPro(t)) { el.innerHTML = ''; return; }
  el.innerHTML = '<div class="card"><div class="loading">Menghitung kecepatan balas…</div></div>';
  let rows;
  try { rows = await _api.kecepatanBalas(t.id, from, to); }
  catch (e) { el.innerHTML = `<div class="note bad"><div>${esc(e.message)}. Jalankan update-1.23.sql dulu.</div></div>`; return; }
  const waLabel = Object.fromEntries(state.wa.map((w) => [w.id, w.label]));
  rows = rows.filter((r) => r.kunjungan).sort((a, b) => (a.median_detik ?? 1e9) - (b.median_detik ?? 1e9));
  const T = rows.reduce((a, r) => ({ k: a.k + r.kunjungan, d: a.d + r.dibalas, c: a.c + r.cepat_5mnt, w: a.w + r.menunggu }), { k: 0, d: 0, c: 0, w: 0 });
  const medTot = rows.length ? Math.round(rows.reduce((a, r) => a + (r.median_detik || 0) * r.dibalas, 0) / Math.max(1, T.d)) : null;
  el.innerHTML = `<div class="card flush">
    <div class="card-head"><h3>Kecepatan balas CS</h3>
      <small class="muted">Dari pesan pertama pelanggan sampai balasan pertama CS · per kunjungan chat</small></div>
    <div class="kpis three cr-kpi">
      <div class="kpi"><small>Waktu balas (tengah)</small><b class="${kelasBalas(medTot)}">${dtk(medTot)}</b><span>separuh chat dibalas lebih cepat dari ini</span></div>
      <div class="kpi"><small>Dibalas ≤ 5 menit</small><b>${pct(T.c, T.k)}</b><span>${num(T.c)} dari ${num(T.k)} chat masuk</span></div>
      <div class="kpi"><small>Menunggu balasan sekarang</small><b class="${T.w ? 'balas-buruk' : ''}">${num(T.w)}</b><span>pesan terakhir dari pelanggan, 24 jam terakhir</span></div>
    </div>
    <table class="tbl kin"><thead><tr><th>Nomor / cabang</th><th class="r">Chat masuk</th><th class="r">Dibalas</th><th class="r">Waktu balas (tengah)</th><th class="r">Rata-rata</th><th class="r">≤ 5 menit</th><th class="r">Menunggu</th></tr></thead>
    <tbody>${rows.map((r) => `<tr>
      <td data-l="Nomor"><div class="kin-who"><span class="avatar">${esc(((waLabel[r.wa_number_id] || '?')[0] || '?').toUpperCase())}</span><div><b>${esc(waLabel[r.wa_number_id] || 'Tanpa nomor')}</b><small>nomor WA</small></div></div></td>
      <td class="r" data-l="Chat masuk">${num(r.kunjungan)}</td>
      <td class="r" data-l="Dibalas">${num(r.dibalas)} <small class="muted">${pct(r.dibalas, r.kunjungan)}</small></td>
      <td class="r" data-l="Waktu balas"><b class="${kelasBalas(r.median_detik)}">${dtk(r.median_detik)}</b></td>
      <td class="r" data-l="Rata-rata">${dtk(r.rata_detik)}</td>
      <td class="r" data-l="≤ 5 menit">${pct(r.cepat_5mnt, r.kunjungan)}</td>
      <td class="r" data-l="Menunggu">${r.menunggu ? `<a href="#/inbox" class="badge bad" data-belum="${r.wa_number_id || ''}">${num(r.menunggu)}</a>` : '<span class="muted">–</span>'}</td></tr>`).join('') || '<tr><td colspan="7" class="empty">Belum ada data. Mulai terkumpul dari chat yang masuk setelah update 1.23.</td></tr>'}</tbody></table>
  </div>`;
  el.querySelectorAll('[data-belum]').forEach((a) => (a.onclick = () => { try { localStorage.setItem('ld_ib_mode', 'pantau'); sessionStorage.setItem('ib_filter', JSON.stringify({ tanda: 'belum', wa: a.dataset.belum })); } catch { /* abaikan */ } }));
}

// ---------------------------------------------------------------- v1.21.0: Closing rate dari chat WA (Premium)
const SUMBER_CR = { teks: 'teks iklan', semua: 'semua chat', nama: 'nama bertanggal' };
async function closingRateWa(el, state, from, to) {
  const t = state.tenant;
  if (!isPro(t)) { el.innerHTML = '<div class="card pro-lock sm"><b>Closing rate dari chat WA</b><span class="muted small">Aktif setelah berlangganan.</span></div>'; return; }
  if (!t.closing_cfg) { el.innerHTML = '<div class="note warn"><div><b>Closing rate dari chat WA</b> belum diatur. Buka <b>Pengaturan → Pantau &amp; Closing</b>, isi kapan chat dihitung dan kata format order.</div></div>'; return; }
  el.innerHTML = '<div class="card"><div class="loading">Menghitung closing rate chat WA…</div></div>';
  let rows;
  try { rows = await _api.konversi(t.id, from, to); }
  catch (e) { el.innerHTML = `<div class="note bad"><div>${esc(e.message)}. Jalankan update-1.20.sql dulu.</div></div>`; return; }
  const inP = (iso) => iso && iso >= from && iso < to;
  const waLabel = Object.fromEntries(state.wa.map((w) => [w.id, w.label]));
  const g = {};
  rows.forEach((k) => {
    const x = (g[k.wa_number_id || '-'] ??= { k: k.wa_number_id || '-', masuk: 0, close: 0, luar: 0, sb: { teks: 0, semua: 0, nama: 0 }, sbc: { teks: 0, semua: 0, nama: 0 }, w: [] });
    if (inP(k.masuk_at)) {
      x.masuk++; x.sb[k.masuk_sumber] = (x.sb[k.masuk_sumber] || 0) + 1;
      if (k.closing_at) { x.close++; x.sbc[k.masuk_sumber] = (x.sbc[k.masuk_sumber] || 0) + 1; x.w.push(Date.parse(k.closing_at) - Date.parse(k.masuk_at)); }
    } else if (!k.masuk_at && inP(k.closing_at)) x.luar++;
  });
  const list = Object.values(g).filter((x) => x.masuk || x.luar).sort((a, b) => b.close - a.close || b.masuk - a.masuk);
  const T = list.reduce((a, x) => ({ masuk: a.masuk + x.masuk, close: a.close + x.close, luar: a.luar + x.luar }), { masuk: 0, close: 0, luar: 0 });
  const aktif = Object.keys(SUMBER_CR).filter((k) => (k === 'teks' ? t.closing_cfg.teks?.length : t.closing_cfg[k === 'nama' ? 'nama_tanggal' : 'semua']));
  el.innerHTML = `<div class="card flush">
    <div class="card-head"><h3>Closing rate dari chat WA</h3>
      <small class="muted">Closing = CS mengirim format order · dihitung dari: ${aktif.map((k) => SUMBER_CR[k]).join(', ') || '-'}</small></div>
    <div class="kpis three cr-kpi">
      <div class="kpi"><small>Closing rate</small><b>${pct(T.close, T.masuk)}</b><span>${num(T.close)} closing dari ${num(T.masuk)} chat terhitung</span></div>
      <div class="kpi"><small>Chat terhitung</small><b>${num(T.masuk)}</b><span>${aktif.map((k) => `${SUMBER_CR[k]} ${num(list.reduce((a, x) => a + (x.sb[k] || 0), 0))}`).join(' · ')}</span></div>
      <div class="kpi"><small>Closing di luar aturan</small><b>${num(T.luar)}</b><span>format order terkirim, tapi chat-nya tidak memenuhi aturan "dihitung"</span></div>
    </div>
    <table class="tbl kin"><thead><tr><th>Nomor / cabang</th><th class="r">Chat terhitung</th>${aktif.map((k) => `<th class="r">${SUMBER_CR[k]}</th>`).join('')}<th class="r">Closing</th><th class="r">Ke closing</th><th class="r">Di luar aturan</th></tr></thead>
    <tbody>${list.map((x) => `<tr>
      <td data-l="Nomor"><div class="kin-who"><span class="avatar">${esc(((waLabel[x.k] || '?')[0] || '?').toUpperCase())}</span><div><b>${esc(waLabel[x.k] || 'Tanpa nomor')}</b><small>nomor WA</small></div></div></td>
      <td class="r" data-l="Chat terhitung"><b>${num(x.masuk)}</b></td>
      ${aktif.map((k) => `<td class="r" data-l="${SUMBER_CR[k]}">${x.sb[k] ? `${num(x.sbc[k] || 0)}/${num(x.sb[k])} <small class="muted">${pct(x.sbc[k] || 0, x.sb[k])}</small>` : '<span class="muted">–</span>'}</td>`).join('')}
      <td class="r" data-l="Closing"><b>${num(x.close)}</b> <span class="badge ${x.masuk && x.close / x.masuk >= 0.25 ? 'ok' : x.masuk && x.close / x.masuk >= 0.15 ? 'warn' : 'bad'}">${pct(x.close, x.masuk)}</span></td>
      <td class="r" data-l="Ke closing">${jamStr(median(x.w))}</td>
      <td class="r" data-l="Di luar aturan">${x.luar ? num(x.luar) : '<span class="muted">–</span>'}</td></tr>`).join('') || `<tr><td colspan="${5 + aktif.length}" class="empty">Belum ada chat terhitung di periode ini. Data mulai terkumpul setelah aturan disimpan.</td></tr>`}</tbody></table>
  </div>`;
}
