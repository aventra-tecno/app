import { rpc } from '../supa.js';
import { store } from '../store.js';
import { esc, rp, num, todayStr, addDays, monthStart, chips, on, toastErr, pageHead, emptyState, skeleton, icon, downloadXlsx, modal, fmtDateTime, statusTag } from '../ui.js';

export default {
  async render(el) {
    // 2.76 admin hanya tab Rugi, Margin tipis & Sering retur
    const isOwner = store.role === 'owner';
    let period = 'month', sort = isOwner ? 'laba' : 'rugi', rows = [];
    const SORTS = isOwner ? [['laba', 'Laba terbesar'], ['thin', 'Margin tipis'], ['rugi', 'Rugi'], ['qty', 'Paling laku'], ['retur', 'Sering retur']] : [['rugi', 'Rugi'], ['thin', 'Margin tipis'], ['retur', 'Sering retur']];
    const range = () => { const t = todayStr(); return period === '7' ? [addDays(t, -6), t] : period === '30' ? [addDays(t, -29), t] : period === 'last' ? [monthStart(addDays(monthStart(t), -1)), addDays(monthStart(t), -1)] : [monthStart(t), t]; };
    el.innerHTML = `${pageHead('Laba per barang', 'Dana Shopee dibagi proporsional per barang dalam satu resi, dikurangi harga beli. Cancel & retur tidak dihitung sebagai penjualan.', `<button class="btn" id="xl">${icon('download', 18)} Unduh Excel</button>`)}
      <div class="stack"><div class="row wrap between">${chips('p', [['7', '7 hari'], ['month', 'Bulan ini'], ['last', 'Bulan lalu'], ['30', '30 hari']], period)}${chips('s', SORTS, sort)}</div>
      <div class="card flush" id="tbl">${skeleton()}</div></div>`;
    const load = async () => {
      const [a, b] = range();
      try { rows = (await rpc('profit_by_product', { p_from: a, p_to: b })).map((r) => ({ ...r, pct: Number(r.est_dana) ? (Number(r.laba) / Number(r.est_dana)) * 100 : 0 })); } catch (e) { return toastErr(e); }
      paint();
    };
    const paint = () => {
      let list = rows.filter((r) => Number(r.qty) > 0 || Number(r.retur) > 0);
      if (sort === 'laba') list.sort((a, b) => b.laba - a.laba);
      if (sort === 'thin') list = list.filter((r) => r.pct < 10 && r.laba >= 0).sort((a, b) => a.pct - b.pct);
      if (sort === 'rugi') list = list.filter((r) => r.laba < 0).sort((a, b) => a.laba - b.laba);
      if (sort === 'qty') list.sort((a, b) => b.qty - a.qty);
      if (sort === 'retur') list = list.filter((r) => r.retur > 0).sort((a, b) => b.retur - a.retur);
      el._list = list;
      el.querySelector('#tbl').innerHTML = list.length ? `<div class="table-wrap"><table class="tbl mcard laba-t" style="min-width:840px"><thead><tr><th>Barang</th><th class="right">Terjual</th><th class="right">Omzet</th><th class="right">Est. dana Shopee</th><th class="right">Modal</th><th class="right">Laba</th><th class="right">Margin</th><th class="right">Retur</th><th class="right">Laba / pcs</th></tr></thead><tbody>
        ${list.map((r) => `<tr class="click" data-pid="${r.product_id}" title="Klik untuk rincian per pesanan"><td data-label=""><span class="grow" style="min-width:0"><b>${esc(r.name)}</b><div class="xs muted mono">${esc(r.sku)} <span class="hide-desktop">· ketuk untuk rincian ›</span></div></span></td><td class="num" data-label="Terjual">${num(r.qty)}</td><td class="num" data-label="Omzet">${num(r.omzet)}</td><td class="num" data-label="Est. dana Shopee">${num(r.est_dana)}</td><td class="num" data-label="Modal">${num(r.modal)}</td>
          <td class="num" data-label="Laba"><b class="${r.laba < 0 ? 'neg' : 'pos'}">${num(r.laba)}</b></td><td class="num ${r.pct < 10 ? 'warn-t' : ''}" data-label="Margin">${Math.round(r.pct)}%</td><td class="num" data-label="Retur">${r.retur || ''}</td><td class="num" data-label="Laba / pcs">${r.qty ? num(r.laba / r.qty) : '–'}</td></tr>`).join('')}
        </tbody><tfoot><tr><td data-label=""><b>Total</b></td><td class="num" data-label="Terjual">${num(list.reduce((a, r) => a + Number(r.qty || 0), 0))}</td><td class="num" data-label="Omzet">${num(list.reduce((a, r) => a + Number(r.omzet), 0))}</td><td class="num" data-label="Est. dana Shopee">${num(list.reduce((a, r) => a + Number(r.est_dana), 0))}</td><td class="num" data-label="Modal">${num(list.reduce((a, r) => a + Number(r.modal), 0))}</td><td class="num" data-label="Laba"><b>${num(list.reduce((a, r) => a + Number(r.laba), 0))}</b></td><td colspan="3"></td></tr></tfoot></table></div>` : emptyState('Tidak ada data di periode / filter ini.', 'chart');
    };
    on(el, 'click', '[data-chips] .chip', (e, b) => {
      const g = b.closest('[data-chips]').dataset.chips;
      b.parentElement.querySelectorAll('.chip').forEach((c) => c.classList.toggle('on', c === b));
      if (g === 'p') { period = b.dataset.v; load(); } else { sort = b.dataset.v; paint(); }
    });
    // 2.74 klik barang -> rincian per pesanan
    on(el, 'click', 'tr[data-pid]', (e, tr) => { const r = (el._list || []).find((x) => String(x.product_id) === tr.dataset.pid); if (r) detail(r, range()); });
    el.querySelector('#xl').onclick = () => downloadXlsx('laba-per-barang.xlsx', (el._list || []).map((r) => ({ Kode: r.sku, Barang: r.name, Terjual: Number(r.qty), Omzet: Number(r.omzet), 'Est dana': Number(r.est_dana), Modal: Number(r.modal), Laba: Number(r.laba), 'Margin %': Math.round(r.pct), Retur: Number(r.retur) })), 'Laba');
    load();
  }
};

