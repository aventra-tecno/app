import { kerja } from '../kerja.js';
import { supa, rpc } from '../supa.js';
import { store } from '../store.js';
import { esc, on, toast, toastErr, emptyState, skeleton, icon, beep, confirmBox, fmtDateTime, chips, todayStr, addDays, copyBtn, rp, modal } from '../ui.js';
import { scanBox, bindScan } from '../scanner.js';
import { bindProductSearch } from '../daftar-file.js';
import { poTag } from './beli.js';

export default {
  tour: [
    { sel: '#direct', title: 'Barang WIN datang', body: 'Barang yang dibeli langsung di WIN: tekan Mulai scan, scan semua barangnya, lalu Selesai. Barang masuk stok gudang (belum di rak) dan siap dipakai admin.' },
    { sel: '#scan', title: 'Scan barang datang', body: 'Scan barcode setiap barang (scanner gun atau kamera). Sistem langsung bilang: ke meja packing atau ke rak mana.' },
    { sel: '#items', title: 'Cek jumlah', body: 'Baris merah = belum lengkap. Kalau memang kurang, tekan Selesai — sistem mencatat kekurangannya.' }
  ],
  async render(el, { params }) {
    if (params.po) return scanPO(el, +params.po);
    el.innerHTML = skeleton(3);
    const { data: all, error } = await supa.from('purchase_orders').select('*, po_items(qty, received_qty)').in('status', ['ditugaskan', 'berangkat', 'diambil', 'sampai']).order('created_at');
    if (error) return toastErr(error);
    const canDirect = ['owner', 'kepala_gudang', 'supervisor'].includes(store.role);
    const open = all.find((p) => p.direct);
    const data = all.filter((p) => !p.direct);
    el.innerHTML = `<div class="stack">
      ${canDirect ? `<section class="card stack direct-card" id="direct"><div><h2 class="sec-title" style="margin:0">Barang WIN datang</h2>
          <div class="small muted">Scan semua barang yang dibeli di WIN. Langsung masuk stok gudang (belum di rak), siap dipakai admin.</div></div>
        ${open ? `<a class="btn btn-primary btn-lg" href="#/terima?po=${open.id}">${icon('scan', 20)} Lanjutkan scan · ${open.po_items.reduce((a, i) => a + i.received_qty, 0)} barang</a>`
          : `<button class="btn btn-primary btn-lg" id="start">${icon('scan', 20)} Mulai scan barang WIN</button>`}
        <a class="btn" href="#/terima-lain">${icon('inbox', 18)} Barang dari H-OTO / STRONG (pemasok lain)</a>
        </section>
      <section class="card stack" id="lap"><div class="row between wrap"><h2 class="sec-title" style="margin:0">Laporan barang WIN</h2><button class="btn btn-sm" id="xls">${icon('download', 16)} Unduh Excel</button></div>
        ${chips('d', [['today', 'Hari ini'], ['yday', 'Kemarin'], ['pick', 'Pilih tanggal']], 'today')}
        <div class="grid g2 hidden" id="range"><label class="field">Dari<input type="date" class="input" id="d1" value="${todayStr()}"></label><label class="field">Sampai<input type="date" class="input" id="d2" value="${todayStr()}"></label></div>
        <div id="laplist">${skeleton(2)}</div></section>
      <section class="card stack" id="fak"></section>` : ''}
      ${data.length || !canDirect ? `<h2 class="sec-title">Barang WIN dari daftar beli</h2>` : ''}
      ${data.length ? `<div class="card flush"><div class="list">${data.map((p) => `<a class="list-item" href="#/terima?po=${p.id}"><div class="grow"><div class="row wrap"><b class="mono">${esc(p.code)}</b>${poTag(p.status)}</div>
        <div class="small muted">${p.po_items.reduce((a, i) => a + i.qty, 0)} item · sopir ${esc(store.profilesById[p.driver_id]?.full_name || '–')}${p.arrived_at ? ' · sampai ' + fmtDateTime(p.arrived_at) : ''}</div></div>
        <span class="btn btn-sm ${p.status === 'sampai' ? 'btn-primary' : ''}">${icon('scan', 16)} Scan</span></a>`).join('')}</div></div>` : canDirect ? '' : `<div class="card">${emptyState('Tidak ada barang WIN yang ditunggu.', 'truck')}</div>`}
      <div class="alert blue small">Barang retur & cancel di-scan di menu <a href="#/retur">Retur</a>.</div></div>`;
    if (canDirect) report(el);
    el.querySelector('#start')?.addEventListener('click', async (e) => {
      e.target.disabled = true;
      try { const id = await rpc('win_direct_start'); location.hash = '#/terima?po=' + id; } catch (err) { toastErr(err); e.target.disabled = false; }
    });
  }
};

