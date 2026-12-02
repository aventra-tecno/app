import { supa, rpc } from '../supa.js';
import { store, nameOf } from '../store.js';
import { esc, rp, fmtDateTime, chips, on, modal, toast, toastErr, pageHead, emptyState, skeleton, photoField, bindPhoto, photoUrl, beep, parseNum, statusTag } from '../ui.js';
import { scanBox, bindScan } from '../scanner.js';

// 2.64 paket retur / cancel yang kembali bisa langsung di-scan di gudang:
// scan resi -> scan barangnya -> pilih Cancel / Retur (otomatis disarankan) -> kondisi barang -> simpan.
const isCancel = (t) => t === 'cancel';
const typeTag = (t) => `<span class="tag ${isCancel(t) ? 'yellow' : 'red'}">${isCancel(t) ? 'Cancel' : 'Retur'}</span>`;
export const condInfo = (r) => !r.condition ? '' : r.condition === 'baik'
  ? '<span class="tag green">Baik · kembali ke stok</span>' : '<span class="tag red">Rusak · masuk karantina</span>';

export default {
  tour: [
    { sel: '#scan', title: 'Scan paket yang kembali', body: 'Scan resi paket retur / cancel yang datang ke gudang, lalu scan barangnya. Tidak perlu menunggu file Shopee.' },
    { sel: '#list', title: 'Daftar retur & cancel', body: 'Menunggu = sudah tercatat (dari file Shopee) tapi paketnya belum di-scan. Sudah diproses = barang sudah dicek dan kembali ke stok / karantina.' }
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
          ${r.status === 'menunggu' && canProcess ? `<button class="btn btn-sm btn-primary" data-proc="${r.id}">Proses</button>` : r.photo ? `<button class="btn btn-sm" data-photo="${esc(r.photo)}">Foto</button>` : ''}</div>`;
      }).join('')}</div></div>` : `<div class="card">${emptyState(tab === 'menunggu' ? 'Tidak ada retur / cancel yang menunggu.' : 'Belum ada.', 'ret')}</div>`;
    };
    on(el, 'click', '[data-chips="t"] .chip', (e, b) => { tab = b.dataset.v; b.parentElement.querySelectorAll('.chip').forEach((c) => c.classList.toggle('on', c === b)); load(); });
    on(el, 'click', '[data-proc]', async (e, b) => {
      const { data: r } = await supa.from('returns').select('*').eq('id', +b.dataset.proc).single();
      const o = r?.order_id ? (await supa.from('orders').select('*, stores(name)').eq('id', r.order_id).maybeSingle()).data : null;
      packageFlow({ ret: r, order: o, after: load });
    });
    on(el, 'click', '[data-photo]', async (e, b) => { const u = await photoUrl(b.dataset.photo); modal({ title: 'Foto barang retur', body: `<img src="${u}" alt="Foto retur" style="border-radius:8px">` }); });
    if (canProcess) bindScan(el, 'sb', async (code) => {
      const c = code.replace(/[^\w-]/g, '');
      if (!c) return { ok: false, title: 'Kode kosong' };
      // 1) retur / cancel yang sudah tercatat (file Shopee)
      const { data: rs } = await supa.from('returns').select('*').or(`resi.ilike.${c},order_no.ilike.${c},return_no.ilike.${c}`).order('id', { ascending: false }).limit(5);
      const open = (rs || []).find((x) => x.status === 'menunggu');
      if (!open && (rs || []).some((x) => x.status === 'selesai')) { beep(false); return { ok: false, title: 'Resi ini sudah diproses', info: 'Lihat tab Sudah diproses' }; }
      // 2) pesanan dari resi / no. pesanan
      const { data: os } = await supa.from('orders').select('*, stores(name)').or(`resi.ilike.${c},order_no.ilike.${c}`).limit(1);
      const order = os?.[0] || (open?.order_id ? (await supa.from('orders').select('*, stores(name)').eq('id', open.order_id).maybeSingle()).data : null);
      if (!open && !order) { beep(false); return { ok: false, title: 'Resi tidak ditemukan', info: 'Tidak ada di pesanan maupun file retur Shopee' }; }
      beep(true);
      packageFlow({ ret: open || null, order, after: load });
      return { ok: true, title: 'Paket ditemukan', info: 'Scan barangnya, lalu pilih Cancel / Retur' };
    });
    load();
  }
};

