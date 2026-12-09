import { supa, rpc } from '../supa.js';
import { store, nameOf } from '../store.js';
import { esc, rp, num, fmtDateTime, on, modal, toast, toastErr, pageHead, emptyState, skeleton, beep, parseNum, statusTag } from '../ui.js';
import { scanBox, bindScan } from '../scanner.js';

// 2.73 / 2.74 Tukar barang: pesanan marketplace (ada resinya) yang barangnya kembali ke gudang lalu ditukar barang lain.
// Langkah 1 (di sini, admin / kepala gudang): scan resi -> centang barang yang dikembalikan (baik -> rak, rusak -> karantina).
//   Nilainya (harga jual di pesanan marketplace) tersimpan sebagai POTONGAN yang menunggu dipakai.
// Langkah 2 (Toko offline, kepala gudang / owner): pilih "Dari tukar barang", scan barang pengganti -> pembeli bayar selisihnya.
const canOffline = () => ['owner', 'kepala_gudang', 'supervisor'].includes(store.role);
const ST = { menunggu: ['Menunggu barang pengganti', 'yellow'], selesai: ['Selesai', 'green'], batal: ['Dibatalkan', 'red'] };

export default {
  tour: [
    { sel: '#scan', title: 'Scan resi pesanan', body: 'Scan / ketik resi atau no. pesanan marketplace yang barangnya ditukar pembeli.' },
    { sel: '#hist', title: 'Riwayat tukar', body: 'Menunggu = barang kembali sudah diterima, tinggal pilih barang pengganti di Toko offline. Selesai = sudah ditukar, pembeli membayar selisihnya.' }
  ],
  async render(el) {
    el.innerHTML = `${pageHead('Tukar barang', 'Langkah 1: scan resi & centang barang yang dikembalikan pembeli. Langkah 2: di Toko offline pilih "Dari tukar barang", scan barang pengganti — pembeli hanya membayar selisihnya.')}
      <div class="stack"><div class="card" id="scan">${scanBox('stk', 'Scan resi / no. pesanan marketplace')}</div>
      <section class="card flush" id="hist">${skeleton()}</section></div>`;

    const loadHist = async () => {
      const box = el.querySelector('#hist');
      const { data, error } = await supa.from('tukar_barang').select('*, offline:offline_order_id(order_no, status)').order('created_at', { ascending: false }).limit(80);
      if (error) { box.innerHTML = `<div class="alert yellow" style="margin:14px">Menu ini butuh update database. Jalankan <b>update-2.73.sql</b>. (${esc(error.message)})</div>`; return; }
      box.innerHTML = `<div class="card-h"><h2>Riwayat tukar barang</h2></div>${data.length ? `<div class="list">${data.map((t) => `<div class="list-item"><div class="grow" style="min-width:0">
          <div class="row wrap"><b class="mono small">${esc(t.resi || '-')}</b><span class="tag ${(ST[t.status] || ST.menunggu)[1]}">${(ST[t.status] || ST.menunggu)[0]}</span>${t.offline?.order_no ? `<span class="tag blue">→ ${esc(t.offline.order_no)}</span>` : ''}</div>
          <div class="small">Kembali: ${t.kembali.map((k) => `${esc(k.name)} ×${k.qty}${k.rusak ? ` <span class="neg">(${k.rusak} rusak)</span>` : ''}`).join(' · ')}</div>
          ${t.ganti?.length ? `<div class="small">Ganti: ${t.ganti.map((g) => `${esc(g.name)} ×${g.qty}`).join(' · ')}</div>` : ''}
          <div class="xs muted">${fmtDateTime(t.created_at)} · ${esc(nameOf(t.created_by))}${t.note ? ' · ' + esc(t.note) : ''}</div></div>
          <div class="right">${t.status === 'selesai' ? `<div class="xs muted">potongan ${rp(t.dipakai)}</div><b>${rp(t.tambah)}</b><div class="xs muted">dibayar</div>
              <button class="btn btn-sm" data-nota="${t.offline_order_id}" style="margin-top:4px">Nota</button>`
            : t.status === 'menunggu' ? `<div class="xs muted">nilai potongan</div><b>${rp(t.kredit)}</b>
              ${canOffline() ? `<div class="row" style="gap:6px;margin-top:4px;justify-content:flex-end"><button class="btn btn-sm" data-batal="${t.id}">Batalkan</button><a class="btn btn-sm btn-primary" href="#/offline?tukar=${t.id}">Pilih barang pengganti</a></div>` : '<div class="xs muted">menunggu di Toko offline</div>'}`
            : `<div class="xs muted">${rp(t.kredit)}</div>`}</div></div>`).join('')}</div>`
        : emptyState('Belum ada tukar barang.', 'ret')}`;
    };
    on(el, 'click', '[data-nota]', async (e, b) => { const { printNota } = await import('./offline.js'); printNota(+b.dataset.nota); });
    on(el, 'click', '[data-batal]', async (e, b) => {
      const v = await modal({ title: 'Batalkan tukar barang?', body: '<p style="margin-top:0">Barang yang dikembalikan pembeli akan <b>keluar lagi dari stok</b> (dianggap dibawa kembali pembeli) dan potongannya hilang.</p><label class="field">Alasan<input class="input" id="alb" placeholder="mis. pembeli tidak jadi tukar"></label>',
        actions: [{ label: 'Tidak', value: null }, { label: 'Batalkan tukar', cls: 'btn-danger', onClick: (ov) => ov.querySelector('#alb').value || '-' }] });
      if (v == null) return;
      try { await rpc('tukar_batal', { p_id: +b.dataset.batal, p_reason: v === '-' ? null : v }); toast('Tukar barang dibatalkan', 'ok'); loadHist(); } catch (err) { toastErr(err); }
    });

    bindScan(el, 'stk', async (code) => {
      const c = code.trim().replace(/[^\w-]/g, '');
      if (!c) return { ok: false, title: 'Kode kosong' };
      const { data: os } = await supa.from('orders').select('*, stores(name)').or(`resi.ilike.${c},order_no.ilike.${c}`).neq('entry', 'offline').order('id', { ascending: false }).limit(1);
      const order = os?.[0];
      if (!order) { beep(false); return { ok: false, title: 'Pesanan tidak ditemukan', info: `${c} tidak ada di data pesanan (Catat pesanan / file Shopee). Barang lama di luar aplikasi bisa lewat Retur & cancel lalu Toko offline.` }; }
      if (['cancel', 'retur'].includes(order.status)) { beep(false); return { ok: false, title: `Pesanan ini sudah ${order.status}`, info: 'Pesanan cancel / retur tidak bisa ditukar.' }; }
      beep(true);
      tukarFlow(order, loadHist);
      return { ok: true, title: order.resi || order.order_no, info: order.stores?.name || '' };
    });
    loadHist();
  }
};