async function scanPO(el, id) {
  const load = async () => (await supa.from('purchase_orders').select('*, po_items(*, products(name, sku, rack_code))').eq('id', id).single());
  let { data: p, error } = await load();
  if (error) return toastErr(error);
  if (p.direct) return scanDirect(el, id, p, load);
  el.innerHTML = `<div class="stack">
    <div class="row between wrap"><a href="#/terima" class="btn btn-ghost btn-sm">${icon('back', 16)} Kembali</a><div class="row"><b class="mono">${esc(p.code)}</b>${poTag(p.status)}</div></div>
    <div class="card stack" id="scan"><div class="chips" id="imode" role="tablist" aria-label="Cara input barang"><button class="chip" data-imode="scan">${icon('scan', 15)} Scan barcode</button><button class="chip" data-imode="cari">${icon('search', 15)} Cari nama barang</button></div><div id="sbwrap">${scanBox('sb', 'Scan barcode barang')}</div><div class="stack s8 hidden" id="srch"><input class="input" id="srchin" placeholder="Ketik nama / kode barang, misal: panel vario hitam" autocomplete="off" enterkeyhint="search"></div><div id="last" aria-live="polite"></div></div>
    <div class="card stack" id="items"></div>
    <div class="row"><button class="btn btn-danger grow" id="short">Lapor kurang & selesai</button><button class="btn btn-primary btn-lg grow" id="done">Selesai terima</button></div>
  </div>`;
  let pinned = [];   // 2.78 barang yang dipilih dari Cari nama -> tampil paling atas
  const paint = () => {
    const q = p.po_items.reduce((a, i) => a + i.qty, 0), r = p.po_items.reduce((a, i) => a + i.received_qty, 0);
    const items = [...p.po_items].sort((a, b) => { const x = pinned.indexOf(a.product_id), y = pinned.indexOf(b.product_id); return (x < 0 ? 1e9 : x) - (y < 0 ? 1e9 : y); });
    // 2.81 sudah mulai di-scan & belum "Selesai terima" -> pekerjaan aktif (barangnya terkunci untuk jabatan lain)
    if (p.status === 'sampai' && r > 0) kerja.set('terima_win', id, { label: `Terima barang WIN ${p.code}`, link: `#/terima?po=${id}`, products: p.po_items.map((i) => i.product_id) });
    el.querySelector('#items').innerHTML = `<div class="row between"><b>Sudah di-scan</b><span style="font-size:20px;font-weight:700">${r} <span class="small muted">/ ${q} item</span></span></div>
      <div class="progress"><div style="width:${q ? (r / q) * 100 : 0}%"></div></div>
      ${items.map((i) => {
        const full = i.received_qty >= i.qty;
        const toPack = p.to_meja ? 0 : Math.min(i.received_qty, i.for_orders), toRack = p.to_meja ? 0 : Math.max(0, i.received_qty - i.for_orders), toMeja = p.to_meja ? i.received_qty : 0;
        return `<div class="row ${pinned[0] === i.product_id ? 'pick-hl' : ''}" data-row="${i.product_id}" style="padding:10px 0;border-top:1px solid var(--line)"><div class="grow"><b>${esc(i.products.name)}</b> <span class="small">${i.received_qty}/${i.qty}</span><div class="xs muted mono">${esc(i.products.sku)}</div>
          ${!full && pinned.includes(i.product_id) ? `<div class="row" style="gap:6px;margin-top:6px"><button class="btn btn-sm" data-po1="${i.product_id}">+1</button><button class="btn btn-sm btn-primary" data-poisi="${i.product_id}">Isi jumlah masuk</button></div>` : ''}</div>
          <div class="stack s8" style="align-items:flex-end">${toMeja ? `<span class="tag green">${toMeja} → Meja</span>` : ''}${toPack ? `<span class="tag blue">${toPack} → Packing</span>` : ''}${toRack ? `<span class="tag">${toRack} → Rak ${esc(i.products.rack_code || '?')}</span>` : ''}${!full ? `<span class="tag red">Kurang ${i.qty - i.received_qty}</span>` : ''}</div></div>`;
      }).join('')}`;
  };
  paint();
  const onCode = async (code) => {
    try {
      const r = await rpc('receive_scan', { p_po: id, p_sku: code });
      const last = el.querySelector('#last');
      if (!r.ok) { beep(false); last.innerHTML = `<div class="alert red">${esc(r.msg)}</div>`; return { ok: false, title: r.msg }; }
      beep(true);
      const dest = r.dest === 'packing' ? 'Meja packing' : r.dest === 'meja' ? 'Meja kepala gudang' : r.dest;
      last.innerHTML = `<div class="alert ${r.dest === 'packing' ? 'blue' : 'green'}"><b>${esc(r.name)}</b> ${r.received}/${r.qty} → <b>${esc(dest)}</b></div>`;
      ({ data: p } = await load()); paint();
      return { ok: true, title: r.name, info: `${r.received}/${r.qty} → ${dest}` };
    } catch (e) { toastErr(e); return false; }
  };
  bindScan(el, 'sb', onCode);
  // 2.78 cari nama barang: pilih / Enter -> barang pindah ke paling atas (stok TIDAK bertambah).
  // Jumlah ditambah sendiri lewat tombol +1 / Isi jumlah masuk di baris itu, atau scan barcode.
  itemSearch(el, onCode, (pr) => {
    const it = p.po_items.find((i) => i.product_id === pr.id);
    if (!it) { beep(false); toast(`${pr.name} tidak ada di daftar PO ini`, 'err'); return; }
    pinned = [pr.id, ...pinned.filter((x) => x !== pr.id)]; paint();
    el.querySelector('#items').scrollIntoView({ block: 'start', behavior: 'smooth' });
    el.querySelector('#last').innerHTML = `<div class="alert blue small"><b>${esc(pr.name)}</b> ${it.received_qty}/${it.qty} — ada di paling atas daftar.</div>`;
  });
  const addPO = async (pid, n) => {
    const it = p.po_items.find((i) => i.product_id === pid); if (!it) return;
    try {
      const r = await rpc('receive_scan', { p_po: id, p_sku: it.products.sku, p_qty: n });
      const last = el.querySelector('#last');
      if (!r.ok) { beep(false); last.innerHTML = `<div class="alert red">${esc(r.msg)}</div>`; return; }
      beep(true);
      const dest = r.dest === 'packing' ? 'Meja packing' : r.dest === 'meja' ? 'Meja kepala gudang' : r.dest;
      last.innerHTML = `<div class="alert green"><b>${esc(r.name)}</b> +${n} · ${r.received}/${r.qty} → <b>${esc(dest)}</b></div>`;
      ({ data: p } = await load()); paint();
    } catch (e) { toastErr(e); }
  };
  on(el, 'click', '[data-po1]', (e, b) => addPO(+b.dataset.po1, 1));
  on(el, 'click', '[data-poisi]', async (e, b) => {
    const it = p.po_items.find((i) => i.product_id === +b.dataset.poisi); if (!it) return;
    const sisa = Math.max(it.qty - it.received_qty, 0);
    const n = await askQty(it.products.name, `Sudah di-scan ${it.received_qty} dari ${it.qty}. Sisa ${sisa}.`, sisa);
    if (n) addPO(it.product_id, n);
  });
  const finish = async (short) => {
    const q = p.po_items.reduce((a, i) => a + i.qty, 0), r = p.po_items.reduce((a, i) => a + i.received_qty, 0);
    if (r < q && !(await confirmBox('Barang kurang ' + (q - r), 'Kekurangan dicatat dan dilaporkan ke owner. Beli lagi di WIN untuk barang yang kurang.', 'Selesai dengan kekurangan'))) return;
    if (r === 0 && !short) return toast('Belum ada barang yang di-scan', 'err');
    try {
      const res = await rpc('finish_receive', { p_po: id });
      toast(`Selesai: ${res.ke_meja ? res.ke_meja + ' barang ke meja, ' : ''}${res.siap ? res.siap + ' pesanan siap packing, ' : ''}${res.ke_packing} barang ke packing, ${res.ke_rak} ke rak${res.kurang ? ', kurang ' + res.kurang : ''}${res.cancel ? ' · ' + res.cancel + ' pesanan CANCEL (WIN kosong)' : ''}`, res.cancel ? 'err' : 'ok');
      location.hash = '#/terima';
    } catch (e) { toastErr(e); }
  };
  el.querySelector('#done').onclick = () => finish(false);
  el.querySelector('#short').onclick = () => finish(true);
}

