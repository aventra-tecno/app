import { supa, rpc } from '../supa.js';
import { store, nameOf } from '../store.js';
import { esc, rp, fmtDateTime, chips, on, modal, toast, toastErr, pageHead, emptyState, skeleton, photoField, bindPhoto, photoUrl, beep, parseNum, statusTag } from '../ui.js';
import { scanBox, bindScan } from '../scanner.js';
import { bindProductSearch } from '../daftar-file.js';

// 2.64 paket retur / cancel yang kembali bisa langsung di-scan di gudang.
// 2.71 scan resi -> centang barang yang ada -> tandai yang rusak per barang -> pilih Cancel / Retur -> simpan. Bisa diedit.
const isCancel = (t) => t === 'cancel';
const typeTag = (t) => `<span class="tag ${isCancel(t) ? 'yellow' : 'red'}">${isCancel(t) ? 'Cancel' : 'Retur'}</span>`;
export const condInfo = (r) => !r.condition ? '' : r.condition === 'baik'
  ? '<span class="tag green">Baik · kembali ke stok</span>' : r.condition === 'sebagian' ? '<span class="tag yellow">Sebagian rusak · sisanya ke stok</span>' : '<span class="tag red">Rusak · masuk karantina</span>';

export default {
  tour: [
    { sel: '#scan', title: 'Scan paket yang kembali', body: 'Scan resi paket retur / cancel yang datang ke gudang. Barang di dalamnya tinggal dicentang, yang rusak ditandai per barang. Tidak perlu menunggu file Shopee.' },
    { sel: '#list', title: 'Daftar retur & cancel', body: 'Menunggu = sudah tercatat (dari file Shopee) tapi paketnya belum di-scan. Sudah diproses = barang sudah dicek dan kembali ke stok / karantina; bisa diedit kalau ada yang salah.' }
  ],
  async render(el, ctx = {}) {
    const params = ctx.params || {};
    let tab = params.tab === 'selesai' ? 'selesai' : 'menunggu';
    const canProcess = ['owner', 'kepala_gudang', 'supervisor', 'admin'].includes(store.role);
    el.innerHTML = `${pageHead('Retur & cancel', 'Paket retur / cancel yang kembali langsung di-scan resi & barangnya di gudang, lalu pilih Cancel atau Retur. Yang lewat batas waktu dilaporkan ke owner.')}
      <div class="stack">${canProcess ? `<div class="card" id="scan">${scanBox('sb', 'Scan resi paket yang kembali / no. pesanan')}</div>` : ''}
      ${chips('t', [['menunggu', 'Menunggu di-scan'], ['selesai', 'Sudah diproses']], tab)}<div id="list">${skeleton()}</div></div>`;
    const load = async () => {
      const box = el.querySelector('#list');
      const { data, error } = await supa.from('returns').select('*').eq('status', tab).order('created_at', { ascending: tab === 'menunggu' }).limit(200);
      if (error) return toastErr(error);
      // barang di tiap resi (untuk daftar "Sudah diproses")
      const ids = [...new Set(data.map((r) => r.order_id).filter(Boolean))];
      const items = {};
      if (tab === 'selesai' && ids.length) {
        const { data: it } = await supa.from('order_items').select('order_id, name, qty, ready_qty').in('order_id', ids.slice(0, 200));
        (it || []).forEach((i) => (items[i.order_id] ||= []).push(i));
      }
      const grace = store.settings.retur_grace_days || 2;
      box.innerHTML = data.length ? `<div class="card flush"><div class="list">${data.map((r) => {
        const days = Math.floor((Date.now() - new Date(r.shopee_received_at || r.created_at)) / 864e5);
        const its = (items[r.order_id] || []).map((i) => `${esc(i.name)} ×${isCancel(r.type) ? (i.ready_qty || i.qty) : i.qty}`).join(' · ');
        return `<div class="list-item"><div class="grow" style="min-width:0"><div class="row wrap">${typeTag(r.type)}<b class="mono small">${esc(r.resi || r.order_no || '-')}</b>
          ${r.status === 'menunggu' && days >= grace ? `<span class="tag solid-red">${days} hari</span>` : ''}${condInfo(r)}</div>
          ${its ? `<div class="small" style="margin-top:2px">${its}</div>` : ''}
          <div class="xs muted">${esc(r.reason || '')} · pesanan ${esc(r.order_no || '-')} · ${fmtDateTime(r.created_at)}${r.status === 'selesai' ? ` · diproses ${esc(nameOf(r.scanned_by))}, rugi ${rp(Number(r.loss_amount || 0) + Number(r.ongkir_loss || 0))}` : ''}</div></div>
          ${r.status === 'menunggu' && canProcess ? `<button class="btn btn-sm btn-primary" data-proc="${r.id}">Proses</button>` : `<span class="row" style="gap:6px;flex-wrap:nowrap">${r.photo ? `<button class="btn btn-sm" data-photo="${esc(r.photo)}">Foto</button>` : ''}${canProcess ? `<button class="btn btn-sm" data-edit="${r.id}">Edit</button>` : ''}</span>`}</div>`;
      }).join('')}</div></div>` : `<div class="card">${emptyState(tab === 'menunggu' ? 'Tidak ada retur / cancel yang menunggu.' : 'Belum ada.', 'ret')}</div>`;
    };
    on(el, 'click', '[data-chips="t"] .chip', (e, b) => { tab = b.dataset.v; b.parentElement.querySelectorAll('.chip').forEach((c) => c.classList.toggle('on', c === b)); load(); });
    on(el, 'click', '[data-proc]', async (e, b) => {
      const { data: r } = await supa.from('returns').select('*').eq('id', +b.dataset.proc).single();
      const o = r?.order_id ? (await supa.from('orders').select('*, stores(name)').eq('id', r.order_id).maybeSingle()).data : null;
      packageFlow({ ret: r, order: o, after: load });
    });
    // 2.71 edit retur / cancel yang sudah diproses
    on(el, 'click', '[data-edit]', async (e, b) => openEdit(+b.dataset.edit, load));
    on(el, 'click', '[data-photo]', async (e, b) => { const u = await photoUrl(b.dataset.photo); modal({ title: 'Foto barang retur', body: `<img src="${u}" alt="Foto retur" style="border-radius:8px">` }); });
    if (canProcess) bindScan(el, 'sb', async (code) => {
      const c = code.trim().replace(/[^\w-]/g, '');
      if (!c) return { ok: false, title: 'Kode kosong' };
      // 1) retur / cancel yang sudah tercatat (file Shopee / scan sebelumnya)
      const { data: rs } = await supa.from('returns').select('*').or(`resi.ilike.${c},order_no.ilike.${c},return_no.ilike.${c}`).order('id', { ascending: false }).limit(5);
      const open = (rs || []).find((x) => x.status === 'menunggu');
      const done = (rs || []).find((x) => x.status === 'selesai');
      // 2) resi / no. pesanan yang pernah di-input di aplikasi (kapan pun)
      const { data: os } = await supa.from('orders').select('*, stores(name)').or(`resi.ilike.${c},order_no.ilike.${c}`).order('id', { ascending: false }).limit(1);
      const order = os?.[0] || ((open || done)?.order_id ? (await supa.from('orders').select('*, stores(name)').eq('id', (open || done).order_id).maybeSingle()).data : null);
      if (!open && done) { beep(false); doneInfo(done, order, canProcess ? load : null); return { ok: false, title: 'Paket ini sudah diproses', info: `${done.type === 'cancel' ? 'Cancel' : 'Retur'} · ${fmtDateTime(done.scanned_at || done.created_at)}` }; }
      if (!open && !order) { beep(false); notFound(c, load); return { ok: false, title: 'Tidak cocok dengan resi mana pun', info: c }; }
      beep(true);
      packageFlow({ ret: open || null, order, after: load });
      return { ok: true, title: `${order?.stores?.name || 'Paket'} · ${order?.resi || open?.resi || c}`, info: 'Centang barang yang ada, tandai yang rusak, lalu Simpan' };
    });
    load();
  }
};