// Saran jenis: dari file Shopee kalau ada; pesanan belum dibayar / dibatalkan -> Cancel; selain itu Retur.
function suggest(ret, order) {
  if (ret?.type) return { type: isCancel(ret.type) ? 'cancel' : 'retur', why: `Menurut file Shopee: <b>${isCancel(ret.type) ? 'Cancel' : 'Retur'}</b>${ret.reason ? ' · ' + esc(ret.reason) : ''}` };
  if (order && /batal|cancel/i.test(`${order.status || ''} ${order.cancel_status || ''}`)) return { type: 'cancel', why: 'Pesanan ini <b>dibatalkan</b> → disarankan <b>Cancel</b>.' };
  if (order && order.paid === false) return { type: 'cancel', why: 'Belum ada pembayaran (dana belum cair) untuk resi ini → disarankan <b>Cancel</b>. Ganti ke Retur kalau pembeli sudah bayar.' };
  if (order && order.paid) return { type: 'retur', why: 'Pesanan ini <b>sudah dibayar</b> → disarankan <b>Retur</b>.' };
  return { type: 'retur', why: 'Belum ada info dari Shopee. Pilih sesuai pemberitahuan di Shopee.' };
}

async function packageFlow({ ret, order, after }) {
  const { data: items0 } = order ? await supa.from('order_items').select('product_id, sku, name, qty, ready_qty').eq('order_id', order.id) : { data: [] };
  const items = (items0 || []).map((i) => ({ ...i, got: 0 }));
  const sg = suggest(ret, order);
  let type = sg.type, cond = 'baik', getPhoto;
  const need = (i) => (type === 'cancel' && i.ready_qty != null ? Math.max(i.ready_qty, 0) || i.qty : i.qty);
  const itemsHtml = () => items.length ? items.map((i, k) => { const n = need(i), ok = i.got >= n;
    return `<div class="line-row"><span>${ok ? '✅' : i.got ? '🟡' : '⬜'} ${esc(i.name)}<span class="xs muted mono"> ${esc(i.sku || '')}</span></span><span class="row" style="gap:6px;flex-wrap:nowrap"><b>${i.got}/${n}</b><button type="button" class="btn btn-sm" data-man="${k}" aria-label="Tandai 1 ${esc(i.name)}">+1</button></span></div>`; }).join('')
    : '<div class="alert yellow small">Barang pesanan ini tidak tercatat di aplikasi (mungkin pesanan lama). Tetap bisa disimpan tanpa mengubah stok.</div>';
  const res = await modal({
    title: `Paket kembali · ${order?.resi || ret?.resi || order?.order_no || ret?.order_no || ''}`,
    wide: true,
    body: `<div class="stack">
      <div class="small">${order ? `Toko <b>${esc(order.stores?.name || '-')}</b> · pesanan <span class="mono">${esc(order.order_no || '-')}</span> · ${statusTag(order.status)} ${order.paid ? '<span class="tag green">Sudah dibayar</span>' : '<span class="tag">Belum dibayar</span>'}` : `pesanan <span class="mono">${esc(ret?.order_no || '-')}</span>`}</div>
      <div><div class="small" style="font-weight:600;margin-bottom:6px">1. Scan barang di dalam paket</div>
        <input class="input" id="isc" placeholder="Scan / ketik kode barang lalu Enter" autocomplete="off" enterkeyhint="done">
        <div class="card" style="background:var(--paper);margin-top:8px" id="ilist">${itemsHtml()}</div><div class="xs" id="imsg"></div></div>
      <div><div class="small" style="font-weight:600;margin-bottom:6px">2. Jenis</div>
        <div class="grid g2"><button type="button" class="cond-btn ${type === 'cancel' ? 'on' : ''}" data-t="cancel">Cancel<br><span class="xs" style="font-weight:400">pesanan batal sebelum diterima</span></button><button type="button" class="cond-btn ${type === 'retur' ? 'on' : ''}" data-t="retur">Retur<br><span class="xs" style="font-weight:400">pembeli mengembalikan barang</span></button></div>
        <div class="alert blue small" style="margin-top:8px">${sg.why}</div></div>
      <div><div class="small" style="font-weight:600;margin-bottom:6px">3. Kondisi barang setelah dicek</div>
        <div class="grid g2"><button type="button" class="cond-btn good on" data-c="baik">Baik<br><span class="xs" style="font-weight:400">kembali ke stok</span></button><button type="button" class="cond-btn bad" data-c="rusak">Rusak<br><span class="xs" style="font-weight:400">ke karantina, dihitung rugi</span></button></div></div>
      ${photoField('rp', 'Foto kondisi barang')}
      <div class="grid g2"><label class="field">Ongkir retur ditanggung toko<input class="input num" id="ong" inputmode="numeric" data-money value="0"></label><label class="field">Catatan<input class="input" id="nt"></label></div>
      <div class="xs neg" id="warn"></div>
    </div>`,
    actions: [{ label: 'Batal', value: null }, { label: 'Simpan', cls: 'btn-primary', onClick: async (ov) => {
      const kurang = items.filter((i) => i.got < need(i));
      const w = ov.querySelector('#warn');
      if (kurang.length && !w.dataset.ok) {
        w.dataset.ok = '1';
        w.innerHTML = `Belum semua barang di-scan: ${kurang.map((i) => `${esc(i.name)} (${i.got}/${need(i)})`).join(', ')}. Tekan <b>Simpan</b> sekali lagi kalau tetap mau disimpan.`;
        return false;
      }
      let id = ret?.id;
      if (!order && !id) throw new Error('Data pesanan tidak ditemukan');
      if (order) id = await rpc('retur_buat', { p_order: order.id, p_type: type, p_reason: ret?.reason || null });
      else if (ret && (isCancel(ret.type) ? 'cancel' : 'retur') !== type) await rpc('retur_buat', { p_order: ret.order_id, p_type: type, p_reason: null }).catch(() => null);
      const note = [ov.querySelector('#nt').value.trim(), kurang.length ? `Barang kurang: ${kurang.map((i) => `${i.name} ${i.got}/${need(i)}`).join(', ')}` : ''].filter(Boolean).join(' · ');
      return rpc('process_return', { p_return: id, p_condition: cond, p_photo: getPhoto(), p_ongkir: parseNum(ov.querySelector('#ong').value) || 0, p_note: note || null });
    } }],
    onOpen: (ov) => {
      getPhoto = bindPhoto(ov, 'rp', 'retur');
      const repaint = () => { ov.querySelector('#ilist').innerHTML = itemsHtml(); ov.querySelector('#warn').textContent = ''; delete ov.querySelector('#warn').dataset.ok; };
      ov.querySelectorAll('[data-c]').forEach((b) => b.addEventListener('click', () => { cond = b.dataset.c; ov.querySelectorAll('[data-c]').forEach((x) => x.classList.toggle('on', x === b)); }));
      ov.querySelectorAll('[data-t]').forEach((b) => b.addEventListener('click', () => { type = b.dataset.t; ov.querySelectorAll('[data-t]').forEach((x) => x.classList.toggle('on', x === b)); repaint(); }));
      ov.addEventListener('click', (e) => { const b = e.target.closest('[data-man]'); if (!b) return; const i = items[+b.dataset.man]; i.got = Math.min(need(i), i.got + 1); repaint(); });
      const inp = ov.querySelector('#isc'), msg = ov.querySelector('#imsg');
      inp.addEventListener('keydown', async (e) => {
        if (e.key !== 'Enter') return;
        e.preventDefault();
        const code = inp.value.trim(); inp.value = '';
        if (!code) return;
        const pid = await rpc('find_product', { p_code: code }).catch(() => null);
        const norm = (s) => String(s || '').toUpperCase().replace(/[^A-Z0-9]/g, '');
        const it = items.find((i) => (pid && i.product_id === pid) || (norm(i.sku) && norm(code).startsWith(norm(i.sku))));
        if (!it) { beep(false); msg.innerHTML = `<span class="neg">✗ ${esc(code)} bukan barang di resi ini</span>`; return; }
        if (it.got >= need(it)) { beep(false); msg.innerHTML = `<span class="neg">${esc(it.name)} sudah lengkap (${it.got}/${need(it)})</span>`; return; }
        it.got += 1; beep(true); msg.innerHTML = `<span class="pos">✓ ${esc(it.name)} ${it.got}/${need(it)}</span>`; repaint();
      });
      setTimeout(() => inp.focus(), 80);
    }
  });
  if (res) { toast(`Tersimpan. ${res.barang ?? ''} barang, rugi ${rp(res.rugi || 0)}`, 'ok'); after && after(); }
}
