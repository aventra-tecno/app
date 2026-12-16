// Aventra Leads · Pantau Chat (v1.21.0, Premium) — temuan teks mencurigakan dari WA Gateway
import { api } from '../api.js';
import { esc, waktu, range, toast, icon, isPro, kunciPro, pagerHtml, bindPager, PER_HAL, $, $$ } from '../ui.js';

let fAturan = '', fWa = '', fSiapa = '', fStatus = 'baru', hal = 1;

export async function render(el, ctx) {
  const { state } = ctx;
  const t = state.tenant;
  if (!isPro(t)) { el.innerHTML = kunciPro('Pantau Chat'); return; }
  const { from, to } = range(state.period);
  let aturan = [];
  try { aturan = await api.pantauAturan(t.id); }
  catch (e) { el.innerHTML = `<div class="note bad"><div>${esc(e.message)}. Jalankan update-1.20.sql dulu.</div></div>`; return; }
  const waLabel = Object.fromEntries(state.wa.map((w) => [w.id, w.label]));

  el.innerHTML = `
    <div class="filters" id="pf">
      <select data-f="aturan"><option value="">Semua aturan</option>${aturan.map((a) => `<option value="${a.id}" ${fAturan === a.id ? 'selected' : ''}>${esc(a.nama)}</option>`).join('')}</select>
      ${state.wa.length > 1 ? `<select data-f="wa"><option value="">Semua nomor / cabang</option>${state.wa.map((w) => `<option value="${w.id}" ${fWa === w.id ? 'selected' : ''}>${esc(w.label)}</option>`).join('')}</select>` : ''}
      <select data-f="siapa"><option value="">CS & pelanggan</option><option value="cs" ${fSiapa === 'cs' ? 'selected' : ''}>Ditulis CS</option><option value="pelanggan" ${fSiapa === 'pelanggan' ? 'selected' : ''}>Ditulis pelanggan</option></select>
      <select data-f="status"><option value="baru" ${fStatus === 'baru' ? 'selected' : ''}>Belum ditinjau</option><option value="" ${fStatus === '' ? 'selected' : ''}>Semua</option><option value="dihapus" ${fStatus === 'dihapus' ? 'selected' : ''}>Pesan yang dihapus</option></select>
    </div>
    ${aturan.length ? '' : '<div class="note warn"><div>Belum ada aturan pantau. Atur di <b>Pengaturan → Pantau &amp; Closing</b>.</div></div>'}
    <div class="pt-list" id="ptList"><div class="loading">Memuat…</div></div>
    <div id="pager"></div>`;

  const draw = async () => {
    const box = $('#ptList', el);
    let r;
    try { r = await api.temuan(t.id, { from, to, aturan: fAturan, wa: fWa, siapa: fSiapa, status: fStatus, offset: (hal - 1) * PER_HAL }); }
    catch (e) { box.innerHTML = `<div class="note bad"><div>${esc(e.message)}</div></div>`; return; }
    const pages = Math.max(1, Math.ceil(r.total / PER_HAL));
    if (hal > pages) { hal = pages; return draw(); }
    box.innerHTML = r.rows.map((x) => {
      const teks = esc(x.teks || '');
      const sorot = x.cocok && x.cocok !== 'pesan dihapus' ? teks.replace(new RegExp(esc(x.cocok).replace(/[.*+?^${}()|[\]\\]/g, '\\$&').replace(/\d(?=\d)/g, '$&[ .-]?'), 'i'), (s) => `<mark>${s}</mark>`) : teks;
      return `<div class="card pt-item ${x.ditinjau_at ? 'done' : ''}" data-id="${x.id}">
        <div class="pt-top">
          <span class="pt-rule">${icon('alert')}${esc(x.aturan_nama || 'Aturan dihapus')}</span>
          <span class="muted small">${waktu(x.at)}${x.wa_number_id ? ` · ${esc(waLabel[x.wa_number_id] || '')}` : ''}</span>
        </div>
        <div class="pt-who">${x.from_me ? '<span class="tg tg-cs">Ditulis CS</span>' : '<span class="tg">Ditulis pelanggan</span>'}
          <b>${esc(x.nama || '-')}</b>${x.phone ? ` <span class="muted small">0${esc(String(x.phone).replace(/^62/, ''))}</span>` : ''}
          ${x.dihapus_at ? `<span class="tg tg-hapus">${icon('trash')}Dihapus ${waktu(x.dihapus_at)}</span>` : ''}${x.diedit_at ? '<span class="tg tg-edit">Diedit</span>' : ''}</div>
        <blockquote class="pt-teks">${sorot || '<i class="muted">(tanpa teks)</i>'}</blockquote>
        <div class="btn-row">
          ${x.chat_id ? '<button class="btn sm" data-a="buka">' + icon('chat') + 'Buka chat</button>' : '<span class="muted small">Chat sudah terhapus (lewat masa simpan). Salinan pesan tetap di sini.</span>'}
          ${x.ditinjau_at ? `<span class="muted small">${icon('check')}Ditinjau ${waktu(x.ditinjau_at)}</span>` : '<button class="btn sm primary" data-a="tinjau">' + icon('check') + 'Tandai sudah ditinjau</button>'}
        </div></div>`;
    }).join('') || `<div class="card empty muted">${fStatus === 'baru' ? 'Tidak ada temuan baru di periode ini. 👍' : 'Tidak ada temuan di periode / filter ini.'}</div>`;
    $('#pager', el).innerHTML = pagerHtml({ page: hal, pages, total: r.total });
    bindPager($('#pager', el), (n) => { hal = n; draw(); el.scrollIntoView({ block: 'start', behavior: 'smooth' }); });
    $$('.pt-item', box).forEach((it) => {
      const x = r.rows.find((y) => y.id === it.dataset.id);
      const b = it.querySelector('[data-a=buka]');
      if (b) b.onclick = () => { try { sessionStorage.setItem('ib_buka', x.chat_id); sessionStorage.setItem('ib_sorot', JSON.stringify({ chat: x.chat_id, msg: x.message_id || null, at: x.at, cocok: x.cocok || '', aturan: x.aturan_nama || '' })); } catch { /* abaikan */ } location.hash = '#/inbox'; };
      const tj = it.querySelector('[data-a=tinjau]');
      if (tj) tj.onclick = async () => {
        try { await api.tinjauTemuan(x.id, state.user?.id); toast('Ditandai sudah ditinjau'); draw(); } catch (e) { toast(e.message, 'err'); }
      };
    });
  };

  $('#pf', el).onchange = (e) => {
    const s = e.target.closest('select[data-f]'); if (!s) return;
    ({ aturan: () => (fAturan = s.value), wa: () => (fWa = s.value), siapa: () => (fSiapa = s.value), status: () => (fStatus = s.value) })[s.dataset.f]();
    hal = 1; draw();
  };
  await draw();
}
