// Jurnal Trading — data di Google Spreadsheet lewat Google Apps Script
import { APP_VERSION } from './config.js';

const $ = (s, r = document) => r.querySelector(s);
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const HARI = ['Minggu', 'Senin', 'Selasa', 'Rabu', 'Kamis', 'Jumat', 'Sabtu'];
const BULAN = ['Jan', 'Feb', 'Mar', 'Apr', 'Mei', 'Jun', 'Jul', 'Agu', 'Sep', 'Okt', 'Nov', 'Des'];
const HASIL = ['Open', 'TP1', 'TP2', 'TP3', 'SL', 'BE', 'Close'];
const OPT = {
  M15: ['Uptrend', 'Downtrend', 'Sideways', 'RBR', 'DBD', 'OB', 'FVG', 'SND Retest'],
  M5: ['Uptrend', 'Downtrend', 'Sideways', 'RBR', 'DBD', 'OB', 'FVG', 'SND Retest', 'BOS', 'CHoCH'],
  Konfirmasi: ['Engulfing', 'MC', 'SND Retest', 'BOS', 'CHoCH', 'Pin bar', 'Inside bar', 'FVG', 'OB', 'Retest']
};

// ---------- setelan (disimpan di HP) ----------
const S = {
  get() { try { return JSON.parse(localStorage.getItem('jt-set') || '{}'); } catch (_) { return {}; } },
  set(o) { localStorage.setItem('jt-set', JSON.stringify(Object.assign(S.get(), o))); }
};
const SERVER = 'https://script.google.com/macros/s/AKfycbxTGGUifjO2LgrUeH5HVZnYVZWBEDXm1TTBNaPunzczObyBWwyyaF-V6di55XkZRfUAnw/exec';
const cfg = () => { const c = Object.assign({ pair: 'XAUUSD', lot: '0.01' }, S.get()); c.url = c.url || SERVER; c.key = c.key || ''; return c; };

// ---------- server (Apps Script) ----------
async function api(action, payload = {}) {
  const c = cfg();
  if (!c.url) throw new Error('Isi dulu URL server di Setelan');
  if (!c.key && action !== 'ping') { needKey(); throw new Error('Isi kunci dulu di Setelan'); }
  const res = await fetch(c.url, { method: 'POST', headers: { 'Content-Type': 'text/plain;charset=utf-8' }, body: JSON.stringify(Object.assign({ key: c.key, action }, payload)) });
  if (!res.ok) throw new Error('Server error ' + res.status);
  const j = await res.json();
  if (!j.ok) { if (j.error === 'Kunci salah') needKey(); throw new Error(j.error === 'Kunci salah' ? 'Kunci salah, cek lagi di Setelan' : (j.error || 'Gagal')); }
  return j;
}

function needKey() { if (location.hash !== '#/setelan') setTimeout(() => location.hash = '#/setelan', 50); }

let ROWS = (() => { try { return JSON.parse(localStorage.getItem('jt-rows') || '[]'); } catch (_) { return []; } })();
const saveCache = () => localStorage.setItem('jt-rows', JSON.stringify(ROWS));
async function loadRows(show) {
  const b = $('#btnSync'); b.classList.add('spin');
  try {
    const j = await api('list');
    ROWS = j.rows || []; saveCache();
    if (show) toast('Data terbaru dimuat', 'ok');
  } catch (e) { if (show || !ROWS.length) toast(e.message, 'err'); }
  finally { b.classList.remove('spin'); }
}