// 2.34: barang dibeli langsung di WIN (tanpa daftar) -> scan semua -> masuk stok gudang (belum di rak)
async function scanDirect(el, id, p, load) {
  const open = p.status === 'sampai';
  el.innerHTML = `<div class="stack">
    <div class="row between wrap"><a href="#/terima" class="btn btn-ghost btn-sm">${icon('back', 16)} Kembali</a><div class="row"><b class="mono">${esc(p.code)}</b>${open ? '<span class="tag yellow">Sedang di-scan</span>' : poTag(p.status)}</div></div>
    ${open ? `<div class="row terima-act"><button class="btn btn-danger" id="cancel">Batalkan</button><button class="btn btn-primary btn-lg grow" id="done">${icon('check', 18)} Selesai terima <span id="donen"></span></button></div>
      <div class="card stack" id="scan"><div class="chips" id="imode" role="tablist" aria-label="Cara input barang"><button class="chip" data-imode="scan">${icon('scan', 15)} Scan barcode</button><button class="chip" data-imode="cari">${icon('search', 15)} Cari nama barang</button></div><div id="sbwrap">${scanBox('sb', 'Scan barang WIN yang datang')}</div><div class="stack s8 hidden" id="srch"><input class="input" id="srchin" placeholder="Ketik nama / kode barang, misal: panel vario hitam" autocomplete="off" enterkeyhint="search"></div><div class="xs muted">Angka di belakang kode = isi kolian: <span class="mono">…AA1</span> / <span class="mono">…AA</span> = 1 pcs, <span class="mono">…AA9</span> = 9 pcs.</div><div id="last" aria-live="polite"></div></div>` : ''}
    <div class="card stack" id="items"></div>
  </div>`;
  let pinned = [], pending = [];   // 2.78 dipilih dari Cari nama -> paling atas; pending = belum ada di daftar
  const paint = () => {
    const rank = (pid) => { const x = pinned.indexOf(pid); return x < 0 ? 1e9 : x; };
    const items = [...p.po_items].sort((a, b) => rank(a.product_id) - rank(b.product_id) || b.id - a.id);
    if (p.status === 'sampai' && p.po_items.some((i) => i.received_qty > 0)) kerja.set('terima_win', id, { label: `Terima barang WIN ${p.code} (beli langsung)`, link: `#/terima?po=${id}`, products: p.po_items.map((i) => i.product_id) });
    pending = pending.filter((x) => !p.po_items.some((i) => i.product_id === x.id));
    const t = items.reduce((a, i) => a + i.received_qty, 0);
    el.querySelector('#items').innerHTML = `<div class="row between"><b>${open ? 'Sudah di-scan' : 'Diterima'}</b><span style="font-size:22px;font-weight:700">${t} <span class="small muted">barang · ${items.length} macam</span></span></div>
      ${pending.map((x) => `<div class="row pick-hl" style="padding:10px 0;border-top:1px solid var(--line)"><div class="grow" style="min-width:0"><b>${esc(x.name)}</b><div class="xs muted mono">${esc(x.sku)}${x.rack_code ? ' · rak ' + esc(x.rack_code) : ''} · <span class="neg">belum ada di daftar</span></div></div>
        <div class="row" style="gap:6px"><button class="btn btn-sm" data-pnew1="${x.id}">+1</button><button class="btn btn-sm btn-primary" data-pnewn="${x.id}">Isi jumlah</button><button class="btn btn-ghost btn-sm" data-pnewx="${x.id}" aria-label="Hapus">✕</button></div></div>`).join('')}
      ${items.length ? items.map((i) => `<div class="row ${pinned[0] === i.product_id ? 'pick-hl' : ''}" style="padding:10px 0;border-top:1px solid var(--line)"><div class="grow" style="min-width:0"><b>${esc(i.products.name)}</b><div class="xs muted mono">${esc(i.products.sku)}${i.products.rack_code ? ' · rak ' + esc(i.products.rack_code) : ''}</div></div>
        ${open ? `<div class="qty-step"><button class="btn btn-ghost btn-sm" data-undo="${i.id}" aria-label="Kurangi 1">−</button><button class="qs-n" data-setq="${i.id}" aria-label="Ubah jumlah">${i.received_qty}</button><button class="btn btn-ghost btn-sm" data-plus="${i.id}" aria-label="Tambah 1">+</button></div>` : `<b style="font-size:18px">${i.received_qty}</b>`}</div>`).join('')
        : '<div class="small muted">Belum ada barang. Scan barang pertama.</div>'}`;
  };
  const paintN = () => { const n = el.querySelector('#donen'); if (n) { const t = p.po_items.reduce((a, i) => a + i.received_qty, 0); n.textContent = t ? `(${t})` : ''; } };
  paint(); paintN();
  if (!open) return;
  const reload = async () => { ({ data: p } = await load()); paint(); paintN(); };
  const setQ = async (itemId, q) => { try { await rpc('win_direct_set', { p_item: itemId, p_qty: q }); await reload(); } catch (err) { toastErr(err); } };
  const onCode = async (code) => {
    try {
      const r = await rpc('win_direct_scan', { p_po: id, p_code: code });
      const last = el.querySelector('#last');
      if (!r.ok) { beep(false); last.innerHTML = `<div class="alert red">${esc(r.msg)}</div>`; return { ok: false, title: r.msg }; }
      beep(true); last.innerHTML = `<div class="alert green"><b>${esc(r.name)}</b> ${r.add > 1 ? `<span class="tag blue">+${r.add} (kolian)</span>` : '+1'} · jadi ${r.qty} · total ${r.total} barang</div>`;
      await reload();
      return { ok: true, title: r.name, info: `${r.add > 1 ? '+' + r.add + ' kolian · ' : ''}jadi ${r.qty} · total ${r.total} barang` };
    } catch (e) { toastErr(e); return false; }
  };
  bindScan(el, 'sb', onCode);
  // 2.78 cari nama barang: pilih / Enter -> barang pindah ke paling atas (stok TIDAK bertambah).
  // Jumlah diubah sendiri lewat − / angka / + di baris itu. Barang yang belum ada di daftar muncul di atas dengan tombol +1 / Isi jumlah.
  itemSearch(el, onCode, (pr) => {
    const it = p.po_items.find((i) => i.product_id === pr.id);
    pinned = [pr.id, ...pinned.filter((x) => x !== pr.id)];
    if (!it && !pending.some((x) => x.id === pr.id)) pending.unshift({ id: pr.id, sku: pr.sku, name: pr.name, rack_code: pr.rack_code });
    paint();
    el.querySelector('#items').scrollIntoView({ block: 'start', behavior: 'smooth' });
    el.querySelector('#last').innerHTML = `<div class="alert blue small"><b>${esc(pr.name)}</b> <span class="mono">${esc(pr.sku)}</span> ${it ? `sudah ${it.received_qty}` : 'belum ada di daftar'} — ada di paling atas daftar.</div><div id="mirip"></div>`;
    miripWarn(pr).then((h) => { const m = el.querySelector('#mirip'); if (m) m.innerHTML = h; });
  });
  const addNew = async (pr, n) => {
    let it = p.po_items.find((i) => i.product_id === pr.id);
    try {
      const before = it ? it.received_qty : 0;
      if (!it) {
        const r = await rpc('win_direct_scan', { p_po: id, p_code: pr.sku });
        if (!r.ok) { beep(false); el.querySelector('#last').innerHTML = `<div class="alert red">${esc(r.msg)}</div>`; return; }
        ({ data: p } = await load());
        it = p.po_items.find((i) => i.product_id === pr.id);
      }
      if (it) await rpc('win_direct_set', { p_item: it.id, p_qty: before + n });
      await reload(); beep(true);
      el.querySelector('#last').innerHTML = `<div class="alert green"><b>${esc(pr.name)}</b> +${n} · jadi ${before + n}</div>`;
    } catch (e) { toastErr(e); }
  };
  const pend = (pid) => pending.find((x) => x.id === pid);
  on(el, 'click', '[data-pnew1]', (e, b) => { const x = pend(+b.dataset.pnew1); if (x) addNew(x, 1); });
  on(el, 'click', '[data-pnewn]', async (e, b) => { const x = pend(+b.dataset.pnewn); if (!x) return; const n = await askQty(x.name, 'Belum ada di daftar ini.', null); if (n) addNew(x, n); });
  on(el, 'click', '[data-pnewx]', (e, b) => { pending = pending.filter((x) => x.id !== +b.dataset.pnewx); paint(); });
  on(el, 'click', '[data-undo]', async (e, b) => { try { await rpc('win_direct_undo', { p_item: +b.dataset.undo }); await reload(); } catch (err) { toastErr(err); } });
  on(el, 'click', '[data-plus]', (e, b) => { const it = p.po_items.find((i) => i.id === +b.dataset.plus); if (it) setQ(it.id, it.received_qty + 1); });
  on(el, 'click', '[data-setq]', async (e, b) => {
    const it = p.po_items.find((i) => i.id === +b.dataset.setq); if (!it) return;
    const v = await modal({ title: it.products.name, body: `<label class="field">Jumlah diterima (0 = hapus)<input class="input num" id="qv" type="number" inputmode="numeric" min="0" value="${it.received_qty}"></label>`,
      onOpen: (ov) => { const i = ov.querySelector('#qv'); i.focus(); i.select(); },
      actions: [{ label: 'Batal', value: null }, { label: 'Simpan', cls: 'btn-primary', onClick: (ov) => { const n = parseInt(ov.querySelector('#qv').value, 10); if (!(n >= 0)) { toast('Isi angka', 'err'); return false; } return { n }; } }] });
    if (v) setQ(it.id, v.n);
  });
  el.querySelector('#done').onclick = async () => {
    const t = p.po_items.reduce((a, i) => a + i.received_qty, 0);
    if (!t) return toast('Belum ada barang yang di-scan', 'err');
    if (!(await confirmBox('Selesai terima?', `${t} barang masuk stok gudang (belum di rak). Admin bisa langsung scan resinya di Catat pesanan.`, 'Selesai'))) return;
    try { const r = await rpc('finish_receive', { p_po: id }); toast(`${r.ke_meja} barang masuk stok gudang`, 'ok'); location.hash = '#/terima'; } catch (e) { toastErr(e); }
  };
  el.querySelector('#cancel').onclick = async () => {
    if (!(await confirmBox('Batalkan penerimaan ini?', 'Semua scan di daftar ini dihapus. Stok tidak berubah.', 'Batalkan', true))) return;
    try { await rpc('win_direct_cancel', { p_po: id }); toast('Dibatalkan', 'ok'); location.hash = '#/terima'; } catch (e) { toastErr(e); }
  };
}

