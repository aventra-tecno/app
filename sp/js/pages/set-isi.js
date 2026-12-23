import { supa, rpc, fetchAll } from '../supa.js';
import { esc, num, chips, modal, toast, toastErr, pageHead, emptyState, skeleton, copyText, debounce } from '../ui.js';

// 2.86 Isi complete set: daftar part di dalam tiap complete set WIN (dari price list), bisa dicek & diubah.
// Dipakai menu Retur untuk "pecah jadi satuan" kalau hanya sebagian part yang rusak.
export default {
  tour: [
    { sel: '#sq', title: 'Cari complete set', body: 'Ketik nama / kode set. Filter "Ada part tanpa kode" untuk melihat part yang tidak dijual satuan oleh WIN.' },
    { sel: '#slist', title: 'Buka set', body: 'Klik set untuk melihat & mengubah isinya: ganti kode part, ubah jumlah, tambah / hapus part.' },
    { sel: '#snokode', title: 'Daftar part tanpa kode', body: 'Daftar part yang tidak ada kode satuannya, siap disalin ke WhatsApp.' }
  ],
  async render(el) {
    el.innerHTML = `${pageHead('Isi complete set', 'Isi tiap complete set WIN (dari price list). Dipakai saat retur: kalau hanya sebagian part rusak, set bisa dipecah — part baik masuk stok satuan, part rusak ke karantina.',
      '<button class="btn" id="snokode" type="button">Part tanpa kode</button>')}
      <div class="stack">
        <div class="card stack"><input class="input" id="sq" placeholder="Cari nama / kode complete set" autocomplete="off">
          ${chips('sf', [['semua', 'Semua'], ['nokode', 'Ada part tanpa kode'], ['stok', 'Ada stok di aplikasi'], ['dicek', 'Sudah dicek']], 'semua')}</div>
        <section class="card flush" id="slist">${skeleton()}</section>
      </div>`;
    let rows = [], kat = new Map(), prod = new Map(), filter = 'semua', q = '';
    const load = async () => {
      rows = await fetchAll(() => supa.from('win_set_isi').select('set_sku, urut, part_name, part_sku, qty, dicek').order('set_sku').order('urut'));
      const skus = [...new Set(rows.map((r) => r.set_sku))];
      const { data: k } = await supa.from('win_katalog').select('sku, name, harga_pl').in('sku', skus);
      kat = new Map((k || []).map((x) => [x.sku, x]));
      const { data: p } = await supa.from('products').select('id, sku, stock').in('sku', skus);
      prod = new Map((p || []).map((x) => [x.sku, x]));
    };
    const sets = () => {
      const m = new Map();
      rows.forEach((r) => { const s = m.get(r.set_sku) || { sku: r.set_sku, parts: [], nokode: 0, dicek: true }; s.parts.push(r); if (!r.part_sku) s.nokode++; if (!r.dicek) s.dicek = false; m.set(r.set_sku, s); });
      return [...m.values()].map((s) => ({ ...s, name: kat.get(s.sku)?.name || s.sku, stock: prod.get(s.sku)?.stock || 0 }));
    };
    const paint = () => {
      const qq = q.trim().toUpperCase();
      const list = sets().filter((s) => (!qq || `${s.name} ${s.sku}`.toUpperCase().includes(qq))
        && (filter === 'semua' || (filter === 'nokode' && s.nokode) || (filter === 'stok' && s.stock > 0) || (filter === 'dicek' && s.dicek)));
      el.querySelector('#slist').innerHTML = list.length ? `<div class="list">${list.map((s) => `<button type="button" class="list-item" data-set="${esc(s.sku)}" style="text-align:left;width:100%">
          <div class="grow" style="min-width:0"><b>${esc(s.name)}</b><div class="xs muted mono">${esc(s.sku)}</div>
            <div class="xs">${s.parts.length} part${s.nokode ? ` · <span class="neg">${s.nokode} tanpa kode</span>` : ''}${s.dicek ? ' · <span class="pos">sudah dicek</span>' : ''}</div></div>
          <span class="tag ${s.stock > 0 ? 'green' : ''}">stok ${num(s.stock)}</span></button>`).join('')}</div>`
        : emptyState(rows.length ? 'Tidak ada set yang cocok' : 'Belum ada data isi complete set. Jalankan SQL update 2.85 dulu.');
    };
    try { await load(); } catch (e) { toastErr(e); }
    paint();
    el.querySelector('#sq').addEventListener('input', debounce((e) => { q = e.target.value; paint(); }, 150));
    el.querySelector('[data-chips="sf"]').addEventListener('click', (e) => { const c = e.target.closest('.chip'); if (!c) return; filter = c.dataset.v; el.querySelectorAll('[data-chips="sf"] .chip').forEach((x) => x.classList.toggle('on', x === c)); paint(); });
    el.querySelector('#slist').addEventListener('click', async (e) => {
      const b = e.target.closest('[data-set]'); if (!b) return;
      const s = sets().find((x) => x.sku === b.dataset.set);
      if (s && (await editSet(s, kat))) { await load(); paint(); }
    });
    el.querySelector('#snokode').addEventListener('click', () => {
      const list = sets().filter((s) => s.nokode);
      const text = `*Part complete set WIN yang TIDAK ADA kode satuannya*\n(${list.reduce((a, s) => a + s.nokode, 0)} part dari ${list.length} set)\n\n`
        + list.map((s, i) => `${i + 1}. ${s.name} (${s.sku})\n${s.parts.filter((p) => !p.part_sku).map((p) => `   - ${p.part_name}`).join('\n')}`).join('\n\n');
      modal({ title: 'Part tanpa kode', wide: true, body: `<div class="xs muted" style="margin-bottom:6px">Part ini hanya dijual dalam bentuk set oleh WIN. Saat set dipecah, part ini ikut masuk karantina.</div>
          <textarea class="input" rows="14" readonly style="font-size:12px">${esc(text)}</textarea>`,
        actions: [{ label: 'Tutup', value: null }, { label: 'Salin untuk WA', cls: 'btn-primary', onClick: () => { copyText(text); toast('Tersalin', 'ok'); return false; } }] });
    });
  }
};