async function detail(r, [a, b]) {
  let rows;
  try { rows = await rpc('profit_product_detail', { p_product: r.product_id, p_from: a, p_to: b }); } catch (e) { return toastErr(e); }
  const counted = (x) => !['cancel', 'retur'].includes(x.status);
  const ok = rows.filter(counted);
  const sum = (k) => ok.reduce((t, x) => t + Number(x[k] || 0) * (k === 'price' || k === 'unit_cost' ? Number(x.qty) : 1), 0);
  const ch = (x) => x.entry === 'offline' ? (/^TUKAR/.test(x.customer_name || '') ? 'Tukar' : 'Offline') : (x.toko || '-');
  await modal({
    title: r.name,
    wide: true,
    body: `<div class="stack s8">
      <div class="xs muted mono">${esc(r.sku)} · ${esc(a)} s/d ${esc(b)}</div>
      <div class="grid g4 lb-sum" style="gap:8px">
        <div class="card" style="padding:8px 10px"><div class="xs muted">Terjual</div><b>${num(ok.reduce((t, x) => t + Number(x.qty), 0))} pcs</b><div class="xs muted">${ok.length} pesanan</div></div>
        <div class="card" style="padding:8px 10px"><div class="xs muted">Est. dana</div><b>${rp(sum('est_dana'))}</b></div>
        <div class="card" style="padding:8px 10px"><div class="xs muted">Modal</div><b>${rp(sum('unit_cost'))}</b></div>
        <div class="card" style="padding:8px 10px"><div class="xs muted">Laba</div><b class="${sum('laba') < 0 ? 'neg' : 'pos'}">${rp(sum('laba'))}</b></div></div>
      ${rows.length ? `<div class="table-wrap"><table class="tbl mcard" style="min-width:860px"><thead><tr><th>Tanggal</th><th>Toko</th><th>No. pesanan</th><th>Resi</th><th>Status</th><th class="right">Qty</th><th class="right">Harga</th><th class="right">Modal</th><th class="right">Est. dana</th><th class="right">Laba</th></tr></thead><tbody>
        ${rows.map((x) => `<tr style="${counted(x) ? '' : 'opacity:.55;text-decoration:line-through'}"><td class="small" data-label="Tanggal">${fmtDateTime(x.tgl)}</td><td class="small" data-label="Toko">${esc(ch(x))}${x.customer_name && x.entry === 'offline' ? `<div class="xs muted">${esc(x.customer_name)}</div>` : ''}</td>
          <td class="mono small" data-label="No. pesanan">${esc(x.order_no || '-')}</td><td class="mono small" data-label="Resi">${esc(x.resi && x.resi !== x.order_no ? x.resi : '-')}</td>
          <td data-label="Status"><span>${statusTag(x.status)}${x.paid ? '' : '<div class="xs muted">belum cair</div>'}${x.qty_total > x.qty ? `<div class="xs muted">1 resi ${x.qty_total} barang</div>` : ''}</span></td>
          <td class="num" data-label="Qty">${num(x.qty)}</td><td class="num" data-label="Harga">${num(x.price)}</td><td class="num" data-label="Modal">${num(x.unit_cost)}</td><td class="num" data-label="Est. dana">${num(x.est_dana)}</td>
          <td class="num" data-label="Laba"><b class="${x.laba < 0 ? 'neg' : 'pos'}">${counted(x) ? num(x.laba) : '–'}</b></td></tr>`).join('')}</tbody></table></div>
        <div class="xs muted">Baris dicoret = cancel / retur (tidak dihitung). Est. dana = harga dikali dana Shopee yang cair dibagi total resi (atau dipotong biaya Shopee kalau belum cair).</div>`
        : emptyState('Tidak ada pesanan barang ini di periode ini.', 'chart')}</div>`,
    actions: [{ label: 'Tutup', value: null }]
  });
}