const isNoPesanan = (c) => /^[0-9]/.test(c);   // no. pesanan Shopee diawali angka, resi diawali huruf
// 2.66 resi / no. pesanan tidak ada di database
async function notFound(code, after) {
  const what = isNoPesanan(code) ? 'Nomor pesanan' : 'Resi';
  const r = await modal({ title: 'Tidak cocok dengan resi mana pun', body: `<div class="stack">
      <div class="alert yellow">${what} <b class="mono">${esc(code)}</b> ${isNoPesanan(code) ? 'tidak pernah di-input' : 'tidak ada di database'}: tidak pernah di-scan / di-input di menu <b>Catat pesanan</b> maupun dari file pesanan Shopee (mungkin sebelum aplikasi dipakai).</div>
      <div class="small">Tetap tambahkan sebagai paket retur / cancel? Keterangannya: <i>Tidak ada di database input resi (Catat pesanan)</i>. Barang di dalam paket di-scan manual.</div>
      <a class="btn btn-sm" href="#/catat?q=${encodeURIComponent(code)}" data-close style="align-self:flex-start">${isNoPesanan(code) ? 'Cek nomor pesanan' : 'Cek resi'} di Catat pesanan</a></div>`,
    actions: [{ label: 'Tidak', value: null }, { label: 'Tambahkan', cls: 'btn-primary', value: 'add' }],
    onOpen: (ov, close) => ov.querySelector('[data-close]').addEventListener('click', () => close(null)) });
  if (r === 'add') packageFlow({ ret: null, order: null, code, after });
}
// paket yang sudah pernah diproses
async function openEdit(id, after) {
  const { data: r } = await supa.from('returns').select('*').eq('id', id).single();
  const o = r?.order_id ? (await supa.from('orders').select('*, stores(name)').eq('id', r.order_id).maybeSingle()).data : null;
  packageFlow({ ret: r, order: o, code: r?.resi || r?.order_no, after, edit: true });
}
async function doneInfo(r, order, after = null) {
  const { data: its } = r.order_id ? await supa.from('order_items').select('name, sku, qty, ready_qty').eq('order_id', r.order_id) : { data: [] };
  modal({ title: 'Paket ini sudah diproses', body: `<div class="stack">
    <div class="row wrap">${typeTag(r.type)}${condInfo(r)}<b class="mono">${esc(r.resi || r.order_no || '')}</b></div>
    <div class="small">${order ? `Toko <b>${esc(order.stores?.name || '-')}</b> · pesanan <span class="mono">${esc(order.order_no || '-')}</span> · ` : ''}diproses ${esc(nameOf(r.scanned_by))} · ${fmtDateTime(r.scanned_at || r.created_at)}</div>
    ${(its || []).length ? `<div class="card" style="background:var(--paper)">${its.map((i) => `<div class="line-row"><span>${esc(i.name)} <span class="xs muted mono">${esc(i.sku || '')}</span></span><b>×${r.type === 'cancel' ? (i.ready_qty || i.qty) : i.qty}</b></div>`).join('')}</div>` : ''}
    ${r.note ? `<div class="xs muted">${esc(r.note)}</div>` : ''}</div>`,
    actions: after ? [{ label: 'Tutup', value: null }, { label: 'Edit', cls: 'btn-primary', value: 'edit' }] : undefined }).then((v) => { if (v === 'edit') openEdit(r.id, after); });
}