async function tukarFlow(order, after) {
  let info;
  try { info = await rpc('tukar_info', { p_order: order.id }); } catch (e) { return toastErr(e); }
  const back = (info || []).map((x) => ({ ...x, sisa: Math.max(x.qty - x.sudah_ditukar, 0), on: false, n: 0, rusak: 0 }));
  if (back.length === 1 && back[0].sisa > 0) { back[0].on = true; back[0].n = back[0].sisa; }
  let kreditManual = null;
  const kreditAuto = () => back.reduce((a, r) => a + (r.on ? r.n * Number(r.price || 0) : 0), 0);
  const kredit = () => (kreditManual == null ? kreditAuto() : kreditManual);

  const backHtml = () => back.length ? back.map((r, k) => {
    const dis = r.sisa <= 0;
    const kond = !r.on || !r.n ? '' : r.n === 1
      ? `<span class="seg"><button type="button" class="${r.rusak ? '' : 'on good'}" data-ok="${k}">Baik</button><button type="button" class="${r.rusak ? 'on bad' : ''}" data-bad="${k}">Rusak</button></span>`
      : `<span class="row" style="gap:4px;flex-wrap:nowrap"><span class="xs">rusak</span><button type="button" class="btn btn-sm" data-r="${k}" data-d="-1" aria-label="Kurangi rusak">−</button><b class="${r.rusak ? 'neg' : ''}" style="min-width:18px;text-align:center">${r.rusak}</b><button type="button" class="btn btn-sm" data-r="${k}" data-d="1" aria-label="Tambah rusak">+</button></span>`;
    return `<div class="rt-row ${r.on ? '' : 'off'}">
      <label class="rt-name"><input type="checkbox" data-on="${k}" ${r.on ? 'checked' : ''} ${dis ? 'disabled' : ''}><span><b>${esc(r.name)}</b><span class="xs muted mono"> ${esc(r.sku || '')}</span>
        <span class="xs muted"> · ${rp(r.price)}/pcs${r.sudah_ditukar ? ` · <span class="neg">sudah ditukar ${r.sudah_ditukar}</span>` : ''}</span></span></label>
      <div class="rt-ctl">${r.on && r.sisa > 1 ? `<span class="row" style="gap:4px;flex-wrap:nowrap"><span class="xs">kembali</span><button type="button" class="btn btn-sm" data-q="${k}" data-d="-1" aria-label="Kurangi">−</button><b style="min-width:30px;text-align:center">${r.n}/${r.sisa}</b><button type="button" class="btn btn-sm" data-q="${k}" data-d="1" aria-label="Tambah">+</button></span>` : ''}${kond}</div>
      ${r.on && r.n ? `<div class="xs muted" style="grid-column:1/-1">${r.n - r.rusak} baik → rak${r.rusak ? ` · <span class="neg">${r.rusak} rusak → karantina</span>` : ''} · nilai ${rp(r.n * r.price)}</div>` : ''}</div>`;
  }).join('') : '<div class="small muted">Barang pesanan ini tidak tercatat di aplikasi.</div>';
  const sumHtml = () => `<div class="line-row total"><span>Nilai potongan untuk barang pengganti</span><span>${rp(kredit())}</span></div>`;

  const res = await modal({
    title: `Tukar barang · ${order.resi || order.order_no}`,
    wide: true,
    body: `<div class="stack">
      <div class="card" style="background:var(--paper);padding:10px 12px"><div class="row wrap"><b>${esc(order.stores?.name || '-')}</b>${statusTag(order.status)}</div>
        <div class="small">Resi <b class="mono">${esc(order.resi || '-')}</b> · No. pesanan <span class="mono">${esc(order.order_no || '-')}</span></div>
        <div class="xs muted">Di-input ${fmtDateTime(order.created_at)}</div></div>
      <div><div class="small" style="font-weight:600;margin-bottom:6px">1. Barang yang dikembalikan pembeli</div>
        <div class="xs muted" style="margin-bottom:6px">Centang barang yang dikembalikan. Yang rusak ditandai (masuk karantina), yang baik kembali ke rak.</div>
        <div class="card" style="background:var(--paper);padding:6px 10px" id="tback">${backHtml()}</div></div>
      <div><div class="small" style="font-weight:600;margin-bottom:6px">2. Nilai potongan</div>
        <div id="tsum">${sumHtml()}</div>
        <label class="field" style="margin-top:6px">Nilai potongan (bisa diubah, kosongkan = harga jual di pesanan)<input class="input num" id="tkr" data-money inputmode="numeric" placeholder="${num(kreditAuto())}"></label>
        <div class="grid g2"><label class="field">Nama pembeli (opsional)<input class="input" id="tnm" value="${esc(order.customer_name || '')}"></label>
          <label class="field">No. HP (opsional)<input class="input" id="thp" inputmode="tel" value="${esc(order.customer_phone || '')}"></label></div>
        <label class="field">Catatan<input class="input" id="tnt" placeholder="mis. salah warna, minta tukar ke warna hitam"></label>
        <div class="alert blue small">Setelah disimpan, barang pengganti dipilih di <b>Toko offline › Dari tukar barang</b>. Pembeli hanya membayar selisihnya.</div></div>
      <div class="xs neg" id="twarn"></div></div>`,
    actions: [{ label: 'Batal', value: null }, { label: 'Simpan barang kembali', cls: 'btn-primary', onClick: async (ov) => {
      const w = ov.querySelector('#twarn');
      const kembali = back.filter((r) => r.on && r.n > 0).map((r) => ({ product_id: r.product_id, qty: r.n, rusak: r.rusak }));
      if (!kembali.length) { w.textContent = 'Centang dulu barang yang dikembalikan pembeli.'; toast(w.textContent, 'err'); return false; }
      return rpc('tukar_terima', { p: { order_id: order.id, kembali, kredit: kreditManual,
        name: ov.querySelector('#tnm').value, phone: ov.querySelector('#thp').value, note: ov.querySelector('#tnt').value } });
    } }],
    onOpen: (ov) => {
      const repaint = () => { ov.querySelector('#tback').innerHTML = backHtml(); ov.querySelector('#tsum').innerHTML = sumHtml(); if (kreditManual == null) ov.querySelector('#tkr').placeholder = num(kreditAuto()); };
      ov.addEventListener('change', (e) => {
        const c = e.target.closest('[data-on]');
        if (c) { const r = back[+c.dataset.on]; r.on = c.checked; r.n = r.on ? Math.max(r.n, 1) : 0; r.rusak = Math.min(r.rusak, r.n); repaint(); }
      });
      ov.querySelector('#tkr').addEventListener('input', (e) => { const v = e.target.value.trim(); kreditManual = v === '' ? null : Math.max(parseNum(v) || 0, 0); ov.querySelector('#tsum').innerHTML = sumHtml(); });
      ov.addEventListener('click', (e) => {
        const g = (a) => e.target.closest(`[${a}]`);
        let b;
        if ((b = g('data-ok'))) { back[+b.dataset.ok].rusak = 0; return repaint(); }
        if ((b = g('data-bad'))) { back[+b.dataset.bad].rusak = 1; return repaint(); }
        if ((b = g('data-r'))) { const r = back[+b.dataset.r]; r.rusak = Math.min(Math.max(r.rusak + +b.dataset.d, 0), r.n); return repaint(); }
        if ((b = g('data-q'))) { const r = back[+b.dataset.q]; r.n = Math.min(Math.max(r.n + +b.dataset.d, 0), r.sisa); r.on = r.n > 0; r.rusak = Math.min(r.rusak, r.n); return repaint(); }
      });
    }
  });
  if (res) {
    toast(`Barang kembali tersimpan. Potongan ${rp(res.kredit)} menunggu barang pengganti di Toko offline.`, 'ok');
    after && after();
    if (canOffline()) location.hash = `#/offline?tukar=${res.id}`;
  }
}