// cari barang di katalog WIN (semua barang WIN, bukan hanya yang ada di aplikasi)
async function cariKatalog(text) {
  const words = String(text || '').trim().split(/\s+/).filter((w) => w.length > 1).slice(0, 5);
  if (!words.length) return [];
  let qy = supa.from('win_katalog').select('sku, name, harga_pl').limit(30);
  words.forEach((w) => { qy = /^\d{2}-/.test(w) ? qy.ilike('sku', `%${w}%`) : qy.ilike('name', `%${w}%`); });
  const { data } = await qy;
  return data || [];
}

async function editSet(s, kat) {
  const parts = s.parts.map((p) => ({ part_name: p.part_name, part_sku: p.part_sku, qty: p.qty || 1 }));
  const nm = new Map(); // kode -> nama katalog
  const fill = async () => {
    const skus = parts.map((p) => p.part_sku).filter((x) => x && !nm.has(x));
    if (!skus.length) return;
    const { data } = await supa.from('win_katalog').select('sku, name').in('sku', skus);
    (data || []).forEach((x) => nm.set(x.sku, x.name));
  };
  await fill();
  let ovRef = null;
  const html = () => `<div class="list no-page">${parts.map((p, i) => `<div class="list-item" style="align-items:flex-start;gap:8px">
      <div class="grow" style="min-width:0"><b>${esc(p.part_name)}</b>
        <div class="xs ${p.part_sku ? 'mono' : 'neg'}">${p.part_sku ? `${esc(p.part_sku)}${nm.get(p.part_sku) && nm.get(p.part_sku) !== p.part_name ? ` · <span class="muted">${esc(nm.get(p.part_sku))}</span>` : ''}` : 'tanpa kode WIN → saat dipecah masuk karantina'}</div>
        <div class="row wrap" style="gap:4px;margin-top:4px"><button type="button" class="btn btn-sm" data-kode="${i}">${p.part_sku ? 'Ganti kode' : 'Pilih kode'}</button>${p.part_sku ? `<button type="button" class="btn btn-sm btn-ghost" data-nokode="${i}">Tanpa kode</button>` : ''}<button type="button" class="btn btn-sm btn-ghost" data-del="${i}">Hapus</button></div></div>
      <span class="row" style="gap:4px;flex-wrap:nowrap"><button type="button" class="btn btn-sm" data-qd="${i}" data-d="-1" aria-label="Kurangi">−</button><b style="min-width:20px;text-align:center">${p.qty}</b><button type="button" class="btn btn-sm" data-qd="${i}" data-d="1" aria-label="Tambah">+</button></span></div>`).join('')}</div>
    <button type="button" class="btn btn-sm" id="padd" style="margin-top:8px">+ Tambah part</button>`;
  const repaint = () => { if (ovRef) ovRef.querySelector('#pbody').innerHTML = html(); };
  // pilih kode dari katalog WIN: klik hasil -> modal tertutup dengan barang terpilih
  const pilihKode = (title, awal) => {
    let hasil = [];
    return modal({ title, body: `<input class="input" id="kq" value="${esc(awal || '')}" placeholder="Ketik nama / kode barang WIN" autocomplete="off"><div id="kres" class="list no-page" style="margin-top:8px;max-height:320px;overflow:auto"></div>`,
      actions: [{ label: 'Batal', value: null }],
      onOpen: (ov, close) => {
        const inp = ov.querySelector('#kq'), res = ov.querySelector('#kres');
        const go = debounce(async () => {
          hasil = await cariKatalog(inp.value);
          res.innerHTML = hasil.length ? hasil.map((k, i) => `<button type="button" class="list-item" data-k="${i}" style="text-align:left;width:100%"><div class="grow"><b class="small">${esc(k.name)}</b><div class="xs muted mono">${esc(k.sku)}</div></div></button>`).join('') : '<div class="xs muted">Tidak ketemu. Coba kata lain.</div>';
        }, 250);
        inp.addEventListener('input', go); go(); setTimeout(() => inp.focus(), 60);
        res.addEventListener('click', (e) => { const b = e.target.closest('[data-k]'); if (b) close(hasil[+b.dataset.k]); });
      } });
  };
  const res = await modal({
    title: esc(s.name), wide: true,
    body: `<div class="xs muted mono" style="margin-bottom:6px">${esc(s.sku)} · stok di aplikasi ${num(s.stock)}</div><div id="pbody">${html()}</div>`,
    actions: [{ label: 'Batal', value: null }, { label: 'Simpan & tandai sudah dicek', cls: 'btn-primary', onClick: async () => {
      if (!parts.length) { toast('Isi set tidak boleh kosong', 'err'); return false; }
      await rpc('set_isi_simpan', { p_set: s.sku, p_items: parts });
      return true;
    } }],
    onOpen: (ov) => {
      ovRef = ov;
      ov.addEventListener('click', async (e) => {
        const g = (a) => e.target.closest(`[${a}]`); let b;
        if ((b = g('data-qd'))) { const p = parts[+b.dataset.qd]; p.qty = Math.max(1, p.qty + +b.dataset.d); return repaint(); }
        if ((b = g('data-del'))) { parts.splice(+b.dataset.del, 1); return repaint(); }
        if ((b = g('data-nokode'))) { parts[+b.dataset.nokode].part_sku = null; return repaint(); }
        if ((b = g('data-kode'))) {
          const p = parts[+b.dataset.kode];
          const k = await pilihKode('Pilih kode part', p.part_name.split(' / ')[0]);
          if (k) { p.part_sku = k.sku; nm.set(k.sku, k.name); repaint(); }
          return;
        }
        if (e.target.closest('#padd')) {
          const k = await pilihKode('Tambah part', '');
          if (k) { parts.push({ part_name: k.name, part_sku: k.sku, qty: 1 }); nm.set(k.sku, k.name); repaint(); }
        }
      });
    }
  });
  if (res) toast('Isi set tersimpan', 'ok');
  return !!res;
}