// Saran jenis: dari file Shopee kalau ada; pesanan belum dibayar / dibatalkan -> Cancel; selain itu Retur.
function suggest(ret, order) {
  if (ret?.type) return { type: isCancel(ret.type) ? 'cancel' : 'retur', why: `Menurut file Shopee: <b>${isCancel(ret.type) ? 'Cancel' : 'Retur'}</b>${ret.reason ? ' · ' + esc(ret.reason) : ''}` };
  if (order && /batal|cancel/i.test(`${order.status || ''} ${order.cancel_status || ''}`)) return { type: 'cancel', why: 'Pesanan ini <b>dibatalkan</b> → disarankan <b>Cancel</b>.' };
  if (order && order.paid === false) return { type: 'cancel', why: 'Belum ada pembayaran (dana belum cair) untuk resi ini → disarankan <b>Cancel</b>. Ganti ke Retur kalau pembeli sudah bayar.' };
  if (order && order.paid) return { type: 'retur', why: 'Pesanan ini <b>sudah dibayar</b> → disarankan <b>Retur</b>.' };
  return { type: 'retur', why: 'Belum ada info dari Shopee. Pilih sesuai pemberitahuan di Shopee.' };
}

// 2.86 pecah complete set: pilih part yang rusak. Part baik -> stok satuan (kode part masing-masing),
// part rusak & part tanpa kode WIN -> karantina. Modal part = modal set dibagi menurut harga price list part.
async function pecahSet(r) {
  let parts;
  try { parts = await rpc('set_pecah_siapkan', { p_set: r.product_id }); } catch (e) { toastErr(e); return false; }
  if (!parts?.length) { toast('Isi complete set ini belum tercatat. Isi dulu di menu Isi complete set.', 'err'); return false; }
  const sel = new Set(r.pecah ? [...r.pecah.rusak] : []);
  const ok = await modal({
    title: `Pecah ${esc(r.name)}`,
    body: `<div class="small" style="margin-bottom:8px">Centang part yang <b>rusak</b>${r.rusak > 1 ? ` (berlaku untuk ${r.rusak} set yang rusak)` : ''}. Part lain masuk <b>stok satuan</b> sesuai kodenya, part rusak masuk <b>karantina</b>.</div>
      <div class="list no-page">${parts.map((p) => `<label class="list-item" style="gap:8px;align-items:flex-start">${p.ada_kode
        ? `<input type="checkbox" data-pr="${p.urut}" ${sel.has(p.urut) ? 'checked' : ''} style="margin-top:3px">`
        : '<input type="checkbox" checked disabled style="margin-top:3px">'}
        <span class="grow"><b>${esc(p.part_name)}</b>${(p.qty || 1) > 1 ? ` ×${p.qty}` : ''}<div class="xs muted mono">${esc(p.sku || '')}</div>${p.ada_kode ? '' : '<span class="tag yellow">tanpa kode WIN → karantina</span>'}</span></label>`).join('')}</div>`,
    actions: [{ label: 'Batal', value: false }, { label: 'Simpan pecah', cls: 'btn-primary', onClick: (ov) => {
      sel.clear(); ov.querySelectorAll('[data-pr]:checked').forEach((c) => sel.add(+c.dataset.pr));
      if (!sel.size && !parts.some((p) => !p.ada_kode)) { toast('Centang minimal 1 part yang rusak', 'err'); return false; }
      return true;
    } }]
  });
  if (!ok) return false;
  r.pecah = { parts, rusak: new Set(sel) };
  return true;
}