// ---------- util ----------
function toast(t, k = '') {
  const d = document.createElement('div'); d.className = 'toast ' + k; d.textContent = t;
  $('#toasts').appendChild(d); setTimeout(() => d.remove(), 3200);
}
const today = () => { const d = new Date(); return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'); };
const nowTime = () => { const d = new Date(); return String(d.getHours()).padStart(2, '0') + ':' + String(d.getMinutes()).padStart(2, '0'); };
const hariOf = (iso) => { const p = String(iso || '').split('-'); if (p.length < 3) return ''; return HARI[new Date(+p[0], +p[1] - 1, +p[2]).getDay()]; };
const fmtTgl = (iso) => { const p = String(iso || '').split('-'); return p.length < 3 ? iso : (+p[2]) + ' ' + BULAN[+p[1] - 1] + ' ' + p[0]; };
const num = (v) => { const n = parseFloat(String(v ?? '').replace(',', '.')); return isNaN(n) ? null : n; };
const money = (v) => { const n = num(v); if (n === null) return '-'; return (n > 0 ? '+' : '') + n.toFixed(2); };
const img = (id, w = 800) => id ? 'https://drive.google.com/thumbnail?id=' + encodeURIComponent(id) + '&sz=w' + w : '';
const resCls = (h) => !h || h === 'Open' ? 'open' : h === 'SL' ? 'sl' : h === 'BE' ? 'be' : h === 'Close' ? 'cl' : 'tp';
const isWin = (r) => /^TP/.test(r.Hasil) || (r.Hasil === 'Close' && num(r.PL) > 0);
const isLoss = (r) => r.Hasil === 'SL' || (r.Hasil === 'Close' && num(r.PL) < 0);

function rrOf(r, tpKey) {
  const e = num(r.Entry), s = num(r.SL), t = num(r[tpKey || 'TP1']);
  if (e === null || s === null || t === null || e === s) return null;
  return Math.abs(t - e) / Math.abs(e - s);
}

// kompres foto (maks 1600 px, JPEG) -> base64
function compress(file) {
  return new Promise((ok, no) => {
    const fr = new FileReader();
    fr.onerror = () => no(new Error('Foto gagal dibaca'));
    fr.onload = () => {
      const im = new Image();
      im.onerror = () => no(new Error('Format foto tidak didukung'));
      im.onload = () => {
        const m = 1600, k = Math.min(1, m / Math.max(im.width, im.height));
        const cv = document.createElement('canvas'); cv.width = Math.round(im.width * k); cv.height = Math.round(im.height * k);
        cv.getContext('2d').drawImage(im, 0, 0, cv.width, cv.height);
        ok(cv.toDataURL('image/jpeg', 0.82));
      };
      im.src = fr.result;
    };
    fr.readAsDataURL(file);
  });
}

// ---------- pop up ----------
function modal(html, onMount) {
  const m = $('#modal'); m.innerHTML = '<div class="sheet">' + html + '</div>'; m.hidden = false;
  document.documentElement.classList.add('no-scroll');
  m.onclick = (e) => { if (e.target === m) closeModal(); };
  if (onMount) onMount(m);
}
function closeModal() { const m = $('#modal'); m.hidden = true; m.innerHTML = ''; document.documentElement.classList.remove('no-scroll'); }

// ---------- halaman: daftar jurnal ----------
function pageList(el) {
  const months = [...new Set(ROWS.map((r) => String(r.Tanggal || '').slice(0, 7)).filter(Boolean))].sort().reverse();
  const st = window.__flt || (window.__flt = { m: '', h: '' });
  el.innerHTML = `
    <div class="filters">
      <select class="i" id="fm"><option value="">Semua bulan</option>${months.map((m) => `<option value="${m}" ${st.m === m ? 'selected' : ''}>${BULAN[+m.slice(5) - 1]} ${m.slice(0, 4)}</option>`).join('')}</select>
      <select class="i" id="fh"><option value="">Semua hasil</option>${HASIL.map((h) => `<option ${st.h === h ? 'selected' : ''}>${h}</option>`).join('')}</select>
    </div>
    <div id="sum"></div><div id="lst"></div>`;
  const draw = () => {
    let rs = ROWS.filter((r) => (!st.m || String(r.Tanggal).startsWith(st.m)) && (!st.h || r.Hasil === st.h));
    rs.sort((a, b) => (+b.No || 0) - (+a.No || 0));
    const w = rs.filter(isWin).length, l = rs.filter(isLoss).length, pl = rs.reduce((s, r) => s + (num(r.PL) || 0), 0);
    $('#sum', el).innerHTML = `<div class="sum"><div><small>Trade</small><b>${rs.length}</b></div><div><small>Win rate</small><b>${w + l ? Math.round(w / (w + l) * 100) : 0}%</b></div><div><small>P/L $</small><b>${money(pl)}</b></div></div>`;
    $('#lst', el).innerHTML = rs.length ? rs.map((r) => {
      const th = r.FotoEntry || r.FotoHasil;
      return `<div class="card tr" data-id="${esc(r.ID)}">
        <div class="th" style="${th ? `background-image:url('${img(th, 200)}')` : ''}">${th ? '' : 'tanpa foto'}</div>
        <div class="bd">
          <div class="l1"><span class="no">#${esc(r.No)}</span><span class="bdg ${String(r.Posisi).toLowerCase() === 'sell' ? 'sell' : 'buy'}">${esc(r.Posisi || '-')}</span><span class="bdg ${resCls(r.Hasil)}">${esc(r.Hasil || 'Open')}</span></div>
          <div class="l2">${esc(r.Hari)}, ${esc(fmtTgl(r.Tanggal))} ${esc(r.Jam || '')} · ${esc(r.Pair)}</div>
          <div class="l2">M15 ${esc(r.M15 || '-')} · M5 ${esc(r.M5 || '-')}</div>
          <div class="l2">${esc(r.Konfirmasi || '')}</div>
        </div>
        <div class="pl ${num(r.PL) > 0 ? 'pos' : num(r.PL) < 0 ? 'neg' : ''}">${money(r.PL)}</div>
      </div>`;
    }).join('') : `<div class="empty">${cfg().key ? 'Belum ada jurnal.<br>Tekan <b>Tambah</b> untuk mencatat trade pertama.' : 'Hubungkan dulu ke Google Spreadsheet di <b>Setelan</b> (ikon gerigi).'}</div>`;
    el.querySelectorAll('.tr').forEach((c) => c.onclick = () => location.hash = '#/t/' + c.dataset.id);
  };
  $('#fm', el).onchange = (e) => { st.m = e.target.value; draw(); };
  $('#fh', el).onchange = (e) => { st.h = e.target.value; draw(); };
  draw();
}

// ---------- halaman: detail ----------
function pageDetail(el, id) {
  const r = ROWS.find((x) => x.ID === id);
  if (!r) { el.innerHTML = '<div class="empty">Jurnal tidak ditemukan.</div>'; return; }
  const tpHit = /^TP/.test(r.Hasil) ? r.Hasil : 'TP1';
  const rr = rrOf(r, tpHit);
  const ph = (id2, t) => id2 ? `<div class="card"><h3>${t}</h3><img class="ph" src="${img(id2, 1400)}" data-big="${esc(id2)}" alt=""></div>` : '';
  el.innerHTML = `
    <div class="card">
      <div class="l1 tr" style="cursor:default"><span class="no">#${esc(r.No)}</span>&nbsp;<span class="bdg ${String(r.Posisi).toLowerCase() === 'sell' ? 'sell' : 'buy'}">${esc(r.Posisi)}</span>&nbsp;<span class="bdg ${resCls(r.Hasil)}">${esc(r.Hasil || 'Open')}</span></div>
      <h2 style="margin:8px 0 10px">${esc(r.Pair)} · ${esc(r.Hari)}, ${esc(fmtTgl(r.Tanggal))} ${esc(r.Jam || '')}</h2>
      <div class="kv">
        <div><small>Entry</small><b>${esc(r.Entry || '-')}</b></div><div><small>SL</small><b>${esc(r.SL || '-')}</b></div>
        <div><small>TP1</small><b>${esc(r.TP1 || '-')}</b></div><div><small>TP2</small><b>${esc(r.TP2 || '-')}</b></div>
        <div><small>TP3</small><b>${esc(r.TP3 || '-')}</b></div><div><small>Lot</small><b>${esc(r.Lot || '-')}</b></div>
        <div><small>RR (${tpHit})</small><b>${rr ? '1 : ' + rr.toFixed(2) : '-'}</b></div><div><small>P/L $</small><b class="${num(r.PL) > 0 ? 'pos' : num(r.PL) < 0 ? 'neg' : ''}">${money(r.PL)}</b></div>
        <div class="w"><small>M15</small>${esc(r.M15 || '-')}</div>
        <div class="w"><small>M5</small>${esc(r.M5 || '-')}</div>
        <div class="w"><small>Konfirmasi</small>${esc(r.Konfirmasi || '-')}</div>
        ${r.Catatan ? `<div class="w"><small>Catatan</small>${esc(r.Catatan).replace(/\n/g, '<br>')}</div>` : ''}
      </div>
    </div>
    ${ph(r.FotoEntry, 'Gambar saat buka posisi')}${ph(r.FotoHasil, 'Gambar hasil')}
    <div class="row"><button class="btn light" id="ed">Ubah</button><button class="btn red" id="del">Hapus</button></div>`;
  $('#ed', el).onclick = () => location.hash = '#/edit/' + id;
  $('#del', el).onclick = () => modal(`<h2>Hapus jurnal #${esc(r.No)}?</h2><p class="muted">Baris di spreadsheet ikut terhapus. Foto tetap ada di Google Drive.</p><div class="row"><button class="btn ghost" id="no">Batal</button><button class="btn red" id="yes">Hapus</button></div>`, (m) => {
    $('#no', m).onclick = closeModal;
    $('#yes', m).onclick = async () => {
      $('#yes', m).disabled = true;
      try { await api('delete', { id }); ROWS = ROWS.filter((x) => x.ID !== id); saveCache(); closeModal(); toast('Jurnal dihapus', 'ok'); location.hash = '#/'; }
      catch (e) { toast(e.message, 'err'); $('#yes', m).disabled = false; }
    };
  });
  el.querySelectorAll('img[data-big]').forEach((im) => im.onclick = () => modal(`<img class="full" src="${img(im.dataset.big, 2000)}"><br><br><a class="btn light" target="_blank" href="https://drive.google.com/file/d/${esc(im.dataset.big)}/view">Buka di Google Drive</a><br><button class="btn ghost" id="cl">Tutup</button>`, (m) => $('#cl', m).onclick = closeModal));
}

// ---------- halaman: tambah / ubah ----------
let PASTE_TARGET = null;
function pageForm(el, id) {
  const c = cfg();
  const old = id ? ROWS.find((x) => x.ID === id) : null;
  if (id && !old) { el.innerHTML = '<div class="empty">Jurnal tidak ditemukan.</div>'; return; }
  const r = old ? Object.assign({}, old) : { Tanggal: today(), Jam: nowTime(), Pair: c.pair, Posisi: 'BUY', Lot: c.lot, Hasil: 'Open' };
  const nextNo = old ? old.No : (ROWS.reduce((m, x) => Math.max(m, +x.No || 0), 0) + 1);
  const shots = { FotoEntry: { id: r.FotoEntry || '', data: '' }, FotoHasil: { id: r.FotoHasil || '', data: '' } };
  const chipVals = { M15: splitV(r.M15), M5: splitV(r.M5), Konfirmasi: splitV(r.Konfirmasi) };

  const chipBox = (k, label) => {
    const extra = chipVals[k].filter((v) => !OPT[k].includes(v));
    return `<label class="f"><span>${label}</span><div class="chips" data-k="${k}">${OPT[k].map((o) => `<button type="button" class="${chipVals[k].includes(o) ? 'on' : ''}">${o}</button>`).join('')}</div>
      <input class="i" data-extra="${k}" placeholder="Lainnya (ketik sendiri)" value="${esc(extra.join(', '))}"></label>`;
  };
  const shotBox = (k, label) => `<label class="f"><span>${label}</span><div class="shot" data-k="${k}">
      <div class="pv"><img alt=""><button type="button" class="x" title="Hapus foto">×</button></div>
      <div class="acts">
        <button type="button" data-a="cam"><svg viewBox="0 0 24 24"><path d="M4 8h3l2-3h6l2 3h3v11H4z"/><circle cx="12" cy="13" r="3.5"/></svg>Kamera</button>
        <button type="button" data-a="gal"><svg viewBox="0 0 24 24"><rect x="3" y="4" width="18" height="16" rx="2"/><circle cx="9" cy="10" r="2"/><path d="m21 17-5-5-9 8"/></svg>Galeri</button>
        <button type="button" data-a="paste"><svg viewBox="0 0 24 24"><rect x="6" y="4" width="12" height="17" rx="2"/><path d="M9 4V3h6v1"/></svg>Tempel</button>
      </div>
      <input type="file" accept="image/*" capture="environment" data-in="cam" hidden>
      <input type="file" accept="image/*" data-in="gal" hidden>
      <div class="hint">Screenshot bisa langsung di-paste (Ctrl+V) setelah kotak ini dipilih</div>
    </div></label>`;

  el.innerHTML = `
    <h2>${old ? 'Ubah jurnal #' + esc(old.No) : 'Jurnal baru'}</h2>
    <div class="card">
      <div class="row">
        <label class="f"><span>No</span><input class="i num auto" value="${esc(nextNo)}${old ? '' : ' (otomatis)'}" readonly></label>
        <label class="f"><span>Hari</span><input class="i auto" id="hari" value="${esc(hariOf(r.Tanggal))}" readonly></label>
      </div>
      <div class="row">
        <label class="f"><span>Tanggal</span><input class="i" type="date" id="tgl" value="${esc(r.Tanggal)}"></label>
        <label class="f"><span>Jam</span><input class="i" type="time" id="jam" value="${esc(r.Jam || '')}"></label>
      </div>
      <div class="row">
        <label class="f"><span>Pair</span><input class="i" id="pair" value="${esc(r.Pair || '')}"></label>
        <label class="f"><span>Lot</span><input class="i num" id="lot" inputmode="decimal" value="${esc(r.Lot || '')}"></label>
      </div>
      <label class="f"><span>Posisi</span><div class="seg" id="pos"><button type="button" class="buy ${r.Posisi !== 'SELL' ? 'on' : ''}" data-v="BUY">BUY</button><button type="button" class="sell ${r.Posisi === 'SELL' ? 'on' : ''}" data-v="SELL">SELL</button></div></label>
    </div>
    <div class="card">
      ${chipBox('M15', 'M15')}
      ${chipBox('M5', 'M5')}
      ${chipBox('Konfirmasi', 'Konfirmasi')}
    </div>
    <div class="card">
      <div class="row">
        <label class="f"><span>Entry</span><input class="i num" id="Entry" inputmode="decimal" value="${esc(r.Entry ?? '')}"></label>
        <label class="f"><span>SL</span><input class="i num" id="SL" inputmode="decimal" value="${esc(r.SL ?? '')}"></label>
      </div>
      <div class="row">
        <label class="f"><span>TP1</span><input class="i num" id="TP1" inputmode="decimal" value="${esc(r.TP1 ?? '')}"></label>
        <label class="f"><span>TP2</span><input class="i num" id="TP2" inputmode="decimal" value="${esc(r.TP2 ?? '')}"></label>
        <label class="f"><span>TP3</span><input class="i num" id="TP3" inputmode="decimal" value="${esc(r.TP3 ?? '')}"></label>
      </div>
      <div class="muted" id="rr"></div>
    </div>
    <div class="card">
      ${shotBox('FotoEntry', 'Gambar saat buka posisi')}
      ${shotBox('FotoHasil', 'Gambar hasil')}
    </div>
    <div class="card">
      <label class="f"><span>Hasil</span><div class="chips res" id="hasil">${HASIL.map((h) => `<button type="button" data-v="${h}" class="${(r.Hasil || 'Open') === h ? 'on' : ''}">${h}</button>`).join('')}</div></label>
      <label class="f"><span>Profit / loss ($)</span><input class="i num" id="PL" inputmode="decimal" placeholder="contoh: 12.5 atau -8" value="${esc(r.PL ?? '')}"></label>
      <label class="f"><span>Catatan</span><textarea class="i" id="cat">${esc(r.Catatan || '')}</textarea></label>
    </div>
    <button class="btn green" id="save"><svg viewBox="0 0 24 24"><path d="M5 12l5 5L20 7"/></svg>Simpan</button>`;

  // hari otomatis dari tanggal
  $('#tgl', el).oninput = (e) => $('#hari', el).value = hariOf(e.target.value);
  // posisi
  el.querySelectorAll('#pos button').forEach((b) => b.onclick = () => { el.querySelectorAll('#pos button').forEach((x) => x.classList.toggle('on', x === b)); });
  // chips pilihan (boleh lebih dari satu)
  el.querySelectorAll('.chips[data-k] button').forEach((b) => b.onclick = () => b.classList.toggle('on'));
  // hasil (satu)
  el.querySelectorAll('#hasil button').forEach((b) => b.onclick = () => { el.querySelectorAll('#hasil button').forEach((x) => x.classList.toggle('on', x === b)); });
  // RR rencana
  const rrDraw = () => {
    const t = { Entry: $('#Entry', el).value, SL: $('#SL', el).value, TP1: $('#TP1', el).value, TP2: $('#TP2', el).value, TP3: $('#TP3', el).value };
    const p = ['TP1', 'TP2', 'TP3'].map((k) => { const v = rrOf(t, k); return v ? k + ' 1:' + v.toFixed(2) : ''; }).filter(Boolean);
    $('#rr', el).textContent = p.length ? 'RR  ' + p.join('   ') : '';
  };
  ['Entry', 'SL', 'TP1', 'TP2', 'TP3'].forEach((k) => $('#' + k, el).oninput = rrDraw); rrDraw();

  // foto
  // data = foto baru (base64), null = hapus foto, undefined = tampilkan yang tersimpan
  const setShot = (k, data) => {
    const box = el.querySelector(`.shot[data-k="${k}"]`);
    if (data === null) { shots[k].data = ''; shots[k].id = ''; }
    else if (data) shots[k].data = data;
    const src = shots[k].data || img(shots[k].id, 1000);
    box.classList.toggle('has', !!src);
    $('.pv img', box).src = src || '';
  };
  el.querySelectorAll('.shot').forEach((box) => {
    const k = box.dataset.k;
    setShot(k);
    const pick = (inp) => inp.onchange = async () => { const f = inp.files[0]; inp.value = ''; if (!f) return; try { setShot(k, await compress(f)); } catch (e) { toast(e.message, 'err'); } };
    pick($('[data-in="cam"]', box)); pick($('[data-in="gal"]', box));
    box.onclick = (e) => { el.querySelectorAll('.shot').forEach((x) => x.classList.toggle('target', x === box)); PASTE_TARGET = { k, set: setShot }; };
    $('[data-a="cam"]', box).onclick = () => $('[data-in="cam"]', box).click();
    $('[data-a="gal"]', box).onclick = () => $('[data-in="gal"]', box).click();
    $('[data-a="paste"]', box).onclick = async () => {
      PASTE_TARGET = { k, set: setShot };
      try {
        if (!navigator.clipboard || !navigator.clipboard.read) throw new Error('x');
        const items = await navigator.clipboard.read();
        for (const it of items) { const t = it.types.find((x) => x.startsWith('image/')); if (t) { setShot(k, await compress(await it.getType(t))); return; } }
        toast('Tidak ada gambar di clipboard. Salin / screenshot dulu.', 'err');
      } catch (_) { toast('Tekan lama kotak ini lalu pilih Tempel, atau Ctrl+V', ''); }
    };
    $('.x', box).onclick = (e) => { e.preventDefault(); e.stopPropagation(); setShot(k, null); };
  });
  PASTE_TARGET = { k: r.FotoEntry ? 'FotoHasil' : 'FotoEntry', set: setShot };
  el.querySelector(`.shot[data-k="${PASTE_TARGET.k}"]`).classList.add('target');

  // simpan
  $('#save', el).onclick = async () => {
    const btn = $('#save', el); btn.disabled = true;
    try {
      const val = (k) => { const on = [...el.querySelectorAll(`.chips[data-k="${k}"] button.on`)].map((b) => b.textContent); const ex = $(`[data-extra="${k}"]`, el).value.split(',').map((s) => s.trim()).filter(Boolean); return [...on, ...ex].join(', '); };
      const d = {
        Tanggal: $('#tgl', el).value || today(), Hari: hariOf($('#tgl', el).value || today()), Jam: $('#jam', el).value,
        Pair: $('#pair', el).value.trim().toUpperCase(), Lot: $('#lot', el).value.trim(),
        Posisi: el.querySelector('#pos button.on').dataset.v,
        M15: val('M15'), M5: val('M5'), Konfirmasi: val('Konfirmasi'),
        Entry: $('#Entry', el).value.trim(), SL: $('#SL', el).value.trim(), TP1: $('#TP1', el).value.trim(), TP2: $('#TP2', el).value.trim(), TP3: $('#TP3', el).value.trim(),
        Hasil: el.querySelector('#hasil button.on').dataset.v, PL: $('#PL', el).value.trim(), Catatan: $('#cat', el).value
      };
      const hitTp = /^TP/.test(d.Hasil) ? d.Hasil : 'TP1';
      const rr = rrOf(d, hitTp); d.RR = rr ? rr.toFixed(2) : '';
      for (const k of ['FotoEntry', 'FotoHasil']) {
        if (shots[k].data) {
          btn.textContent = 'Mengunggah foto…';
          const up = await api('upload', { name: k + '-' + d.Tanggal + '-' + Date.now() + '.jpg', mime: 'image/jpeg', data: shots[k].data.split(',')[1] });
          shots[k].id = up.id; shots[k].data = '';
        }
        d[k] = shots[k].id;
      }
      btn.textContent = 'Menyimpan…';
      if (old) d.ID = old.ID;
      const j = await api('save', { data: d });
      const row = j.row; row.Tanggal = String(row.Tanggal).slice(0, 10);
      if (old) ROWS = ROWS.map((x) => x.ID === row.ID ? Object.assign({}, x, row) : x); else ROWS.push(row);
      saveCache();
      S.set({ pair: d.Pair || c.pair, lot: d.Lot || c.lot });
      toast(old ? 'Jurnal diperbarui' : 'Jurnal #' + row.No + ' tersimpan', 'ok');
      location.hash = '#/t/' + row.ID;
    } catch (e) {
      toast(e.message, 'err'); btn.disabled = false; btn.innerHTML = 'Simpan';
    }
  };
}
function splitV(s) { return String(s || '').split(',').map((x) => x.trim()).filter(Boolean); }

// tempel screenshot (Ctrl+V / tekan lama > Tempel)
document.addEventListener('paste', async (e) => {
  if (!PASTE_TARGET || !document.querySelector('.shot')) return;
  const it = [...(e.clipboardData?.items || [])].find((x) => x.type.startsWith('image/'));
  if (!it) return;
  e.preventDefault();
  try { PASTE_TARGET.set(PASTE_TARGET.k, await compress(it.getAsFile())); toast('Gambar ditempel', 'ok'); } catch (err) { toast(err.message, 'err'); }
});

// ---------- halaman: statistik ----------
function pageStats(el) {
  const done = ROWS.filter((r) => r.Hasil && r.Hasil !== 'Open');
  const w = done.filter(isWin).length, l = done.filter(isLoss).length;
  const pl = done.reduce((s, r) => s + (num(r.PL) || 0), 0);
  const group = (fn) => {
    const m = {};
    done.forEach((r) => fn(r).forEach((k) => { if (!k) return; m[k] = m[k] || { n: 0, w: 0, l: 0, pl: 0 }; m[k].n++; if (isWin(r)) m[k].w++; if (isLoss(r)) m[k].l++; m[k].pl += num(r.PL) || 0; }));
    return Object.entries(m).sort((a, b) => b[1].n - a[1].n);
  };
  const bars = (title, rows) => rows.length ? `<div class="card"><h3>${title}</h3><div class="bars">${rows.map(([k, v]) => {
    const wr = v.w + v.l ? Math.round(v.w / (v.w + v.l) * 100) : 0;
    return `<div class="b"><div class="t"><span>${esc(k)} <span class="muted">(${v.n})</span></span><span>${wr}% · <span class="${v.pl > 0 ? 'pos' : v.pl < 0 ? 'neg' : ''}">${money(v.pl)}</span></span></div><div class="g"><i style="width:${wr}%"></i></div></div>`;
  }).join('')}</div></div>` : '';
  const hasil = HASIL.map((h) => [h, done.filter((r) => r.Hasil === h).length]).filter((x) => x[1]);
  el.innerHTML = `
    <h2>Statistik</h2>
    <div class="sum"><div><small>Trade selesai</small><b>${done.length}</b></div><div><small>Win rate</small><b>${w + l ? Math.round(w / (w + l) * 100) : 0}%</b></div><div><small>P/L $</small><b>${money(pl)}</b></div></div>
    <div class="card"><h3>Hasil</h3><div class="chips">${hasil.map(([h, n]) => `<span class="bdg ${resCls(h)}" style="font-size:13px;padding:5px 10px">${h}: ${n}</span>`).join('') || '<span class="muted">Belum ada trade selesai</span>'}</div></div>
    ${bars('Per posisi', group((r) => [r.Posisi]))}
    ${bars('Per konfirmasi', group((r) => splitV(r.Konfirmasi)))}
    ${bars('Per kondisi M15', group((r) => splitV(r.M15)))}
    ${bars('Per kondisi M5', group((r) => splitV(r.M5)))}
    ${bars('Per hari', group((r) => [r.Hari]))}
    ${bars('Per pair', group((r) => [r.Pair]))}`;
}

// ---------- halaman: setelan ----------
function pageSet(el) {
  const c = cfg();
  el.innerHTML = `
    <h2>Setelan</h2>
    <div class="card">
      <label class="f"><span>URL server (Apps Script, berakhiran /exec)</span><input class="i" id="url" value="${esc(c.url)}" placeholder="https://script.google.com/macros/s/.../exec"></label>
      <label class="f"><span>Kunci</span><input class="i" id="key" type="password" value="${esc(c.key)}" placeholder="sama dengan KUNCI di Code.gs"></label>
      <div class="row"><button class="btn light" id="test">Tes koneksi</button><button class="btn" id="sv">Simpan</button></div>
    </div>
    <div class="card">
      <label class="f"><span>Pair bawaan</span><input class="i" id="pair" value="${esc(c.pair)}"></label>
      <label class="f"><span>Lot bawaan</span><input class="i num" id="lot" inputmode="decimal" value="${esc(c.lot)}"></label>
    </div>
    <div class="card">
      <h3>Cara menghubungkan</h3>
      <ol class="muted" style="padding-left:18px;margin:0">
        <li>Buat Google Spreadsheet baru.</li>
        <li>Ekstensi › Apps Script, tempel isi <a href="apps-script/Code.gs" target="_blank">Code.gs</a>, ganti KUNCI.</li>
        <li>Terapkan › Deployment baru › Aplikasi web (Jalankan sebagai: Saya, Akses: Siapa saja).</li>
        <li>Salin URL /exec ke sini bersama kuncinya.</li>
      </ol>
    </div>
    <p class="muted" style="text-align:center">Versi ${APP_VERSION}</p>`;
  const save = () => S.set({ url: $('#url', el).value.trim() === SERVER ? '' : $('#url', el).value.trim(), key: $('#key', el).value, pair: $('#pair', el).value.trim().toUpperCase() || 'XAUUSD', lot: $('#lot', el).value.trim() || '0.01' });
  $('#sv', el).onclick = async () => { save(); toast('Setelan disimpan', 'ok'); await loadRows(); location.hash = '#/'; };
  $('#test', el).onclick = async () => { save(); try { const j = await api('ping'); toast('Terhubung ke "' + j.sheet + '"', 'ok'); } catch (e) { toast(e.message, 'err'); } };
}

// ---------- router ----------
function route() {
  closeModal();
  const h = location.hash.replace(/^#/, '') || '/';
  const el = $('#view'); el.innerHTML = '';
  let tab = 'jurnal';
  if (h === '/baru') { tab = 'baru'; pageForm(el); }
  else if (h.startsWith('/edit/')) { tab = ''; pageForm(el, h.slice(6)); }
  else if (h.startsWith('/t/')) { tab = ''; pageDetail(el, h.slice(3)); }
  else if (h === '/statistik') { tab = 'statistik'; pageStats(el); }
  else if (h === '/setelan') { tab = ''; pageSet(el); }
  else { PASTE_TARGET = null; pageList(el); }
  document.querySelectorAll('.bnav a').forEach((a) => a.classList.toggle('on', a.dataset.tab === tab));
  window.scrollTo(0, 0);
}
window.addEventListener('hashchange', route);
$('#btnSet').onclick = () => location.hash = '#/setelan';
$('#btnSync').onclick = async () => { await loadRows(true); const h = location.hash; if (!/^#\/(baru|edit)/.test(h)) route(); };
// matikan menu tekan-lama Chrome kecuali di input & kotak foto (untuk Tempel)
document.addEventListener('contextmenu', (e) => { if (!e.target.closest('input, textarea, .shot')) e.preventDefault(); });

if (!cfg().key && !location.hash) location.replace('#/setelan');
route();
if (cfg().key) loadRows().then(() => { if (!/^#\/(baru|edit)/.test(location.hash)) route(); });
if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').catch(() => {});
