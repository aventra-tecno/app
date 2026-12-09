import { supa, rpc } from '../supa.js';
import { store, nameOf } from '../store.js';
import { esc, rp, num, fmtDateTime, on, modal, toast, toastErr, pageHead, emptyState, skeleton, beep, parseNum, statusTag } from '../ui.js';
import { scanBox, bindScan } from '../scanner.js';
import { bindProductSearch } from '../daftar-file.js';

// 2.73 Tukar barang: pesanan marketplace (ada resinya) yang barangnya kembali ke gudang lalu ditukar barang lain.
// Barang yang kembali dicentang (baik -> rak, rusak -> karantina), barang pengganti dipilih,
// lalu tersimpan sebagai pesanan Toko offline bertanda TUKAR: nilai barang yang kembali jadi potongan,
// jadi Toko offline hanya mencatat selisih yang dibayar pembeli.
const PAY = ['Tunai', 'Transfer', 'QRIS'];
const priceOf = (p) => Number(p.harga_shopee) || Number(p.macallan) || 0;

export default {
  tour: [
    { sel: '#scan', title: 'Scan resi pesanan', body: 'Scan / ketik resi atau no. pesanan marketplace yang barangnya ditukar pembeli.' },
    { sel: '#hist', title: 'Riwayat tukar', body: 'Semua tukar barang. Pesanan penggantinya tercatat di Toko offline dengan nomor OFL-…, hanya selisih harga yang dihitung omzet.' }
  ],
  async render(el) {
    el.innerHTML = `${pageHead('Tukar barang', 'Pesanan marketplace yang barangnya kembali ke gudang lalu ditukar barang lain. Pembeli hanya membayar selisihnya, tercatat di Toko offline.')}
      <div class="stack"><div class="card" id="scan">${scanBox('stk', 'Scan resi / no. pesanan marketplace')}</div>
      <section class="card flush" id="hist">${skeleton()}</section></div>`;

    const loadHist = async () => {
      const box = el.querySelector('#hist');
      const { data, error } = await supa.from('tukar_barang').select('*, offline:offline_order_id(order_no, status)').order('created_at', { ascending: false }).limit(60);
      if (error) { box.innerHTML = `<div class="alert yellow" style="margin:14px">Menu ini butuh update database. Jalankan <b>update-2.73.sql</b>. (${esc(error.message)})</div>`; return; }
      box.innerHTML = `<div class="card-h"><h2>Riwayat tukar barang</h2></div>${data.length ? `<div class="list">${data.map((t) => `<div class="list-item"><div class="grow" style="min-width:0">
          <div class="row wrap"><b class="mono small">${esc(t.resi || '-')}</b><span class="tag blue">→ ${esc(t.offline?.order_no || '-')}</span>${t.offline?.status === 'cancel' ? statusTag('cancel') : ''}</div>
          <div class="small">Kembali: ${t.kembali.map((k) => `${esc(k.name)} ×${k.qty}${k.rusak ? ` <span class="neg">(${k.rusak} rusak)</span>` : ''}`).join(' · ')}</div>
          <div class="small">Ganti: ${t.ganti.map((g) => `${esc(g.name)} ×${g.qty}`).join(' · ')}</div>
          <div class="xs muted">${fmtDateTime(t.created_at)} · ${esc(nameOf(t.created_by))}${t.note ? ' · ' + esc(t.note) : ''}</div></div>
          <div class="right"><div class="xs muted">potongan ${rp(t.dipakai)}</div><b>${rp(t.tambah)}</b><div class="xs muted">dibayar</div>
          ${t.offline_order_id ? `<button class="btn btn-sm" data-nota="${t.offline_order_id}" style="margin-top:4px">Nota</button>` : ''}</div></div>`).join('')}</div>`
        : emptyState('Belum ada tukar barang.', 'ret')}`;
    };
    on(el, 'click', '[data-nota]', async (e, b) => { const { printNota } = await import('./offline.js'); printNota(+b.dataset.nota); });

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
  // barang yang dikembalikan pembeli
  const back = (info || []).map((x) => ({ ...x, sisa: Math.max(x.qty - x.sudah_ditukar, 0), on: false, n: 0, rusak: 0 }));
  if (back.length === 1 && back[0].sisa > 0) { back[0].on = true; back[0].n = back[0].sisa; }
  // barang pengganti
  const ganti = [];
  let kreditManual = null;
  const kreditAuto = () => back.reduce((a, r) => a + (r.on ? r.n * Number(r.price || 0) : 0), 0);
  const kredit = () => (kreditManual == null ? kreditAuto() : kreditManual);
  const avail = (p) => Number(p.stock || 0) + Number(p.meja_qty || 0);
  const totNew = () => ganti.reduce((a, g) => a + g.qty * g.price, 0);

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

  const gantiHtml = () => ganti.length ? ganti.map((g, k) => `<div class="rt-row">
      <div class="rt-name" style="cursor:default"><span><b>${esc(g.p.name)}</b><span class="xs muted mono"> ${esc(g.p.sku)}</span><span class="xs muted"> · rak ${esc(g.p.rack_code || '–')} · stok ${avail(g.p)}</span></span></div>
      <div class="rt-ctl"><span class="seg"><button type="button" class="${g.source === 'rak' ? 'on good' : ''}" data-src="${k}:rak" ${avail(g.p) < g.qty ? 'disabled' : ''}>Ambil di rak</button><button type="button" class="${g.source === 'win' ? 'on good' : ''}" data-src="${k}:win">Beli WIN</button></span>
        <label class="xs muted">Jumlah<input class="input sm num" data-gq="${k}" value="${g.qty}" inputmode="numeric" style="width:56px"></label>
        <label class="xs muted">Harga<input class="input sm num" data-gp="${k}" data-money value="${num(g.price)}" inputmode="numeric" style="width:100px"></label>
        <button type="button" class="btn btn-ghost btn-sm" data-gdel="${k}" aria-label="Hapus" style="color:var(--red)">✕</button></div></div>`).join('')
    : '<div class="small muted">Belum ada barang pengganti. Scan kode atau ketik nama barangnya.</div>';

  const sumHtml = () => {
    const k = kredit(), n = totNew(), bayar = Math.max(n - k, 0);
    return `<div class="line-row"><span>Nilai barang yang dikembalikan</span><span>${rp(k)}</span></div>
      <div class="line-row"><span>Barang pengganti</span><span>${rp(n)}</span></div>
      <div class="line-row total"><span>Pembeli bayar selisih</span><span>${rp(bayar)}</span></div>
      ${n < k && ganti.length ? `<div class="alert yellow small">Barang pengganti lebih murah ${rp(k - n)}. Selisih ini <b>tidak dikembalikan</b> ke pembeli (potongan dipakai ${rp(n)}).</div>` : ''}`;
  };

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
      <div><div class="small" style="font-weight:600;margin-bottom:6px">2. Barang pengganti</div>
        <input class="input" id="tgs" placeholder="Scan kode / ketik nama barang pengganti" autocomplete="off" enterkeyhint="done">
        <div class="xs" id="tmsg"></div>
        <div class="card" style="background:var(--paper);padding:6px 10px;margin-top:8px" id="tganti">${gantiHtml()}</div></div>
      <div><div class="small" style="font-weight:600;margin-bottom:6px">3. Pembayaran</div>
        <div id="tsum">${sumHtml()}</div>
        <div class="grid g2" style="margin-top:8px"><label class="field">Nilai barang dikembalikan (bisa diubah)<input class="input num" id="tkr" data-money inputmode="numeric" placeholder="${num(kreditAuto())}"></label>
          <label class="field">Pembayaran selisih<select class="input" id="tpay">${PAY.map((p) => `<option>${p}</option>`).join('')}</select></label></div>
        <div class="grid g2"><label class="field">Nama pembeli (opsional)<input class="input" id="tnm" value="${esc(order.customer_name || '')}"></label>
          <label class="field">Catatan<input class="input" id="tnt" placeholder="mis. salah warna"></label></div></div>
      <div class="xs neg" id="twarn"></div></div>`,
    actions: [{ label: 'Batal', value: null }, { label: 'Simpan & cetak nota', cls: 'btn-primary', onClick: async (ov) => {
      const w = ov.querySelector('#twarn');
      const kembali = back.filter((r) => r.on && r.n > 0).map((r) => ({ product_id: r.product_id, qty: r.n, rusak: r.rusak }));
      if (!kembali.length) { w.textContent = 'Centang dulu barang yang dikembalikan pembeli.'; toast(w.textContent, 'err'); return false; }
      if (!ganti.length) { w.textContent = 'Pilih dulu barang penggantinya.'; toast(w.textContent, 'err'); return false; }
      return rpc('tukar_simpan', { p: { order_id: order.id, kembali, kredit: kreditManual,
        ganti: ganti.map((g) => ({ product_id: g.p.id, qty: g.qty, price: g.price, source: g.source })),
        pay_method: ov.querySelector('#tpay').value, name: ov.querySelector('#tnm').value, note: ov.querySelector('#tnt').value } });
    } }],
    onOpen: (ov) => {
      const repaint = () => { ov.querySelector('#tback').innerHTML = backHtml(); ov.querySelector('#tganti').innerHTML = gantiHtml(); ov.querySelector('#tsum').innerHTML = sumHtml(); const kr = ov.querySelector('#tkr'); if (kr && kreditManual == null) kr.placeholder = num(kreditAuto()); };
      const paintSum = () => { ov.querySelector('#tsum').innerHTML = sumHtml(); };
      ov.addEventListener('change', (e) => {
        const c = e.target.closest('[data-on]');
        if (c) { const r = back[+c.dataset.on]; r.on = c.checked; r.n = r.on ? Math.max(r.n, 1) : 0; if (r.on && r.sisa === 1) r.n = 1; r.rusak = Math.min(r.rusak, r.n); return repaint(); }
        const q = e.target.closest('[data-gq]'); if (q) { const g = ganti[+q.dataset.gq]; g.qty = Math.max(parseInt(q.value, 10) || 1, 1); if (g.source === 'rak' && g.qty > avail(g.p)) g.source = 'win'; return repaint(); }
        const pr = e.target.closest('[data-gp]'); if (pr) { ganti[+pr.dataset.gp].price = Math.max(parseNum(pr.value) || 0, 0); return paintSum(); }
      });
      ov.querySelector('#tkr').addEventListener('input', (e) => { const v = e.target.value.trim(); kreditManual = v === '' ? null : Math.max(parseNum(v) || 0, 0); paintSum(); });
      ov.addEventListener('click', (e) => {
        const g = (a) => e.target.closest(`[${a}]`);
        let b;
        if ((b = g('data-ok'))) { back[+b.dataset.ok].rusak = 0; return repaint(); }
        if ((b = g('data-bad'))) { back[+b.dataset.bad].rusak = 1; return repaint(); }
        if ((b = g('data-r'))) { const r = back[+b.dataset.r]; r.rusak = Math.min(Math.max(r.rusak + +b.dataset.d, 0), r.n); return repaint(); }
        if ((b = g('data-q'))) { const r = back[+b.dataset.q]; r.n = Math.min(Math.max(r.n + +b.dataset.d, 0), r.sisa); r.on = r.n > 0; r.rusak = Math.min(r.rusak, r.n); return repaint(); }
        if ((b = g('data-src'))) { const [k, s] = b.dataset.src.split(':'); ganti[+k].source = s; return repaint(); }
        if ((b = g('data-gdel'))) { ganti.splice(+b.dataset.gdel, 1); return repaint(); }
      });
      const inp = ov.querySelector('#tgs'), msg = ov.querySelector('#tmsg');
      const add = (p) => {
        const cur = ganti.find((x) => x.p.id === p.id);
        if (cur) cur.qty++; else ganti.push({ p, qty: 1, price: priceOf(p), source: avail(p) > 0 ? 'rak' : 'win' });
        const it = ganti.find((x) => x.p.id === p.id);
        if (it.source === 'rak' && it.qty > avail(p)) it.source = 'win';
        beep(true); msg.innerHTML = `<span class="pos">✓ ${esc(p.name)}</span>`; repaint();
      };
      const ps = bindProductSearch(inp, add, { extraInfo: (p) => `stok ${avail(p)} · ${rp(priceOf(p))}` });
      inp.addEventListener('keydown', async (e) => {
        if (e.key !== 'Enter') return;
        e.preventDefault();
        const c = inp.value.trim(); if (!c) return;
        const pid = await rpc('find_product', { p_code: c }).catch(() => null);
        if (!pid) { beep(false); msg.innerHTML = `<span class="neg">✗ ${esc(c)} tidak dikenal. Ketik nama barangnya lalu pilih dari daftar.</span>`; return; }
        const { data: p } = await supa.from('products').select('id, sku, name, rack_code, stock, meja_qty, harga_beli, harga_shopee, macallan').eq('id', pid).maybeSingle();
        ps.clear(); if (p) add(p);
      });
    }
  });
  if (res) {
    toast(`Tukar barang tersimpan (${res.order_no}). Pembeli bayar ${rp(res.total)}.`, 'ok');
    after && after();
    const { printNota } = await import('./offline.js'); printNota(res.id);
  }
}
