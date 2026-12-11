import { kerja } from '../kerja.js';
import { supa, rpc } from '../supa.js';
import { nameOf } from '../store.js';
import { esc, rp, num, fmtDateTime, on, modal, toast, toastErr, pageHead, emptyState, skeleton, beep, chips } from '../ui.js';
import { scanBox, bindScan } from '../scanner.js';
import { bindProductSearch } from '../daftar-file.js';

// 2.80 Terima barang dari pemasok lain (H-OTO, STRONG, dll.).
// Barang yang datang di-scan / dicari namanya, jumlahnya diisi -> stok LANGSUNG bertambah (bisa dikoreksi / dibatalkan).
// Hanya barang milik pemasok yang dipilih yang bisa masuk; barang WIN tetap lewat Terima barang WIN.
export default {
  tour: [
    { sel: '#sup', title: 'Pilih pemasok', body: 'Pilih pemasok barang yang datang, misalnya H-OTO.' },
    { sel: '#rcv', title: 'Scan / cari barang', body: 'Scan barcode = +1. Cari nama → barang pindah ke atas, isi jumlahnya sendiri. Stok langsung bertambah.' },
    { sel: '#hist', title: 'Riwayat', body: 'Semua penerimaan barang pemasok lain.' }
  ],
  async render(el) {
    const { data: sups } = await supa.from('suppliers').select('code, name, active').order('sort');
    const list = (sups || []).filter((s) => s.active !== false && String(s.code).toUpperCase() !== 'WIN');
    let sup = list[0]?.code || null;
    el.innerHTML = `${pageHead('Terima barang pemasok lain', 'Barang dari H-OTO, STRONG, dan pemasok selain WIN yang datang ke gudang. Stok langsung bertambah setelah di-scan / diisi jumlahnya.')}
      <div class="stack">
        <div class="card" id="sup">${list.length ? `<div class="small" style="font-weight:600;margin-bottom:6px">Pemasok</div>${chips('sp', list.map((s) => [s.code, s.name || s.code]), sup)}` : '<div class="small muted">Belum ada pemasok selain WIN. Tambahkan di menu Atur harga.</div>'}</div>
        <section class="card" id="rcv">${list.length ? skeleton() : ''}</section>
        <section class="card flush" id="hist">${skeleton()}</section>
      </div>`;
    if (!list.length) return;

    let rid = null, items = [], pinned = [], pending = [], code = '';
    const box = el.querySelector('#rcv');
    const load = async () => {
      const { data } = await supa.from('supplier_receipt_items').select('id, product_id, qty, unit_cost, products(name, sku, rack_code, stock)').eq('receipt_id', rid).order('updated_at', { ascending: false });
      items = data || [];
      pending = pending.filter((x) => !items.some((i) => i.product_id === x.id));
    };
    const rank = (pid) => { const x = pinned.indexOf(pid); return x < 0 ? 1e9 : x; };
    const paintList = () => {
      const rows = [...items].sort((a, b) => rank(a.product_id) - rank(b.product_id));
      const pcs = items.reduce((a, i) => a + i.qty, 0), val = items.reduce((a, i) => a + i.qty * Number(i.unit_cost || 0), 0);
      if (items.length) kerja.set('terima_lain', rid, { label: `Terima ${sup} ${code}`, link: '#/terima-lain', products: items.map((i) => i.product_id) });
      box.querySelector('#rl').innerHTML = `<div class="row" style="justify-content:space-between;margin-bottom:6px"><b>${esc(code)}</b><span class="small">${num(items.length)} macam · <b>${num(pcs)} pcs</b> · modal ${rp(val)}</span></div>
        ${pending.map((x) => `<div class="row pick-hl" style="padding:10px 0;border-top:1px solid var(--line)"><div class="grow" style="min-width:0"><b>${esc(x.name)}</b><div class="xs muted mono">${esc(x.sku)} · rak ${esc(x.rack_code || '–')} · <span class="neg">belum masuk</span></div></div>
            <div class="row" style="gap:6px"><button class="btn btn-sm" data-p1="${x.id}">+1</button><button class="btn btn-sm btn-primary" data-pn="${x.id}">Isi jumlah</button><button class="btn btn-ghost btn-sm" data-px="${x.id}" aria-label="Hapus">✕</button></div></div>`).join('')}
        ${rows.length ? rows.map((i) => `<div class="row ${pinned[0] === i.product_id ? 'pick-hl' : ''}" style="padding:10px 0;border-top:1px solid var(--line)"><div class="grow" style="min-width:0"><b>${esc(i.products.name)}</b><div class="xs muted mono">${esc(i.products.sku)} · rak ${esc(i.products.rack_code || '–')} · stok sekarang ${num(i.products.stock)}</div></div>
            <div class="row" style="gap:4px;flex-wrap:nowrap"><button class="btn btn-sm" data-d="${i.product_id}:-1" aria-label="Kurangi">−</button><input class="input sm num" data-q="${i.product_id}" value="${i.qty}" inputmode="numeric" style="width:58px;text-align:center"><button class="btn btn-sm" data-d="${i.product_id}:1" aria-label="Tambah">+</button></div></div>`).join('')
          : pending.length ? '' : '<div class="small muted" style="padding:10px 0">Belum ada barang. Scan barcode atau cari nama barangnya.</div>'}`;
    };
    const setQty = async (pid, qty, label) => {
      try {
        const r = await rpc('sup_set', { p_receipt: rid, p_product: pid, p_qty: Math.max(qty, 0) });
        const last = box.querySelector('#last');
        if (!r.ok) { beep(false); last.innerHTML = `<div class="alert red small">${esc(r.msg)}</div>`; return false; }
        beep(true); last.innerHTML = `<div class="alert green small"><b>${esc(r.name)}</b> ${label || ''} jadi <b>${r.qty}</b> · stok ${num(r.stock)}</div>`;
        await load(); paintList(); return true;
      } catch (e) { toastErr(e); return false; }
    };
    const askQty = async (name) => {
      const v = await modal({ title: name, body: `<label class="field">Jumlah yang masuk<input class="input num" id="aq" type="number" inputmode="numeric" min="1" placeholder="0" style="font-size:20px"></label>`,
        actions: [{ label: 'Batal', value: null }, { label: 'Tambahkan', cls: 'btn-primary', onClick: (ov) => { const n = parseInt(ov.querySelector('#aq').value, 10) || 0; if (n <= 0) { toast('Isi jumlahnya', 'err'); return false; } return n; } }],
        onOpen: (ov) => { const i = ov.querySelector('#aq'); setTimeout(() => i.focus(), 60); i.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); ov.querySelector('.modal-actions .btn-primary')?.click(); } }); } });
      return v || 0;
    };
    const open = async () => {
      box.innerHTML = skeleton();
      try { rid = await rpc('sup_start', { p_supplier: sup }); } catch (e) { box.innerHTML = `<div class="alert yellow">${esc(e.message || e)}${/sup_start|function/i.test(e.message || '') ? ' — jalankan update-2.80.sql' : ''}</div>`; return; }
      const { data: r } = await supa.from('supplier_receipts').select('code').eq('id', rid).single();
      code = r?.code || ''; pinned = []; pending = [];
      box.innerHTML = `${scanBox('ssb', `Scan barcode barang ${sup}`)}
        <input class="input" id="sq" placeholder="atau cari nama / kode barang ${esc(sup)}" autocomplete="off" style="margin-top:8px">
        <div id="last" style="margin-top:8px"></div>
        <div id="rl" style="margin-top:8px"></div>
        <div class="row" style="gap:8px;margin-top:12px;justify-content:flex-end"><button class="btn" id="cx">Batalkan</button><button class="btn btn-primary" id="fin">Selesai terima</button></div>`;
      await load(); paintList();
      bindScan(box, 'ssb', async (c) => {
        try {
          const r = await rpc('sup_scan', { p_receipt: rid, p_code: c });
          if (!r.ok) { beep(false); return { ok: false, title: 'Tidak bisa masuk', info: r.msg }; }
          beep(true); await load(); paintList();
          box.querySelector('#last').innerHTML = `<div class="alert green small"><b>${esc(r.name)}</b> +1 → ${r.qty} · stok ${num(r.stock)}</div>`;
          return { ok: true, title: r.name, info: `${r.qty} pcs` };
        } catch (e) { toastErr(e); return { ok: false, title: 'Gagal' }; }
      });
      const sq = box.querySelector('#sq');
      bindProductSearch(sq, (p) => {
        if ((p.supplier || 'WIN').toUpperCase() !== String(sup).toUpperCase()) { beep(false); box.querySelector('#last').innerHTML = `<div class="alert red small"><b>${esc(p.name)}</b> (${esc(p.sku)}) adalah barang ${esc(p.supplier || 'WIN')}, bukan ${esc(sup)}.</div>`; return; }
        pinned = [p.id, ...pinned.filter((x) => x !== p.id)];
        if (!items.some((i) => i.product_id === p.id) && !pending.some((x) => x.id === p.id)) pending.unshift({ id: p.id, sku: p.sku, name: p.name, rack_code: p.rack_code });
        paintList(); box.querySelector('#rl').scrollIntoView({ block: 'start', behavior: 'smooth' });
        box.querySelector('#last').innerHTML = `<div class="alert blue small"><b>${esc(p.name)}</b> — ada di paling atas daftar, isi jumlahnya di sana.</div>`;
      });
      sq.addEventListener('keydown', (e) => { if (e.key === 'Enter' && sq.value.trim()) { e.preventDefault(); box.querySelector('.ps-res .ps-item')?.click(); } });
      box.querySelector('#fin').onclick = async () => {
        const note = await modal({ title: `Selesai terima ${esc(code)}?`, body: `<p style="margin-top:0">${num(items.length)} macam, ${num(items.reduce((a, i) => a + i.qty, 0))} pcs. Stok sudah bertambah sejak di-scan.</p><label class="field">Catatan / no. nota (opsional)<input class="input" id="fn"></label>`,
          actions: [{ label: 'Batal', value: null }, { label: 'Selesai', cls: 'btn-primary', onClick: (ov) => ov.querySelector('#fn').value || '-' }] });
        if (note == null) return;
        try { const r = await rpc('sup_finish', { p_receipt: rid, p_note: note === '-' ? null : note }); toast(`Selesai: ${r.macam} macam, ${r.pcs} pcs, modal ${rp(r.nilai)}`, 'ok'); kerja.clear('terima_lain', rid); loadHist(); open(); } catch (e) { toastErr(e); }
      };
      box.querySelector('#cx').onclick = async () => {
        const ok = await modal({ title: 'Batalkan penerimaan ini?', body: 'Semua barang yang sudah di-scan di penerimaan ini <b>dikeluarkan lagi dari stok</b>.', actions: [{ label: 'Tidak', value: null }, { label: 'Batalkan', cls: 'btn-danger', value: true }] });
        if (!ok) return;
        try { await rpc('sup_cancel', { p_receipt: rid }); toast('Penerimaan dibatalkan', 'ok'); kerja.clear('terima_lain', rid); loadHist(); open(); } catch (e) { toastErr(e); }
      };
    };
    on(el, 'click', '[data-p1]', (e, b) => setQty(+b.dataset.p1, 1, '+1'));
    on(el, 'click', '[data-pn]', async (e, b) => { const x = pending.find((p) => p.id === +b.dataset.pn); if (!x) return; const n = await askQty(x.name); if (n) setQty(x.id, n, `+${n}`); });
    on(el, 'click', '[data-px]', (e, b) => { pending = pending.filter((x) => x.id !== +b.dataset.px); paintList(); });
    on(el, 'click', '[data-d]', (e, b) => { const [pid, d] = b.dataset.d.split(':').map(Number); const it = items.find((i) => i.product_id === pid); if (it) setQty(pid, it.qty + d, d > 0 ? '+1' : '−1'); });
    el.addEventListener('change', (e) => { const q = e.target.closest('[data-q]'); if (q) setQty(+q.dataset.q, parseInt(q.value, 10) || 0, 'diubah'); });
    on(el, 'click', '[data-chips="sp"] .chip', (e, b) => { if (b.dataset.v === sup) return; if (items.length) { kerja.showMine(); return; } sup = b.dataset.v; el.querySelectorAll('[data-chips="sp"] .chip').forEach((x) => x.classList.toggle('on', x === b)); open(); });

    const loadHist = async () => {
      const h = el.querySelector('#hist');
      const { data, error } = await supa.from('supplier_receipts').select('*, supplier_receipt_items(qty, unit_cost, products(name, sku))').order('created_at', { ascending: false }).limit(40);
      if (error) { h.innerHTML = `<div class="alert yellow" style="margin:14px">Menu ini butuh update database. Jalankan <b>update-2.80.sql</b>.</div>`; return; }
      const ST = { proses: ['Proses', 'yellow'], selesai: ['Selesai', 'green'], batal: ['Batal', 'red'] };
      h.innerHTML = `<div class="card-h"><h2>Riwayat terima pemasok lain</h2></div>${data.length ? `<div class="list">${data.map((r) => {
        const its = r.supplier_receipt_items || [], pcs = its.reduce((a, i) => a + i.qty, 0), val = its.reduce((a, i) => a + i.qty * Number(i.unit_cost || 0), 0);
        return `<details class="list-item" style="display:block"><summary class="row" style="cursor:pointer"><div class="grow" style="min-width:0"><b class="mono small">${esc(r.code)}</b> <span class="tag blue">${esc(r.supplier)}</span> <span class="tag ${ST[r.status][1]}">${ST[r.status][0]}</span>
            <div class="xs muted">${fmtDateTime(r.created_at)} · ${esc(nameOf(r.created_by))}${r.note ? ' · ' + esc(r.note) : ''}</div></div><div class="right"><b>${num(pcs)} pcs</b><div class="xs muted">${its.length} macam · ${rp(val)}</div></div></summary>
          <div class="small" style="padding:6px 0 0">${its.map((i) => `${esc(i.products?.name || '-')} <span class="muted mono xs">${esc(i.products?.sku || '')}</span> ×${i.qty}`).join('<br>') || '<span class="muted">tidak ada barang</span>'}</div></details>`;
      }).join('')}</div>` : emptyState('Belum ada penerimaan.', 'inbox')}`;
    };
    open(); loadHist();
  }
};