// 2.35: laporan barang WIN diterima per tanggal (hari ini / kemarin / rentang), buka-tutup per nomor WIN, unduh Excel
function report(el) {
  let mode = 'today', last = { pos: [], dates: [] }, fak = null;
  // 2.41 faktur WIN: ikut tanggal yang dipilih; setelah disimpan, tampilkan tanggal fakturnya
  import('../faktur-view.js').then(({ fakturSection }) => {
    fak = fakturSection(el.querySelector('#fak'), { onSaved: (a, b) => {
      mode = 'pick'; el.querySelector('#d1').value = a; el.querySelector('#d2').value = b;
      el.querySelectorAll('[data-chips="d"] .chip').forEach((c) => c.classList.toggle('on', c.dataset.v === 'pick'));
      el.querySelector('#range').classList.remove('hidden'); load();
    } });
    const [a, b] = range(); fak.load(a, b);
  });
  const money = ['owner', 'admin'].includes(store.role);
  // 2.87 salah pilih barang setelah penerimaan selesai -> owner / kepala gudang bisa "Ganti barang" (maks 14 hari)
  const canFix = ['owner', 'kepala_gudang'].includes(store.role);
  const fixable = (p) => canFix && Date.now() - new Date(p.finished_at).getTime() < 14 * 864e5;
  const range = () => {
    const t = todayStr();
    if (mode === 'today') return [t, t];
    if (mode === 'yday') return [addDays(t, -1), addDays(t, -1)];
    let a = el.querySelector('#d1').value || t, b = el.querySelector('#d2').value || a;
    if (a > b) [a, b] = [b, a];
    return [a, b];
  };
  const days = (a, b) => { const out = []; for (let d = a; d <= b && out.length < 62; d = addDays(d, 1)) out.push(d); return out; };
  const jkt = (ts) => new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Jakarta' }).format(new Date(ts));
  const load = async () => {
    const box = el.querySelector('#laplist'); box.innerHTML = skeleton(2);
    const [a, b] = range();
    fak && fak.load(a, b);
    const { data, error } = await supa.from('purchase_orders').select('id, code, direct, finished_at, created_at, win_order_no, po_items(id, product_id, received_qty, unit_cost, products(sku, name))')
      .eq('status', 'selesai').gte('finished_at', a + 'T00:00:00+07:00').lt('finished_at', addDays(b, 1) + 'T00:00:00+07:00').order('finished_at', { ascending: false });
    if (error) { box.innerHTML = `<div class="alert red small">${esc(error.message)}</div>`; return; }
    data.forEach((p) => { p.finished_at = p.finished_at || p.created_at || new Date().toISOString(); });
    const dates = days(a, b);
    last = { pos: data, dates, a, b };
    const tot = data.reduce((x, p) => x + p.po_items.reduce((y, i) => y + i.received_qty, 0), 0);
    // 2.53 nominal tagihan WIN: per item, per order (terlihat saat dropdown tertutup & terbuka) dan total semua order
    const nom = (p) => p.po_items.reduce((y, i) => y + (Number(i.received_qty) || 0) * (Number(i.unit_cost) || 0), 0);
    const grand = data.reduce((x, p) => x + nom(p), 0);
    box.innerHTML = data.length ? `<div class="small muted">${data.length} kiriman · <b>${tot}</b> barang${a === b ? '' : ` · ${dates.length} hari`}</div>
      ${money ? `<div class="win-grand"><span>Total tagihan WIN${data.length > 1 ? ` (${data.length} order)` : ''}</span><b>${rp(grand)}</b></div>${data.some((p) => p.po_items.some((i) => i.received_qty > 0 && !Number(i.unit_cost))) ? '<div class="xs muted">Barang bertanda <span class="neg">harga belum ada</span> belum ikut terhitung — harga terisi otomatis setelah faktur WIN di-upload, atau isi harga modal di Master barang.</div>' : ''}` : ''}
      <div class="win-rep">${data.map((p) => {
        const items = p.po_items.filter((i) => i.received_qty > 0).sort((x, y) => String(x.products?.name).localeCompare(String(y.products?.name)));
        const q = items.reduce((x, i) => x + i.received_qty, 0);
        return `<details class="win-po"><summary><span class="grow"><b class="mono">${esc(p.code)}</b>${p.direct ? '' : ' <span class="tag">daftar beli</span>'}<div class="xs muted">${a === b ? '' : jkt(p.finished_at).split('-').reverse().join('/') + ' · '}${new Date(p.finished_at).toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit', timeZone: 'Asia/Jakarta' })} · ${items.length} macam</div></span>
          ${money ? `<span class="right"><b class="win-nom">${rp(nom(p))}</b><div class="xs muted">${q} barang</div>${items.some((i) => !Number(i.unit_cost)) ? '<div class="xs neg">ada harga kosong</div>' : ''}</span>` : `<b class="win-q">${q}</b>`}${icon('chev', 16)}</summary>
          <div class="list no-page">${items.map((i) => `<div class="list-item" style="padding:8px 0"><div class="grow" style="min-width:0"><span class="small">${esc(i.products?.name || '')}</span><div class="xs muted mono">${esc(i.products?.sku || '')}${copyBtn(i.products?.sku)}</div></div>${money ? `<span class="right xs">${Number(i.unit_cost) ? `<span class="muted">${i.received_qty} × ${rp(i.unit_cost)}</span><br><b>${rp(i.received_qty * Number(i.unit_cost))}</b>` : `<span class="muted">${i.received_qty} × </span><span class="neg">harga belum ada</span>`}</span>` : `<b>${i.received_qty}</b>`}${fixable(p) ? `<button type="button" class="btn btn-sm btn-ghost" data-ganti="${i.id}" data-po="${p.id}" title="Salah barang? Ganti dengan barang yang benar">Ganti</button>` : ''}</div>`).join('')}
          ${money ? `<div class="win-sub"><span>Total order ${esc(p.code)} · ${q} barang</span><b>${rp(nom(p))}</b></div>` : ''}</div></details>`;
      }).join('')}</div>` : emptyState(mode === 'today' ? 'Belum ada barang WIN yang diterima hari ini.' : 'Tidak ada barang WIN di tanggal ini.', 'truck');
  };
  on(el, 'click', '[data-ganti]', async (e, b) => {
    e.preventDefault();
    const po = last.pos?.find((x) => x.id === +b.dataset.po); const it = po?.po_items.find((x) => x.id === +b.dataset.ganti);
    if (it && (await gantiBarang(po, it))) load();
  });
  on(el, 'click', '[data-chips="d"] .chip', (e, b) => {
    mode = b.dataset.v; b.parentElement.querySelectorAll('.chip').forEach((c) => c.classList.toggle('on', c === b));
    el.querySelector('#range').classList.toggle('hidden', mode !== 'pick'); load();
  });
  on(el, 'change', '#d1, #d2', () => { if (mode === 'pick') load(); });
  el.querySelector('#xls').onclick = async (e) => {
    const [a, b] = range();
    if (!last.pos || last.a !== a || last.b !== b) await load();
    e.target.disabled = true;
    try {
      const { downloadWinExcel } = await import('../excel-win.js');
      await downloadWinExcel({ pos: last.pos, dates: last.dates, money, shop: store.settings?.nama_toko || '' }, `barang-win-${a}${a === b ? '' : '_sd_' + b}.xlsx`);
    } catch (err) { toastErr(err); }
    e.target.disabled = false;
  };
  load();
}

// 2.87 peringatan nama mirip saat memilih lewat cari nama (mis. PEDAL STARTER SUPRA vs PEDAL STARTER KARISMA)
async function miripWarn(pr) {
  const w = String(pr.name || '').toUpperCase().split(/[\s/]+/).filter(Boolean).slice(0, 2);
  if (w.length < 2) return '';
  try {
    const { data } = await supa.from('products').select('id, sku, name').eq('active', true).ilike('name', `${w[0]} ${w[1]}%`).neq('id', pr.id).limit(6);
    if (!data?.length) return '';
    return `<div class="alert yellow small" style="margin-top:6px">⚠️ <b>Pastikan barangnya benar.</b> Ada barang dengan nama mirip: ${data.map((x) => `<b>${esc(x.name)}</b> <span class="mono">${esc(x.sku)}</span>`).join(' · ')}. Cocokkan kode di label barang.</div>`;
  } catch (_) { return ''; }
}

// 2.87 ganti barang di penerimaan WIN yang sudah selesai (jumlah benar, barangnya salah pilih)
async function gantiBarang(po, it) {
  let pick = null;
  const r = await modal({
    title: 'Ganti barang',
    body: `<div class="small" style="margin-bottom:8px">Penerimaan <b class="mono">${esc(po.code)}</b>. Barang yang <b>salah</b>:</div>
      <div class="alert red small"><b>${esc(it.products?.name || '')}</b> <span class="mono">${esc(it.products?.sku || '')}</span> · diterima <b>${it.received_qty}</b></div>
      <label class="field" style="margin-top:10px">Barang yang <b>benar</b> (cari nama / kode)<input class="input" id="gq" placeholder="Ketik nama / kode barang" autocomplete="off"></label>
      <div id="gpick" class="small" style="margin:6px 0"></div>
      <label class="field">Jumlah yang diganti<input class="input num" id="gn" type="number" inputmode="numeric" min="1" max="${it.received_qty}" value="${it.received_qty}"></label>
      <div class="xs muted">Stok barang yang salah dikurangi, barang yang benar ditambah di tempat yang sama. Tercatat di riwayat barang & laporan penerimaan.</div>`,
    actions: [{ label: 'Batal', value: null }, { label: 'Ganti barang', cls: 'btn-primary', onClick: async (ov) => {
      const n = parseInt(ov.querySelector('#gn').value, 10) || 0;
      if (!pick) { toast('Pilih barang yang benar dulu', 'err'); return false; }
      if (n <= 0 || n > it.received_qty) { toast(`Jumlah 1 sampai ${it.received_qty}`, 'err'); return false; }
      const ok = await confirmBox('Yakin ganti barang?', `<b>${n} pcs</b> ${esc(it.products?.name || '')}<br>diganti jadi<br><b>${esc(pick.name)}</b> <span class="mono">${esc(pick.sku)}</span>`, 'Ya, ganti');
      if (!ok) return false;
      return rpc('terima_ganti_barang', { p_item: it.id, p_new: pick.id, p_qty: n });
    } }],
    onOpen: (ov) => {
      bindProductSearch(ov.querySelector('#gq'), (p) => {
        if (p.id === it.product_id) { toast('Itu barang yang sama', 'err'); return; }
        pick = p;
        ov.querySelector('#gpick').innerHTML = `<div class="alert green small">Diganti jadi: <b>${esc(p.name)}</b> <span class="mono">${esc(p.sku)}</span></div>`;
      });
    }
  });
  if (r?.ok) toast(`✓ ${r.qty} pcs diganti jadi ${r.ke} (${r.tempat})`, 'ok');
  return !!r?.ok;
}

// 2.58 pilihan input barang: Scan barcode (bawaan) atau Cari nama barang.
// 2.77 pilih dari hasil cari TIDAK lagi otomatis menambah 1: muncul isian jumlah yang masuk (onPick).
async function askQty(name, hint, max) {
  const v = await modal({ title: name, body: `<div class="small muted" style="margin-bottom:8px">${esc(hint)}</div>
      <label class="field">Jumlah yang masuk<input class="input num" id="aq" type="number" inputmode="numeric" min="1" ${max ? `max="${max}"` : ''} placeholder="0" style="font-size:20px"></label>`,
    actions: [{ label: 'Batal', value: null }, { label: 'Tambahkan', cls: 'btn-primary', onClick: (ov) => {
      const n = parseInt(ov.querySelector('#aq').value, 10) || 0;
      if (n <= 0) { toast('Isi jumlah yang masuk', 'err'); return false; }
      if (max && n > max) { toast(`Paling banyak ${max}`, 'err'); return false; }
      return n;
    } }],
    onOpen: (ov) => { const i = ov.querySelector('#aq'); setTimeout(() => i.focus(), 60); i.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); ov.querySelector('.modal-actions .btn-primary')?.click(); } }); } });
  return v || 0;
}
function itemSearch(el, onCode, onPick) {
  let mode = (() => { try { return localStorage.getItem('terima-item-mode') || 'scan'; } catch (_) { return 'scan'; } })();
  const paint = () => {
    el.querySelectorAll('[data-imode]').forEach((b) => b.classList.toggle('on', b.dataset.imode === mode));
    el.querySelector('#sbwrap')?.classList.toggle('hidden', mode === 'cari');
    el.querySelector('#srch')?.classList.toggle('hidden', mode !== 'cari');
  };
  const inp = el.querySelector('#srchin'); if (!inp) return;
  bindProductSearch(inp, async (p) => {
    if (onPick) return onPick(p);
    const r = await onCode(p.sku);
    if (r && r.ok === false) toast(r.title || 'Gagal', 'err');
    else if (r) toast(`✓ ${r.title}${r.info ? ' · ' + r.info : ''}`, 'ok');
  });
  inp.addEventListener('keydown', (e) => { if (e.key === 'Enter' && inp.value.trim()) { e.preventDefault(); el.querySelector('#srch .ps-item')?.click(); } });
  on(el, 'click', '[data-imode]', (e, b) => {
    mode = b.dataset.imode; try { localStorage.setItem('terima-item-mode', mode); } catch (_) {}
    paint(); (mode === 'cari' ? inp : el.querySelector('#sb input'))?.focus({ preventScroll: true });
  });
  paint();
}
