// Aventra Leads · Data Chat (v1.22.0, Premium) — laporan matriks harian per cabang
import { api } from '../api.js';
import { esc, num, toast, icon, isPro, kunciPro, $ } from '../ui.js';

const BLN = ['Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni', 'Juli', 'Agustus', 'September', 'Oktober', 'November', 'Desember'];
const wib = () => new Date(Date.now() + 7 * 3600e3);                       // tanggal hari ini (WIB)
let bulan = `${wib().getUTCFullYear()}-${String(wib().getUTCMonth() + 1).padStart(2, '0')}`;
let fWa = '';
let mode = localStorage.getItem('ld_dc_mode') || 'masuk';

const persen = (a, b) => (b ? Math.round((a / b) * 100) : null);
let pilihBaris = '';   // baris yang sedang disorot (tetap saat ganti bulan/cabang)
const sel = (p) => (p == null ? '<span class="dc-na">-</span>' : `${p}%`);
const panas = (p) => (p == null ? '' : p >= 50 ? 'h-hi' : p >= 30 ? 'h-mid' : 'h-lo');

export async function render(el, ctx) {
  const { state } = ctx;
  const t = state.tenant;
  if (!isPro(t)) { el.innerHTML = kunciPro('Data Chat (laporan matriks)'); return; }
  const [y, m] = bulan.split('-').map(Number);
  const hariCount = new Date(Date.UTC(y, m, 0)).getUTCDate();
  const dari = `${bulan}-01`, sampai = `${bulan}-${String(hariCount).padStart(2, '0')}`;
  const cab = state.wa.find((w) => w.id === fWa);

  el.innerHTML = `<div class="dc-head">
      <div>
        <div class="dc-title"><b class="dc-judul">Laporan Matriks:</b>
          <select id="dcWa" class="dc-chip"><option value="">Semua cabang</option>${state.wa.map((w) => `<option value="${w.id}" ${fWa === w.id ? 'selected' : ''}>${esc(w.label)}</option>`).join('')}</select>
          <span class="dc-month"><button class="btn sm" id="dcPrev" aria-label="Bulan sebelumnya">‹</button><b>${BLN[m - 1]} ${y}</b><button class="btn sm" id="dcNext" aria-label="Bulan berikutnya">›</button></span>
          <span class="muted small dc-hari">(${hariCount} hari)</span></div>
        <div class="dc-sub">
          <div class="seg sm" id="dcMode"><button data-m="masuk" class="${mode === 'masuk' ? 'on' : ''}">Per tanggal chat masuk</button><button data-m="closing" class="${mode === 'closing' ? 'on' : ''}">Per tanggal format order</button></div>
          <button class="btn sm" id="dcCsv">${icon('download')}Unduh CSV</button>
          ${['owner', 'admin'].includes(state.role) ? '<a class="small" href="#/pengaturan" id="dcAtur">Atur cara menghitung →</a>' : ''}
        </div>
      </div>
      <div class="dc-total"><div class="dc-total-h">JUMLAH TOTAL${cab ? ` · ${esc(cab.label)}` : ''}</div>
        <div class="dc-total-b"><div><small>CHAT MASUK</small><b id="dcTM">…</b></div><div><small>CLOSING</small><b id="dcTC">…</b></div></div></div>
    </div>
    <div class="card flush dc-wrap" id="dcBox"><div class="loading">Menyusun laporan…</div></div>
    <p class="muted small dc-note">Chat masuk = kunjungan pelanggan (pesan pertama setelah diam ${esc((t.closing_cfg?.jeda_hari) || 3)} hari). Closing = CS mengirim format order. Data mulai terkumpul sejak gateway & aturan aktif; tanggal di masa depan dikosongkan.</p>`;

  $('#dcWa', el).onchange = (e) => { fWa = e.target.value; render(el, ctx); };
  $('#dcPrev', el).onclick = () => { const d = new Date(Date.UTC(y, m - 2, 1)); bulan = `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, '0')}`; render(el, ctx); };
  $('#dcNext', el).onclick = () => { const d = new Date(Date.UTC(y, m, 1)); bulan = `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, '0')}`; render(el, ctx); };
  $('#dcMode', el).onclick = (e) => { const b = e.target.closest('[data-m]'); if (!b) return; mode = b.dataset.m; localStorage.setItem('ld_dc_mode', mode); render(el, ctx); };
  if ($('#dcAtur', el)) $('#dcAtur', el).onclick = () => { try { sessionStorage.setItem('ld_set_tab', 'pantau'); } catch { /* abaikan */ } };

  let rows;
  try { rows = await api.dataChat(t.id, dari, sampai, fWa || null, mode); }
  catch (e) { $('#dcBox', el).innerHTML = `<div class="note bad" style="margin:14px"><div>${esc(e.message)}. Jalankan update-1.21.sql dulu.</div></div>`; return; }

  const hariIni = wib().toISOString().slice(0, 10);
  const D = rows.map((r) => ({ ...r, nanti: r.tanggal > hariIni }));
  const sum = (k) => D.reduce((a, r) => a + (r[k] || 0), 0);
  const tot = Object.fromEntries(['baru_organik', 'baru_iklan', 'lama', 'closing_organik', 'closing_iklan', 'closing_lama', 'orderan', 'telepon', 'telepon_tak', 'telepon_chat'].map((k) => [k, sum(k)]));
  const chatT = tot.baru_organik + tot.baru_iklan + tot.lama;
  const closeT = tot.closing_organik + tot.closing_iklan + tot.closing_lama;
  $('#dcTM', el).textContent = num(chatT);
  $('#dcTC', el).textContent = num(closeT);

  const BARIS = [
    ['Cust baru organik', 'baru_organik'], ['Cust baru iklan', 'baru_iklan'], ['Cust lama', 'lama'],
    ['Closing organik', 'closing_organik'], ['Closing iklan', 'closing_iklan'], ['Closing cust lama', 'closing_lama'],
    ['Jumlah orderan', 'orderan'], ['Telepon', 'telepon'], ['· tak terjawab', 'telepon_tak'], ['· dari pelanggan yang chat', 'telepon_chat'],
  ];
  const chatOf = (r) => r.baru_organik + r.baru_iklan + r.lama;
  const closeOf = (r) => r.closing_organik + r.closing_iklan + r.closing_lama;
  const PERSEN = [
    ['% Iklan', (r) => persen(r.baru_iklan, chatOf(r))], ['% Organik', (r) => persen(r.baru_organik, chatOf(r))], ['% Cust lama', (r) => persen(r.lama, chatOf(r))],
  ];
  const PERSEN2 = [
    ['% Iklan closing', (r) => persen(r.closing_iklan, r.baru_iklan)], ['% Organik closing', (r) => persen(r.closing_organik, r.baru_organik)], ['% Cust lama closing', (r) => persen(r.closing_lama, r.lama)],
  ];
  const T = { ...tot };
  const cel = (r, isi) => `<td class="${r.nanti ? 'dc-future' : ''}">${r.nanti ? '' : isi}</td>`;
  const kolTotal = (isi, cls = '') => `<td class="dc-tot ${cls}">${isi}</td>`;

  $('#dcBox', el).innerHTML = `<div class="dc-scroll"><table class="dc-tbl">
    <thead>
      <tr><th class="dc-lbl" rowspan="2">DATA<small>Kategori</small></th><th colspan="${D.length}" class="dc-mon">${BLN[m - 1].toUpperCase()} ${y}</th><th rowspan="2" class="dc-tot">Total</th></tr>
      <tr>${D.map((r) => `<th class="${r.tanggal === hariIni ? 'today' : ''}">${Number(r.tanggal.slice(8))}</th>`).join('')}</tr>
    </thead>
    <tbody>
      ${BARIS.map(([lbl, k]) => `<tr class="dc-n"><th class="dc-lbl">${lbl}</th>${D.map((r) => cel(r, num(r[k] || 0))).join('')}${kolTotal(num(T[k]))}</tr>`).join('')}
      <tr class="dc-gap"><td colspan="${D.length + 2}"></td></tr>
      <tr class="dc-cl"><th class="dc-lbl dark">%Closing</th>${D.map((r) => { const p = persen(closeOf(r), chatOf(r)); return `<td class="${r.nanti ? 'dc-future' : panas(p)}">${r.nanti ? '' : sel(p)}</td>`; }).join('')}${kolTotal(sel(persen(closeT, chatT)), panas(persen(closeT, chatT)))}</tr>
      ${PERSEN.map(([lbl, f]) => `<tr class="dc-p"><th class="dc-lbl">${lbl}</th>${D.map((r) => cel(r, sel(f(r)))).join('')}${kolTotal(sel(f({ ...T })))}</tr>`).join('')}
      <tr class="dc-gap"><td colspan="${D.length + 2}"></td></tr>
      ${PERSEN2.map(([lbl, f]) => `<tr class="dc-p"><th class="dc-lbl">${lbl}</th>${D.map((r) => cel(r, sel(f(r)))).join('')}${kolTotal(sel(f({ ...T })))}</tr>`).join('')}
    </tbody></table></div>`;
  // v1.49.3: klik baris (mis. "Cust baru iklan") → seluruh baris disorot sampai kanan; klik lagi untuk lepas
  const tbody = $('#dcBox tbody', el);
  if (tbody) {
    if (pilihBaris) { const tr = [...tbody.rows].find((r) => r.querySelector('.dc-lbl')?.textContent === pilihBaris); if (tr) tr.classList.add('dc-pilih'); }
    tbody.onclick = (e) => {
      const tr = e.target.closest('tr'); if (!tr || !tr.querySelector('.dc-lbl')) return;
      const on = !tr.classList.contains('dc-pilih');
      tbody.querySelectorAll('tr.dc-pilih').forEach((x) => x.classList.remove('dc-pilih'));
      tr.classList.toggle('dc-pilih', on);
      pilihBaris = on ? tr.querySelector('.dc-lbl').textContent : '';
    };
  }
  // gulir ke hari ini
  const td = $('#dcBox th.today', el);
  if (td) { const sc = $('.dc-scroll', el); sc.scrollLeft = Math.max(0, td.offsetLeft - sc.clientWidth / 2); }

  $('#dcCsv', el).onclick = () => {
    const head = ['Kategori', ...D.map((r) => r.tanggal), 'Total'];
    const lines = [head];
    BARIS.forEach(([lbl, k]) => lines.push([lbl, ...D.map((r) => (r.nanti ? '' : r[k] || 0)), T[k]]));
    lines.push(['%Closing', ...D.map((r) => (r.nanti ? '' : persen(closeOf(r), chatOf(r)) ?? '')), persen(closeT, chatT) ?? '']);
    [...PERSEN, ...PERSEN2].forEach(([lbl, f]) => lines.push([lbl, ...D.map((r) => (r.nanti ? '' : f(r) ?? '')), f({ ...T }) ?? '']));
    const csv = lines.map((l) => l.map((v) => `"${String(v).replace(/"/g, '""')}"`).join(',')).join('\n');
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob(['﻿' + csv], { type: 'text/csv' }));
    a.download = `data-chat-${t.prefix}-${cab ? cab.label + '-' : ''}${bulan}.csv`;
    a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 2000);
    toast('CSV diunduh');
  };
}