// 2.71 cukup scan resi -> barang di dalam paket tinggal dicentang, kondisi dicatat PER BARANG
// (1 resi isi 4 barang, rusak 1 -> 3 kembali ke rak, 1 ke karantina). Paket yang sudah diproses bisa diedit (edit = true).
async function packageFlow({ ret, order, code = null, after, edit = false }) {
  let rows;
  if (ret?.id) {
    const d = await rpc('retur_detail', { p_return: ret.id }).catch(() => null);
    rows = (d || []).map((x) => ({ ...x, on: edit ? x.baik + x.rusak > 0 : true, n: edit ? x.baik + x.rusak : null, rusak: edit ? x.rusak : 0 }));
  }
  if (!rows && order) {
    const { data } = await supa.from('order_items').select('product_id, sku, name, qty, ready_qty, products(rack_code)').eq('order_id', order.id);
    const m = new Map();
    (data || []).filter((i) => i.product_id).forEach((i) => { const r = m.get(i.product_id) || { product_id: i.product_id, sku: i.sku, name: i.name, rack_code: i.products?.rack_code, qty: 0, ready: 0, di_pesanan: true, on: true, n: null, rusak: 0 }; r.qty += i.qty || 0; r.ready += i.ready_qty || 0; m.set(i.product_id, r); });
    rows = [...m.values()];
  }
  rows ||= [];
  // 2.86 complete set: barang yang isinya tercatat di "Isi complete set" bisa DIPECAH saat ada part rusak
  const setSkus = new Set();
  const markSets = async () => {
    const skus = [...new Set(rows.map((r) => r.sku).filter((x) => x && !setSkus.has(x)))];
    if (!skus.length) return;
    const { data } = await supa.from('win_set_isi').select('set_sku').in('set_sku', skus).limit(1000);
    (data || []).forEach((x) => setSkus.add(x.set_sku));
  };
  await markSets().catch(() => {});
  const manual = !order && !ret?.order_id;   // tidak ada di database: barang ditambahkan dari scan / ketik
  const sg = edit ? { type: isCancel(ret.type) ? 'cancel' : 'retur', why: `Diproses ${esc(nameOf(ret.scanned_by))} · ${fmtDateTime(ret.scanned_at || ret.created_at)}. Ubah yang perlu, lalu Simpan.` } : suggest(ret, order);
  let type = sg.type, getPhoto;
  // jumlah yang seharusnya ada di paket: cancel = yang sudah disiapkan, retur = jumlah pesanan
  const need = (r) => (!r.di_pesanan ? Math.max(r.n || 0, 1) : type === 'cancel' && r.ready > 0 && !edit ? r.ready : r.qty) || 1;
  rows.forEach((r) => { if (r.n == null) r.n = need(r); });
  const tot = () => rows.reduce((a, r) => { if (r.on && r.n > 0) { a.baik += r.n - r.rusak; if (r.pecah) a.pecah += r.rusak; else a.rusak += r.rusak; } if (r.di_pesanan) a.hilang += Math.max(need(r) - (r.on ? r.n : 0), 0); return a; }, { baik: 0, rusak: 0, hilang: 0, pecah: 0 });
  // 2.86 isi barang yang dikirim ke server: set yang dipecah -> part baik ke stok satuan, part rusak / tanpa kode ke karantina
  const buildItems = () => {
    const m = new Map();
    const add = (o) => { const x = m.get(o.product_id); if (x) { x.baik += o.baik; x.rusak += o.rusak; } else m.set(o.product_id, { ...o }); };
    rows.filter((r) => r.on && r.n > 0).forEach((r) => {
      if (!r.pecah || !r.rusak) return add({ product_id: r.product_id, baik: r.n - r.rusak, rusak: r.rusak });
      add({ product_id: r.product_id, baik: r.n - r.rusak, rusak: 0 });
      r.pecah.parts.forEach((p) => {
        const q = (p.qty || 1) * r.rusak, bad = !p.ada_kode || r.pecah.rusak.has(p.urut);
        add({ product_id: p.product_id, baik: bad ? 0 : q, rusak: bad ? q : 0, set_id: r.product_id, ratio: p.ratio });
      });
    });
    return [...m.values()];
  };
  const pecahInfo = (r, k) => {
    if (!r.pecah) return `<div style="grid-column:1/-1"><button type="button" class="btn btn-sm" data-pecah="${k}">🔧 Hanya sebagian part yang rusak? Pecah jadi satuan</button></div>`;
    const nb = r.pecah.parts.filter((p) => p.ada_kode && !r.pecah.rusak.has(p.urut)).length, nr = r.pecah.parts.length - nb;
    return `<div class="xs" style="grid-column:1/-1;background:var(--paper);border-radius:8px;padding:6px 8px">🔧 <b>${r.rusak} set dipecah</b>: <span class="pos">${nb} part baik → stok satuan</span> · <span class="neg">${nr} part → karantina</span>
      <button type="button" class="btn btn-sm btn-ghost" data-pecah="${k}">Ubah</button><button type="button" class="btn btn-sm btn-ghost" data-unpecah="${k}">Batal pecah</button></div>`;
  };
  const rowHtml = (r, k) => {
    const max = Math.max(need(r), r.n);
    const kond = !r.on || !r.n ? '<span class="xs muted">tidak kembali</span>'
      : r.n === 1 ? `<span class="seg"><button type="button" class="${r.rusak ? '' : 'on good'}" data-ok="${k}">Baik</button><button type="button" class="${r.rusak ? 'on bad' : ''}" data-bad="${k}">Rusak</button></span>`
      : `<span class="row" style="gap:4px;flex-wrap:nowrap"><span class="xs">rusak</span><button type="button" class="btn btn-sm" data-r="${k}" data-d="-1" aria-label="Kurangi rusak">−</button><b class="${r.rusak ? 'neg' : ''}" style="min-width:18px;text-align:center">${r.rusak}</b><button type="button" class="btn btn-sm" data-r="${k}" data-d="1" aria-label="Tambah rusak">+</button></span>`;
    return `<div class="rt-row ${r.on ? '' : 'off'}">
      <label class="rt-name"><input type="checkbox" data-on="${k}" ${r.on ? 'checked' : ''}><span><b>${esc(r.name)}</b><span class="xs muted mono"> ${esc(r.sku || '')}</span>${r.rack_code ? `<span class="xs muted"> · rak ${esc(r.rack_code)}</span>` : ''}${!r.di_pesanan && !manual ? ' <span class="tag yellow">di luar pesanan</span>' : ''}</span></label>
      <div class="rt-ctl">${max > 1 || manual ? `<span class="row" style="gap:4px;flex-wrap:nowrap"><span class="xs">kembali</span><button type="button" class="btn btn-sm" data-q="${k}" data-d="-1" aria-label="Kurangi jumlah">−</button><b style="min-width:30px;text-align:center">${r.on ? r.n : 0}${r.di_pesanan ? `/${need(r)}` : ''}</b><button type="button" class="btn btn-sm" data-q="${k}" data-d="1" aria-label="Tambah jumlah">+</button></span>` : ''}${kond}</div>
      ${r.on && r.n > 1 ? `<div class="xs muted" style="grid-column:1/-1">${r.n - r.rusak} baik → rak${r.rusak ? ` · <span class="neg">${r.rusak} rusak → ${r.pecah ? 'dipecah' : 'karantina'}</span>` : ''}</div>` : ''}
      ${r.on && r.rusak > 0 && setSkus.has(r.sku) ? pecahInfo(r, k) : ''}</div>`;
  };
  const listHtml = () => (rows.length ? rows.map(rowHtml).join('') : `<div class="small muted">${manual ? 'Belum ada barang. Scan / ketik kode barang yang ada di dalam paket.' : 'Barang pesanan ini tidak tercatat di aplikasi (mungkin pesanan lama). Tetap bisa disimpan tanpa mengubah stok.'}</div>`);
  const sumHtml = () => { const t = tot(); return `<b class="pos">${t.baik} baik → rak</b> · <b class="${t.rusak ? 'neg' : ''}">${t.rusak} rusak → karantina</b>${t.pecah ? ` · <b>${t.pecah} set dipecah jadi satuan</b>` : ''}${t.hilang ? ` · <b class="neg">${t.hilang} tidak kembali</b>` : ''}`; };
  const res = await modal({
    title: `${edit ? 'Edit' : 'Paket kembali'} · ${order?.resi || ret?.resi || order?.order_no || ret?.order_no || code || ''}`,
    wide: true,
    body: `<div class="stack">
      ${order ? `<div class="card" style="background:var(--paper);padding:10px 12px"><div class="row wrap"><b>${esc(order.stores?.name || '-')}</b>${statusTag(order.status)}${order.paid ? '<span class="tag green">Sudah dibayar</span>' : '<span class="tag">Belum dibayar</span>'}</div>
          <div class="small">Resi <b class="mono">${esc(order.resi || '-')}</b> · No. pesanan <span class="mono">${esc(order.order_no || '-')}</span></div>
          <div class="xs muted">Resi di-input ${fmtDateTime(order.created_at)}${order.order_date ? ` · tanggal pesanan ${fmtDateTime(order.order_date)}` : ''}${order.entry === 'scan' ? ' · lewat Catat pesanan' : order.entry === 'file' ? ' · dari file Shopee' : ''}</div></div>`
        : manual ? `<div class="alert yellow small"><b class="mono">${esc(code || ret?.resi || ret?.order_no || '')}</b> tidak ada di database input resi (Catat pesanan). Tambahkan barang yang ada di dalam paket supaya stok / karantina ikut tercatat.</div>`
        : `<div class="small">pesanan <span class="mono">${esc(ret?.order_no || '-')}</span></div>`}
      <div><div class="row" style="justify-content:space-between;margin-bottom:6px"><div class="small" style="font-weight:600">1. Centang barang yang ada di dalam paket</div>
          <span class="row" style="gap:6px"><button type="button" class="btn btn-sm" data-all="baik">Semua baik</button><button type="button" class="btn btn-sm" data-all="rusak">Semua rusak</button></span></div>
        <div class="xs muted" style="margin-bottom:6px">Yang rusak cukup ditandai di barangnya. Barang tidak ada di paket → hilangkan centangnya.</div>
        <input class="input" id="isc" placeholder="${manual ? 'Scan kode / ketik nama barang yang ada di paket' : 'Tambah barang lain: scan kode / ketik nama barang'}" autocomplete="off" enterkeyhint="done" style="margin-bottom:8px">
        <div class="card" style="background:var(--paper);padding:6px 10px" id="ilist">${listHtml()}</div><div class="xs" id="imsg"></div>
        <div class="small" id="isum" style="margin-top:6px">${sumHtml()}</div></div>
      <div><div class="small" style="font-weight:600;margin-bottom:6px">2. Jenis</div>
        <div class="grid g2"><button type="button" class="cond-btn t-cancel ${type === 'cancel' ? 'on' : ''}" data-t="cancel" aria-pressed="${type === 'cancel'}"><span class="pick">✓ </span>Cancel<br><span class="xs" style="font-weight:400">pesanan batal sebelum diterima</span></button><button type="button" class="cond-btn t-retur ${type === 'retur' ? 'on' : ''}" data-t="retur" aria-pressed="${type === 'retur'}"><span class="pick">✓ </span>Retur<br><span class="xs" style="font-weight:400">pembeli mengembalikan barang</span></button></div>
        <div class="alert blue small" style="margin-top:8px">${sg.why}</div></div>
      ${photoField('rp', edit && ret.photo ? 'Ganti foto kondisi barang (kosongkan = foto lama tetap)' : 'Foto kondisi barang')}
      <div class="grid g2"><label class="field">Ongkir retur ditanggung toko<input class="input num" id="ong" inputmode="numeric" data-money value="${edit ? Number(ret.ongkir_loss || 0) : 0}"></label><label class="field">Catatan<input class="input" id="nt" value="${edit ? esc(String(ret.note || '').split(' · ').filter((x) => !/^(Diedit |Rusak: |Tidak kembali: |Barang: |Barang kurang: )/.test(x)).join(' · ')) : ''}"></label></div>
      <div class="xs neg" id="warn"></div>
    </div>`,
    actions: [{ label: 'Batal', value: null }, { label: edit ? 'Simpan perubahan' : 'Simpan', cls: 'btn-primary', onClick: async (ov) => {
      const w = ov.querySelector('#warn'), t = tot();
      const items = buildItems();
      if (!items.length && rows.length && !w.dataset.ok) {
        w.dataset.ok = '1'; w.innerHTML = 'Tidak ada barang yang dicentang. Tekan <b>Simpan</b> sekali lagi kalau paketnya memang kosong.';
        w.scrollIntoView({ block: 'nearest', behavior: 'smooth' }); toast('Tidak ada barang yang dicentang. Tekan Simpan sekali lagi untuk tetap menyimpan.', 'err'); return false;
      }
      const hilang = rows.filter((r) => r.di_pesanan && need(r) > (r.on ? r.n : 0)).map((r) => `${r.name} ${r.on ? r.n : 0}/${need(r)}`);
      const rusak = rows.filter((r) => r.on && r.rusak).map((r) => `${r.name} ×${r.rusak}${r.pecah ? ` (dipecah jadi satuan, part rusak: ${r.pecah.parts.filter((p) => p.ada_kode && r.pecah.rusak.has(p.urut)).map((p) => p.part_name).join(', ') || '-'}${r.pecah.parts.some((p) => !p.ada_kode) ? `; tanpa kode ke karantina: ${r.pecah.parts.filter((p) => !p.ada_kode).map((p) => p.part_name).join(', ')}` : ''})` : ''}`);
      const note = [ov.querySelector('#nt').value.trim(), rusak.length ? `Rusak: ${rusak.join(', ')}` : '', hilang.length ? `Tidak kembali: ${hilang.join(', ')}` : '',
        manual && items.length ? `Barang: ${rows.filter((r) => r.on && r.n > 0).map((r) => `${r.name} ×${r.n}`).join(', ')}` : ''].filter(Boolean).join(' · ') || null;
      const ong = parseNum(ov.querySelector('#ong').value) || 0;
      if (edit) return rpc('retur_edit', { p_return: ret.id, p_type: type, p_items: items, p_ongkir: ong, p_note: note, p_photo: getPhoto() || null }).then((r) => ({ ...r, barang: r.baik + r.rusak }));
      let id = ret?.id;
      if (manual && !id) id = await rpc('retur_tambah', { p_code: code, p_type: type, p_reason: null });
      if (!order && !id) throw new Error('Data pesanan tidak ditemukan');
      if (order) id = await rpc('retur_buat', { p_order: order.id, p_type: type, p_reason: ret?.reason || null });
      else if (ret && (isCancel(ret.type) ? 'cancel' : 'retur') !== type) await rpc('retur_buat', { p_order: ret.order_id, p_type: type, p_reason: null }).catch(() => null);
      return rpc('process_return', { p_return: id, p_condition: t.rusak && !t.baik ? 'rusak' : 'baik', p_photo: getPhoto() || null, p_ongkir: ong, p_note: note, p_items: items });
    } }],
    onOpen: (ov) => {
      getPhoto = bindPhoto(ov, 'rp', 'retur');
      const repaint = () => { rows.forEach((r) => { if (r.pecah && (!r.on || !r.rusak)) delete r.pecah; }); ov.querySelector('#ilist').innerHTML = listHtml(); ov.querySelector('#isum').innerHTML = sumHtml(); const w = ov.querySelector('#warn'); w.textContent = ''; delete w.dataset.ok; };
      ov.querySelectorAll('[data-t]').forEach((b) => b.addEventListener('click', () => {
        type = b.dataset.t; ov.querySelectorAll('[data-t]').forEach((x) => { x.classList.toggle('on', x === b); x.setAttribute('aria-pressed', x === b); });
        if (!edit) rows.forEach((r) => { if (r.di_pesanan) { r.n = need(r); r.rusak = Math.min(r.rusak, r.n); } });
        repaint();
      }));
      ov.addEventListener('change', (e) => { const c = e.target.closest('[data-on]'); if (!c) return; const r = rows[+c.dataset.on]; r.on = c.checked; if (r.on && !r.n) r.n = need(r); repaint(); });
      ov.addEventListener('click', (e) => {
        const g = (a) => e.target.closest(`[${a}]`);
        let b;
        if ((b = g('data-all'))) { rows.forEach((r) => { if (r.on && r.n) r.rusak = b.dataset.all === 'rusak' ? r.n : 0; }); return repaint(); }
        if ((b = g('data-unpecah'))) { delete rows[+b.dataset.unpecah].pecah; return repaint(); }
        if ((b = g('data-pecah'))) { pecahSet(rows[+b.dataset.pecah]).then((ok) => { if (ok) repaint(); }); return; }
        if ((b = g('data-ok'))) { rows[+b.dataset.ok].rusak = 0; return repaint(); }
        if ((b = g('data-bad'))) { rows[+b.dataset.bad].rusak = 1; return repaint(); }
        if ((b = g('data-r'))) { const r = rows[+b.dataset.r]; r.rusak = Math.min(Math.max(r.rusak + +b.dataset.d, 0), r.n); return repaint(); }
        if ((b = g('data-q'))) {
          const k = +b.dataset.q, r = rows[k], max = r.di_pesanan ? Math.max(need(r), r.n) : 999;
          r.n = Math.min(Math.max((r.on ? r.n : 0) + +b.dataset.d, 0), max); r.on = r.n > 0; r.rusak = Math.min(r.rusak, r.n);
          if (!r.n && !r.di_pesanan && manual) rows.splice(k, 1);
          return repaint();
        }
      });
      const inp = ov.querySelector('#isc'), msg = ov.querySelector('#imsg');
      if (inp) {
        // 2.73 barang bisa dicari pakai nama: ketik -> pilih dari daftar
        const addRow = (pr) => {
          let r = rows.find((x) => x.product_id === pr.id);
          if (r) { r.on = true; r.n = (r.n || 0) + (r.di_pesanan && r.n >= need(r) ? 0 : 1); }
          else { r = { product_id: pr.id, sku: pr.sku, name: pr.name, rack_code: pr.rack_code, qty: 0, ready: 0, di_pesanan: false, on: true, n: 1, rusak: 0 }; rows.push(r); }
          beep(true); msg.innerHTML = `<span class="pos">✓ ${esc(r.name)} ×${r.n}</span>`; repaint(); markSets().then(repaint).catch(() => {});
        };
        const ps = bindProductSearch(inp, addRow, { extraInfo: (p) => `rak ${esc(p.rack_code || '–')}` });
        inp.addEventListener('keydown', async (e) => {
          if (e.key !== 'Enter') return;
          e.preventDefault();
          const c = inp.value.trim(); inp.value = '';
          if (!c) return;
          const pid = await rpc('find_product', { p_code: c }).catch(() => null);
          if (!pid) { beep(false); msg.innerHTML = `<span class="neg">✗ ${esc(c)} tidak dikenal. Ketik nama barangnya lalu pilih dari daftar.</span>`; return; }
          ps.clear();
          let r = rows.find((x) => x.product_id === pid);
          if (r) { r.on = true; r.n = (r.n || 0) + (r.di_pesanan && r.n >= need(r) ? 0 : 1); }
          else {
            const { data: pr } = await supa.from('products').select('id, sku, name, rack_code').eq('id', pid).maybeSingle();
            r = { product_id: pid, sku: pr?.sku, name: pr?.name || c, rack_code: pr?.rack_code, qty: 0, ready: 0, di_pesanan: false, on: true, n: 1, rusak: 0 }; rows.push(r);
          }
          beep(true); msg.innerHTML = `<span class="pos">✓ ${esc(r.name)} ×${r.n}</span>`; repaint();
        });
        if (manual) setTimeout(() => inp.focus(), 80);
      }
    }
  });
  if (res) { toast(`${edit ? 'Perubahan tersimpan' : 'Tersimpan'}. ${res.baik ?? ''} barang kembali ke rak, ${res.rusak ?? 0} rusak, rugi ${rp(res.rugi || 0)}`, 'ok'); after && after(); }
}
