import { supa, rpc } from '../supa.js';
import { store } from '../store.js';
import { esc, rp, num, chips, on, toastErr, pageHead, emptyState, skeleton, todayStr, addDays, copyBtn, fmtDate, fmtDateTime, modal, statusTag } from '../ui.js';

// 2.38 Penghasilan Shopee: dana cair, potongan Shopee per jenis, modal & profit (dari Laporan Penghasilan)
const monthStart = (d) => d.slice(0, 8) + '01';
const monthEnd = (d) => { const [y, m] = d.split('-').map(Number); return new Date(Date.UTC(y, m, 0)).toISOString().slice(0, 10); };

export default {
  tour: [
    { sel: '#kpi', title: 'Dana cair & profit', body: 'Dari file Laporan Penghasilan Shopee (menu Upload file). Profit = dana cair − modal barang, untuk pesanan yang resinya sudah di-scan di aplikasi.' },
    { sel: '#rinci', title: 'Potongan Shopee', body: 'Biaya admin, gratis ongkir XTRA, layanan, promosi, voucher, pajak, dan selisih ongkir.' }
  ],
  async render(el) {
    const t = todayStr();
    let mode = 'bulan', from = monthStart(t), to = t, storeId = null, q = '';
    const { data: stores } = await supa.from('stores').select('id, name, marketplace').eq('active', true).order('sort').order('name');
    const shopStores = (stores || []).filter((s) => s.marketplace !== 'Offline');
    el.innerHTML = `${pageHead('Penghasilan Shopee & toko offline')}
      <div class="stack">
        ${chips('pd', [['bulan', 'Bulan ini'], ['lalu', 'Bulan lalu'], ['7', '7 hari'], ['pick', 'Pilih tanggal']], mode)}
        <div class="grid g2 hidden" id="range"><label class="field">Dari<input type="date" class="input" id="d1" value="${from}"></label><label class="field">Sampai<input type="date" class="input" id="d2" value="${to}"></label></div>
        ${chips('st', [['', 'Semua toko'], ...shopStores.map((s) => [String(s.id), s.name])], '')}
        <div id="kpi">${skeleton(2)}</div>
        <div class="grid g2" style="align-items:start"><section class="card flush" id="rinci"></section><section class="card flush" id="toko"></section></div>
        <section class="card flush" id="off"></section>
        <section class="card flush" id="list"></section>
        <div class="row wrap"><a class="btn" href="#/upload">Upload Laporan Penghasilan</a></div>
      </div>`;
    const setRange = () => {
      if (mode === 'bulan') { from = monthStart(t); to = t; }
      if (mode === 'lalu') { const d = addDays(monthStart(t), -1); from = monthStart(d); to = monthEnd(d); }
      if (mode === '7') { from = addDays(t, -6); to = t; }
      if (mode === 'pick') { from = el.querySelector('#d1').value || t; to = el.querySelector('#d2').value || from; if (from > to) [from, to] = [to, from]; }
    };
    const load = async () => {
      setRange();
      let r;
      try { r = await rpc('income_report', { p_from: from, p_to: to, p_store: storeId }); }
      catch (e) { el.querySelector('#kpi').innerHTML = `<div class="alert yellow">Menu ini butuh update database. Jalankan <b>supabase/update-2.38.sql</b>. (${esc(e.message || e)})</div>`; return; }
      const dana = Number(r.total) + Number(r.kompensasi);
      const potong = Number(r.harga_produk) - Number(r.total);
      const laba = Number(r.dana_cocok) - Number(r.modal);
      el.querySelector('#kpi').innerHTML = r.pesanan ? `<div class="grid gauto">
          <div class="card kpi dark"><div class="label">Dana cair</div><div class="value">${rp(dana)}</div><div class="sub">${num(r.pesanan)} pesanan · ${fmtDate(from, { day: 'numeric', month: 'short' })} – ${fmtDate(to, { day: 'numeric', month: 'short' })}</div></div>
          <div class="card kpi"><div class="label">Harga produk (omzet)</div><div class="value">${rp(r.harga_produk)}</div><div class="sub">sebelum potongan</div></div>
          <div class="card kpi"><div class="label">Dipotong Shopee</div><div class="value neg">${rp(potong)}</div><div class="sub">${r.harga_produk ? Math.round((potong / r.harga_produk) * 100) : 0}% dari harga produk</div></div>
          <div class="card kpi"><div class="label">Profit (dana cair − modal)</div><div class="value ${laba < 0 ? 'neg' : ''}">${rp(laba)}</div><div class="sub">${num(r.cocok)} dari ${num(r.pesanan)} pesanan cocok dengan resi di aplikasi · modal ${rp(r.modal)}</div></div></div>
        ${r.cocok < r.pesanan ? `<div class="alert blue small">${num(r.pesanan - r.cocok)} pesanan belum tersambung ke resi di aplikasi, jadi modalnya belum diketahui. Tersambung otomatis setelah resinya di-scan admin dan file <b>Pesanan Saya</b> diupload.</div>` : ''}`
        : `<div class="card">${emptyState('Belum ada data penghasilan di periode ini. Upload Laporan Penghasilan dari Shopee (Keuangan › Penghasilan Saya › Ekspor).', 'wallet')}</div>`;
      const rin = Object.entries(r.rinci || {}).filter(([, v]) => Number(v)).sort((a, b) => a[1] - b[1]);
      el.querySelector('#rinci').innerHTML = rin.length ? `<div class="card-h"><h2>Rincian potongan</h2></div><div class="list no-page">${rin.map(([k, v]) => `<button type="button" class="list-item" data-pot="${esc(k)}" style="padding:8px 16px" title="Klik untuk rincian per pesanan"><span class="grow small">${esc(k)} <span class="xs muted">›</span></span><b class="${v < 0 ? 'neg' : ''}">${rp(v)}</b><span class="xs muted" style="min-width:44px;text-align:right">${r.harga_produk ? ((Math.abs(v) / r.harga_produk) * 100).toFixed(1) + '%' : ''}</span></button>`).join('')}
        ${Number(r.kompensasi) ? `<div class="list-item" style="padding:8px 16px"><span class="grow small">Kompensasi (penyesuaian)</span><b>${rp(r.kompensasi)}</b><span class="xs muted" style="min-width:44px"></span></div>` : ''}</div>` : '';
      el.querySelector('#toko').innerHTML = (r.toko || []).length ? `<div class="card-h"><h2>Per toko</h2></div><div class="list no-page">${r.toko.map((x) => `<div class="list-item" style="padding:8px 16px"><span class="grow small"><b>${esc(x.name || 'Belum diketahui')}</b><div class="xs muted">${num(x.pesanan)} pesanan</div></span><b>${rp(x.total)}</b></div>`).join('')}</div>` : '';
      loadList(); loadOff(dana);
    };
    // 2.75 rincian satu jenis potongan Shopee
    on(el, 'click', '[data-pot]', async (e, b) => {
      const k = b.dataset.pot;
      let rows;
      try { rows = await rpc('income_potongan_detail', { p_from: from, p_to: to, p_store: storeId, p_key: k }); } catch (err) { return toastErr(err); }
      const tot = rows.reduce((a, x) => a + Number(x.nilai), 0), hp = rows.reduce((a, x) => a + Number(x.harga_produk), 0);
      await modal({ title: k, wide: true, body: `<div class="stack s8">
        <div class="xs muted">${fmtDate(from, { day: 'numeric', month: 'short' })} – ${fmtDate(to, { day: 'numeric', month: 'short', year: 'numeric' })} · tanggal dana cair</div>
        <div class="grid g3" style="gap:8px"><div class="card" style="padding:8px 10px"><div class="xs muted">Pesanan</div><b>${num(rows.length)}</b></div>
          <div class="card" style="padding:8px 10px"><div class="xs muted">Total ${esc(k)}</div><b class="${tot < 0 ? 'neg' : ''}">${rp(tot)}</b></div>
          <div class="card" style="padding:8px 10px"><div class="xs muted">Rata-rata dari harga produk</div><b>${hp ? ((Math.abs(tot) / hp) * 100).toFixed(1) : 0}%</b><div class="xs muted">${rows.length ? rp(tot / rows.length) + ' / pesanan' : ''}</div></div></div>
        ${rows.length ? `<div class="table-wrap"><table class="tbl mcard" style="min-width:760px"><thead><tr><th>No. pesanan</th><th>Resi</th><th>Toko</th><th>Cair</th><th class="right">Harga produk</th><th class="right">${esc(k)}</th><th class="right">%</th></tr></thead><tbody>
          ${rows.map((x) => `<tr><td class="mono small" data-label=""><span style="min-width:0"><b>${esc(x.order_no)}</b>${copyBtn(x.order_no)}<div class="xs muted" style="max-width:260px;white-space:normal;font-family:inherit">${esc(x.items || '')}</div></span></td><td class="mono small" data-label="Resi">${esc(x.resi || '–')}</td><td class="small" data-label="Toko">${esc(x.store || '-')}</td><td class="small" data-label="Cair">${esc(x.released_on || '-')}</td>
            <td class="num" data-label="Harga produk">${num(x.harga_produk)}</td><td class="num" data-label="${esc(k)}"><b class="${x.nilai < 0 ? 'neg' : ''}">${num(x.nilai)}</b></td><td class="num" data-label="% dari harga">${x.harga_produk ? ((Math.abs(x.nilai) / x.harga_produk) * 100).toFixed(1) + '%' : '–'}</td></tr>`).join('')}</tbody></table></div>`
          : emptyState('Tidak ada pesanan dengan potongan ini.', 'receipt')}</div>`, actions: [{ label: 'Tutup', value: null }] });
    });
    // 2.75 penghasilan toko offline (hanya saat "Semua toko")
    const loadOff = async (danaShopee) => {
      const box = el.querySelector('#off');
      if (storeId) { box.innerHTML = ''; return; }
      let r;
      try { r = await rpc('offline_income', { p_from: from, p_to: to }); } catch (e) { box.innerHTML = `<div class="alert yellow" style="margin:14px">Penghasilan toko offline butuh update database. Jalankan <b>update-2.75.sql</b>. (${esc(e.message || e)})</div>`; return; }
      el._off = r.list || [];
      box.innerHTML = `<div class="card-h"><h2>Penghasilan toko offline</h2><a class="btn btn-sm" href="#/offline">Toko offline</a></div>
        ${r.nota || r.batal ? `<div style="padding:0 16px 12px"><div class="grid gauto">
          <div class="card kpi dark"><div class="label">Uang masuk toko offline</div><div class="value">${rp(r.omzet)}</div><div class="sub">${num(r.nota)} nota · ${num(r.pcs)} barang${r.batal ? ` · ${r.batal} batal` : ''}</div></div>
          <div class="card kpi"><div class="label">Modal barang</div><div class="value">${rp(r.modal)}</div><div class="sub">${Number(r.potongan_tukar) ? `sudah dikurangi barang tukar yang kembali` : 'harga beli barang terjual'}</div></div>
          <div class="card kpi"><div class="label">Laba toko offline</div><div class="value ${r.laba < 0 ? 'neg' : 'pos'}">${rp(r.laba)}</div><div class="sub">${r.omzet ? Math.round((r.laba / r.omzet) * 100) : 0}% dari uang masuk</div></div>
          <div class="card kpi"><div class="label">Total Shopee + offline</div><div class="value">${rp(Number(danaShopee || 0) + Number(r.omzet))}</div><div class="sub">dana cair Shopee + uang masuk offline</div></div></div>
          <div class="row wrap" style="gap:6px;margin-top:10px">${(r.metode || []).map((m) => `<span class="tag">${esc(m.metode)}: ${rp(m.total)} · ${m.nota} nota</span>`).join('')}
            ${Number(r.diskon) ? `<span class="tag yellow">Diskon ${rp(r.diskon)}</span>` : ''}${r.tukar ? `<span class="tag blue">${r.tukar} tukar barang · potongan ${rp(r.potongan_tukar)}</span>` : ''}${r.menunggu_win ? `<span class="tag yellow">${r.menunggu_win} menunggu barang WIN</span>` : ''}</div></div>
          <div class="list">${r.list.map((x) => `<button type="button" class="list-item" data-onota="${x.id}"><div class="grow" style="min-width:0"><b class="mono small">${esc(x.order_no)}</b> <span class="small">${esc(x.customer || 'Pembeli')}</span>${/^TUKAR BARANG/.test(x.note || '') ? ' <span class="tag blue">Tukar</span>' : ''}
              <div class="xs muted">${fmtDateTime(x.tgl)} · ${num(x.pcs)} barang · ${esc(x.pay || '-')}${x.kasir ? ' · ' + esc(x.kasir) : ''}${Number(x.potongan_tukar) ? ` · potongan tukar ${rp(x.potongan_tukar)}` : ''}</div></div>
            <div class="right"><b style="${x.status === 'cancel' ? 'text-decoration:line-through' : ''}">${rp(x.total)}</b><div class="xs ${x.laba < 0 ? 'neg' : 'muted'}">${x.status === 'cancel' ? statusTag('cancel') : 'laba ' + rp(x.laba)}</div></div></button>`).join('')}</div>`
        : `<div style="padding:16px">${emptyState('Belum ada penjualan toko offline di periode ini.', 'receipt')}</div>`}`;
    };
    on(el, 'click', '[data-onota]', async (e, b) => { const { printNota } = await import('./offline.js'); printNota(+b.dataset.onota); });
    const loadList = async () => {
      let qy = supa.from('shopee_income').select('order_no, released_on, harga_produk, total, kompensasi, order_id, store_id, items').gte('released_on', from).lte('released_on', to).order('released_on', { ascending: false }).order('order_no').limit(200);
      if (storeId) qy = qy.eq('store_id', storeId);
      if (q) qy = qy.ilike('order_no', `%${q}%`);
      const { data, error } = await qy;
      if (error) return toastErr(error);
      const sn = (id) => shopStores.find((s) => s.id === id)?.name || '';
      el.querySelector('#list').innerHTML = `<div class="card-h"><h2>Per pesanan</h2><input class="input sm" id="lq" placeholder="Cari no. pesanan" value="${esc(q)}" style="max-width:200px"></div>
        ${data.length ? `<div class="list">${data.map((o) => {
          const pct = o.harga_produk ? Math.round(((o.harga_produk - o.total) / o.harga_produk) * 100) : 0;
          return `<details class="win-po" style="margin:0 12px 8px"><summary><span class="grow" style="min-width:0"><b class="mono small">${esc(o.order_no)}</b>${copyBtn(o.order_no)} ${o.order_id ? '<span class="tag green">cocok</span>' : '<span class="tag">belum cocok</span>'}
            <div class="xs muted">${esc(sn(o.store_id))} · cair ${esc(o.released_on || '-')} · produk ${rp(o.harga_produk)} · potong ${pct}%</div></span><b>${rp(Number(o.total) + Number(o.kompensasi))}</b></summary>
            <div class="list no-page">${(o.items || []).map((i) => `<div class="list-item" style="padding:6px 0"><span class="grow small" style="min-width:0">${esc(i.name)}</span><span class="xs muted">${rp(i.harga)}</span><b class="small">${rp(i.total)}</b></div>`).join('') || '<div class="xs muted" style="padding:6px 0">Tidak ada rincian produk.</div>'}</div></details>`; }).join('')}</div>${data.length >= 200 ? '<div class="xs muted" style="padding:8px 16px">Menampilkan 200 pesanan terbaru. Pakai pencarian untuk yang lain.</div>' : ''}`
          : `<div style="padding:16px">${emptyState('Tidak ada pesanan.', 'receipt')}</div>`}`;
      const inp = el.querySelector('#lq');
      inp.addEventListener('change', () => { q = inp.value.trim(); loadList(); });
    };
    on(el, 'click', '[data-chips="pd"] .chip', (e, b) => { mode = b.dataset.v; b.parentElement.querySelectorAll('.chip').forEach((c) => c.classList.toggle('on', c === b)); el.querySelector('#range').classList.toggle('hidden', mode !== 'pick'); load(); });
    on(el, 'click', '[data-chips="st"] .chip', (e, b) => { storeId = b.dataset.v ? +b.dataset.v : null; b.parentElement.querySelectorAll('.chip').forEach((c) => c.classList.toggle('on', c === b)); load(); });
    on(el, 'change', '#d1, #d2', () => { if (mode === 'pick') load(); });
    void store;
    load();
  }
};
