// Aventra Leads · Inbox WA (v1.16.0) — hanya baca & tandai, data dari WA Gateway (scan QR)
import { api } from '../api.js';
import { esc, rp, tgl, jam, waktu, toast, icon, modal, copyText, TAHAP, ALASAN, ymdLocal, petaIklan, opsiIklan, lolosIklan, $, $$ } from '../ui.js';
import { openLeadModal, openPaidModal, openPelanggan } from './leads.js';

let fWa = '', fTanda = '', fCari = '', fTgl = '', fDari = '', fSampai = '', fBasis = 'mulai';
let bukaId = null;
let sorot = null;   // pesan yang ditandai dari Pantau Chat: { chat, id, at, cocok, aturan, gulir }
let selIk = { c: '', a: '', d: '' };
let bukaFilter = false;
let timer = 0;

// dua mode Inbox: Leads (chat dari iklan + alat lead) / Pantau (semua chat + golongan organik/iklan/lama)
let mode = (() => { try { return localStorage.getItem('ld_ib_mode') || 'leads'; } catch { return 'leads'; } })();
const TANDA_MODE = {
  leads: [['', 'Semua lead'], ['belum', 'Belum dibalas'], ['kode', 'Berkode'], ['ctwa', 'Iklan CTWA'], ['closing', 'Closing']],
  pantau: [['', 'Semua chat'], ['closing', 'Closing'], ['belum', 'Belum dibalas'], ['iklan', 'Iklan'], ['organik', 'Organik'], ['lama', 'Cust lama'], ['tanpa', 'Belum jadi lead']],
};
// label pendek untuk tombol filter (grid rapi); label panjang tetap dipakai di ringkasan
const PENDEK = { 'Semua lead': 'Semua', 'Semua chat': 'Semua', 'Belum dibalas': 'Belum balas', 'Belum jadi lead': 'Belum lead', 'Iklan CTWA': 'CTWA'
};
const JENIS = { foto: ['image', 'Foto'], video: ['image', 'Video'], suara: ['mic', 'Pesan suara'], dokumen: ['file', 'Dokumen'], stiker: ['image', 'Stiker'], lokasi: ['file', 'Lokasi'], kontak: ['file', 'Kontak'], lainnya: ['file', 'Pesan'] };

// pelanggan menunggu balasan (pesan terakhir dari pelanggan, < 24 jam)
// lead dari iklan Meta (landing / klik-ke-WA / iklan diketahui) → Purchase dikirim ke Meta
const dariMeta = (l) => !!(l && (l.click_id || l.ctwa_clid || l.ad_id || ['lp', 'api', 'ctwa'].includes(l.sumber)));
const menunggu = (c) => {
  if (c.last_from_me || c.selesai) return '';
  const m = Math.floor((Date.now() - Date.parse(c.last_at)) / 60000);
  if (m < 3 || m > 1440) return '';
  return `<span class="tg tunggu ${m >= 30 ? 'lama' : ''}" title="Pelanggan menunggu balasan">${icon('clock')}${m < 60 ? m + 'm' : Math.floor(m / 60) + 'j'}</span>`;
};
const waktuPendek = (iso) => {
  const d = new Date(iso), now = new Date();
  if (d.toDateString() === now.toDateString()) return jam(iso);
  if (now - d < 6 * 864e5) return d.toLocaleDateString('id-ID', { weekday: 'short' });
  return tgl(iso);
};
// golongan chat (dari aturan Data Chat): organik / iklan / lama + alasannya
const ALASAN_JENIS = { 'pernah closing': 'pernah closing', 'pernah closing (Leads)': 'pernah lunas di Leads', ctwa: 'dari iklan CTWA', 'kode promo': 'kode promo landing page', 'teks iklan': 'teks iklan', 'pernah chat': 'pernah chat sebelumnya', 'ada di Leads': 'ada di Leads', 'nama kontak bertanggal': 'nama kontak bertanggal' };
// v1.43.2: chat dari nomor / nama kontak yang diabaikan (Pengaturan › Pantau & Closing) diberi label
let CFG_ABAIKAN = {};
const rapiNo = (x) => { const d = String(x || '').replace(/\D/g, ''); return d.startsWith('0') ? '62' + d.slice(1) : d.startsWith('8') ? '62' + d : d; };
function sebabAbaikan(c) {
  const no = rapiNo(c.phone);
  if (no) for (const x of CFG_ABAIKAN.abaikan_nomor || []) {
    const [n, ...lbl] = String(x).split('|');
    if (rapiNo(n).length >= 8 && rapiNo(n) === no) return lbl.join('|').trim() || 'nomor diabaikan';
  }
  const nm = String(c.nama || '').toLowerCase();
  if (nm) for (const k of CFG_ABAIKAN.abaikan_nama_kata || []) if (k && nm.includes(String(k).toLowerCase().trim())) return k.trim();
  return null;
}
const labelAbaikan = (c) => { const a = sebabAbaikan(c); return a ? `<span class="tg tg-abaikan" title="Tidak dihitung di Data Chat & closing">${icon('eye')}Diabaikan · ${esc(a)}</span>` : ''; };
function labelJenis(c, besar = false) {
  if (!c.jenis) return '';
  const nm = { organik: 'Organik', iklan: 'Iklan', lama: 'Cust lama' }[c.jenis];
  const al = ALASAN_JENIS[c.jenis_alasan] || c.jenis_alasan || '';
  return `<span class="tg jn-${c.jenis}" title="${esc(nm + (al ? ' · ' + al : ''))}">${nm}${al && (besar || c.jenis !== 'organik') ? ` · ${esc(al)}` : ''}</span>`;
}
// label asal chat: iklan mana
function labelIklan(c, besar = false) {
  if (c.iklan_sumber === 'organik') return `<span class="ib-ad org">Organik · tanpa iklan</span>`;
  if (!c.iklan_sumber && !c.iklan_nama) return c.jenis ? '' : `<span class="ib-ad unk">Sumber belum diketahui</span>`;
  const nm = c.iklan_nama || (c.iklan_id ? `Iklan ${c.iklan_id}` : 'Iklan');
  return `<span class="ib-ad ${c.iklan_sumber === 'ctwa' ? 'ctwa' : ''}" title="${esc(c.campaign_nama || '')}">${c.iklan_sumber === 'ctwa' ? 'CTWA' : 'Iklan'} · ${esc(nm)}${besar && c.campaign_nama ? ` <small>· ${esc(c.campaign_nama)}</small>` : ''}</span>`;
}
// ---------- v1.37.0: filter tanggal & alasan (kenapa iklan / kenapa closing) ----------
const TGL = [['', 'Semua tanggal'], ['hari', 'Hari ini'], ['kemarin', 'Kemarin'], ['7', '7 hari terakhir'], ['30', '30 hari terakhir'], ['bulan', 'Bulan ini'], ['pilih', 'Pilih tanggal…']];
function rentang() {
  const d0 = new Date(); d0.setHours(0, 0, 0, 0);
  const hr = (n) => new Date(d0.getTime() + n * 864e5).toISOString();
  if (fTgl === 'hari') return [hr(0), null];
  if (fTgl === 'kemarin') return [hr(-1), hr(0)];
  if (fTgl === '7') return [hr(-6), null];
  if (fTgl === '30') return [hr(-29), null];
  if (fTgl === 'bulan') return [new Date(d0.getFullYear(), d0.getMonth(), 1).toISOString(), null];
  if (fTgl === 'pilih') return [fDari ? new Date(fDari + 'T00:00:00').toISOString() : null, fSampai ? new Date(new Date(fSampai + 'T00:00:00').getTime() + 864e5).toISOString() : null];
  return [null, null];
}
const NAMA_JENIS = { iklan: 'Customer iklan', organik: 'Organik', lama: 'Customer lama' };
function sebab(k) {
  const a = k.alasan || '';
  if (a === 'ctwa') return 'chat pertama datang dari iklan CTWA (Click to WhatsApp)';
  if (a === 'kode promo') return `pesan berisi kode promo <b>${esc(k.pemicu || '')}</b> dari landing page`;
  if (a === 'teks iklan') return `pesan cocok dengan teks iklan <b>“${esc(k.pemicu || '')}”</b>`;
  if (a === 'pernah chat') return 'nomor ini pernah chat sebelumnya';
  if (a === 'pernah closing') return 'pelanggan ini <b>pernah closing</b> sebelumnya';
  if (a === 'pernah closing (Leads)') return 'pelanggan ini pernah <b>lunas</b> di menu Leads';
  if (a === 'ada di Leads') return 'nomor ini sudah ada di Leads';
  if (a === 'nama kontak bertanggal') return 'nama kontak di HP CS memakai tanggal';
  if (a.startsWith('nama kontak: ')) return `nama kontak mengandung <b>“${esc(a.slice(13))}”</b>`;
  if (a.startsWith('kata: ')) return `pesan mengandung <b>“${esc(a.slice(6))}”</b>`;
  return k.jenis === 'organik' ? 'tidak ada tanda iklan maupun pelanggan lama' : esc(a);
}
// tandai kata pemicu di teks (sudah di-escape)
function tandaiKata(html, kata) {
  let t = html;
  [...new Set((kata || []).map((k) => String(k || '').trim()).filter((k) => k.length > 1))].forEach((k) => {
    const pola = [...esc(k.replace(/[*_~`]/g, ''))].map((ch) => (/\s/.test(ch) ? '\\s+' : ch.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'))).join('[*_~`]*');
    try { t = t.replace(new RegExp(pola, 'giu'), (x) => `<mark class="pemicu">${x}</mark>`); } catch { /* abaikan */ }
  });
  return t;
}
const potong = (x, n = 140) => { x = String(x || ''); return x.length > n ? x.slice(0, n) + '…' : x; };

const hp = (p) => (p ? '0' + String(p).replace(/^62/, '') : '');
const inisial = (n) => (n || '?').trim().split(/\s+/).slice(0, 2).map((x) => x[0]).join('').toUpperCase();

function tanda(c, besar = false) {
  const t = [];
  if (c.lead?.paid_at) t.push(`<span class="tg tg-close" title="Sudah closing">${icon('check')}Closing${besar && c.lead.nilai ? ' · ' + rp(c.lead.nilai) : ''}</span>`);
  if (c.kode) t.push(`<span class="tg tg-kode" title="Kode promo terbaca bot">${icon('check')}${esc(c.kode)}</span>`);
  if (c.lead && !c.kode && !c.ad_name && !c.lead.paid_at) t.push('<span class="tg tg-lead">Lead</span>');
  if (c.lead && !c.lead.paid_at && besar) t.push(`<span class="tg">Tahap ${esc(c.lead.stage)}</span>`);
  return t.join('');
}

function isiPesan(m, kode) {
  if (m.tipe !== 'teks') {
    const [ic, label] = JENIS[m.tipe] || JENIS.lainnya;
    return `<span class="ib-media">${icon(ic)}${label}</span>${m.teks ? `<div>${esc(m.teks)}</div>` : ''}`;
  }
  let t = esc(m.teks || '');
  const k = m.kode || kode;
  if (k) t = t.replace(new RegExp(k.replace(/[-]/g, '\\-'), 'gi'), (x) => `<mark>${x}</mark>`);
  return t.replace(/\n/g, '<br>');
}

export async function render(el, ctx) {
  CFG_ABAIKAN = ctx.state.tenant?.closing_cfg || {};
  const { state } = ctx;
  const tid = state.tenant.id;
  clearInterval(timer);
  let chats = [], habis = false, memuat = false, antre = false;
  // lompatan dari Kinerja CS: "menunggu balasan"
  try { const j = JSON.parse(sessionStorage.getItem('ib_filter') || 'null'); if (j) { sessionStorage.removeItem('ib_filter'); fTanda = j.tanda || ''; fWa = j.wa || ''; } } catch { /* abaikan */ }

  el.innerHTML = `
  <div class="inbox ${bukaId ? 'lihat-chat' : ''}" id="ib">
    <aside class="ib-list">
      <div class="ib-tools">
        <div class="search">${icon('search')}<input id="ibCari" placeholder="Cari nama, nomor, atau kode" value="${esc(fCari)}"></div>
        <div class="seg ib-mode" id="ibMode"><button data-m="leads" class="${mode === 'leads' ? 'on' : ''}">${icon('users')}Mode Leads</button><button data-m="pantau" class="${mode === 'pantau' ? 'on' : ''}">${icon('eye')}Mode Pantau</button></div>
        <div class="ib-tgl ${state.wa.length > 1 ? 'dua' : ''}">${state.wa.length > 1 ? `<select id="ibWa" aria-label="Nomor CS"><option value="">Semua nomor</option>${state.wa.map((w) => `<option value="${w.id}" ${fWa === w.id ? 'selected' : ''}>${esc(w.label)}</option>`).join('')}</select>` : ''}<select id="ibTgl" aria-label="Tanggal">${TGL.map(([k, v]) => `<option value="${k}" ${fTgl === k ? 'selected' : ''}>${v}</option>`).join('')}</select>
          <span id="ibTglPilih" ${fTgl === 'pilih' ? '' : 'hidden'}><input type="date" id="ibDari" value="${fDari}"><span>–</span><input type="date" id="ibSampai" value="${fSampai}"></span>
          <div class="seg ib-basis" id="ibBasis" ${fTgl ? '' : 'hidden'} title="Tanggal mulai chat = sama dengan Data Chat"><button data-b="mulai" class="${fBasis === 'mulai' ? 'on' : ''}">Tanggal chat mulai</button><button data-b="terakhir" class="${fBasis === 'terakhir' ? 'on' : ''}">Pesan terakhir</button></div></div>
        <div class="ib-chips k${(TANDA_MODE[mode].length + 1) % 4 === 0 ? 4 : 3}" id="ibTanda">${TANDA_MODE[mode].map(([k, v]) => `<button class="chip ${fTanda === k ? 'on' : ''}" data-t="${k}" title="${esc(v)}">${esc(PENDEK[v] || v)}</button>`).join('')}
          <button class="chip ib-fik ${selIk.c || selIk.a || selIk.d ? 'aktif' : ''}" id="ibFik" title="Saring per kampanye / iklan">${icon('funnel')}Per iklan${selIk.c || selIk.a || selIk.d ? ' •' : ''}</button></div>
        <div class="ib-iklan" id="ibIklan" ${bukaFilter ? '' : 'hidden'}><div class="loading small">Memuat iklan…</div></div>
      </div>
      <div class="ib-rows" id="ibRows"><div class="loading">Memuat…</div></div>
    </aside>
    <section class="ib-chat" id="ibChat"></section>
  </div>`;

  const rowsEl = $('#ibRows', el);
  const waLbl = Object.fromEntries(state.wa.map((w) => [w.id, w.label]));
  // ringkasan filter yang sedang aktif + jumlah hasil (supaya tidak tertukar dengan Data Chat)
  const ringkasFilter = () => {
    const nm = [fTanda && (TANDA_MODE[mode].find(([k]) => k === fTanda) || [])[1], fWa && (state.wa.find((w) => w.id === fWa)?.label || 'nomor'),
      fTgl && `${(TGL.find(([k]) => k === fTgl) || [])[1]}${fBasis === 'mulai' ? ' (chat mulai)' : ' (pesan terakhir)'}`, fCari && `"${fCari}"`, idIklan() && 'iklan terpilih'].filter(Boolean);
    const n = `${chats.length}${habis ? '' : '+'} chat`;
    return `<div class="ib-ringkas"><span><b>${n}</b> · ${mode === 'leads' ? 'Mode Leads' : 'Mode Pantau'}${nm.length ? ` · ${nm.map(esc).join(' · ')}` : ''}</span>${nm.length ? '<button class="link-btn" id="ibReset">Hapus filter</button>' : ''}</div>`;
  };
  const drawList = () => {
    rowsEl.innerHTML = ringkasFilter() + chats.map((c) => `
      <button class="ib-row ${c.id === bukaId ? 'on' : ''}" data-id="${c.id}">
        <span class="ib-av ${c.lead?.paid_at ? 'close' : c.kode || c.ad_name ? 'tag' : ''}">${esc(inisial(c.nama || c.phone))}</span>
        <span class="ib-mid">
          <span class="ib-top"><b>${esc(c.lead?.nama || c.nama || hp(c.phone) || 'Tanpa nama')}</b><small>${waktuPendek(c.last_at)}</small></span>
          <span class="ib-last">${c.last_from_me ? '<i class="ib-me">Anda:</i> ' : ''}${c.last_tipe && c.last_tipe !== 'teks' ? `${icon((JENIS[c.last_tipe] || JENIS.lainnya)[0])}${(JENIS[c.last_tipe] || JENIS.lainnya)[1]}` : esc(c.last_text || '')}</span>
          <span class="ib-tags">${c.kj?.[0]?.closing_at && !(mode === 'leads' && c.lead?.paid_at) ? `<span class="tg tg-close">${icon('check')}Closing ${waktuPendek(c.kj[0].closing_at)}${c.kj[0].orderan > 1 ? ` · ${c.kj[0].orderan} order` : ''}</span>` : ''}${menunggu(c)}${state.wa.length > 1 && !fWa && waLbl[c.wa_number_id] ? `<span class="tg cab">${esc(waLbl[c.wa_number_id])}</span>` : ''}${labelAbaikan(c)}${mode === 'pantau' ? labelJenis(c) + (c.lead?.paid_at && !c.kj?.[0]?.closing_at ? tanda(c) : '') : tanda(c) + labelIklan(c)}</span>
        </span>
      </button>`).join('')
      + (chats.length && !habis ? '<button class="btn sm ib-more" id="ibMore">Muat 20 chat lagi</button>' : '')
      || `<div class="ib-empty">${icon('chat')}<b>Belum ada chat</b><span>${fTanda === 'closing' && mode === 'pantau' && !fCari && !fWa ? 'Belum ada chat closing pada tanggal ini. Closing dihitung saat CS mengirim format order (atur di Pengaturan › Pantau & Closing).' : fCari || fTanda || fWa || fTgl ? 'Tidak ada chat yang cocok dengan filter.' : mode === 'leads' ? 'Belum ada chat dari iklan (kode promo / CTWA). Pindah ke Mode Pantau untuk melihat semua chat.' : 'Sambungkan nomor CS lewat Pengaturan → Nomor WA → Scan QR. Chat masuk akan muncul di sini.'}</span></div>`;
    const rs = $('#ibReset', rowsEl);
    if (rs) rs.onclick = () => { fTanda = ''; fWa = ''; fTgl = ''; fCari = ''; fDari = ''; fSampai = ''; 
      selIk = { c: '', a: '', d: '' }; render(el, ctx); };
    const more = $('#ibMore', rowsEl);
    if (more) more.onclick = () => muat(true);
  };
  const muat = async (lanjut = false) => {
    if (memuat) { if (!lanjut) antre = true; return; } memuat = true;
    try {
      const [dari, sampai] = rentang();
      const baru = await api.inboxChats(tid, { wa: fWa, filter: fTanda, q: fCari, offset: lanjut ? chats.length : 0, iklan: idIklan(), mode, dari, sampai, basis: fBasis });
      chats = lanjut ? chats.concat(baru) : baru;
      habis = baru.length < 20;
      drawList();
    } catch (e) {
      rowsEl.innerHTML = `<div class="note bad" style="margin:12px"><div>${esc(e.message)}. Jalankan update-1.16.sql dulu.</div></div>`;
    } finally { memuat = false; if (antre) { antre = false; muat(); } }
  };

  // ---------- panel chat ----------
  const chatEl = $('#ibChat', el);
  let pesan = [], chat = null, adaLebih = false, alasan = null, telepon = [];
  const cfg = state.tenant.closing_cfg || {};
  const kataIklan = (k) => (k?.alasan === 'teks iklan' || k?.alasan === 'kode promo' || k?.alasan?.startsWith('kata: ')) && k.pemicu ? [k.pemicu] : [];
  // v1.38.0: label & alasan dilipat jadi satu tombol di tengah atas chat
  let infoBuka = false;
  const infoHtml = (l) => {
    const tags = labelAbaikan(chat) + (mode === 'pantau' ? labelJenis(chat, true) + labelIklan(chat, true) : tanda(chat, true) + labelIklan(chat, true));
    const why = mode === 'pantau' || alasan?.kj?.[0]?.closing_at ? alasanHtml() : '';
    const tel = telepon.length ? `<div class="ib-tel">${icon('phone')}<div><b>${telepon.length} telepon WhatsApp</b>${telepon.filter((x) => !x.diangkat).length ? ` · ${telepon.filter((x) => !x.diangkat).length} tak terjawab` : ''}
      <small>${telepon.slice(0, 4).map((x) => `${waktu(x.at)}${x.video ? ' (video)' : ''} · ${x.diangkat ? 'diangkat' : 'tak terjawab'}`).join('<br>')}</small></div></div>` : '';
    if (!tags && !why && !telepon.length) return '';
    const k = alasan?.kj?.[0];
    const jn = k?.jenis || chat.jenis;
    const ringkas = sebabAbaikan(chat) ? `Diabaikan · ${sebabAbaikan(chat)}` : [jn ? NAMA_JENIS[jn] : chat.kode || chat.ad_name ? 'Dari iklan' : l ? 'Lead' : 'Info chat',
      k?.closing_at || l?.paid_at ? 'Closing' : null, telepon.length ? `${telepon.length} telepon` : null].filter(Boolean).join(' · ');
    return `<div class="ib-info-wrap"><button type="button" class="ib-info-btn ${k?.closing_at || l?.paid_at ? 'close' : jn ? 'jn-' + jn : ''}" id="ibInfo" aria-expanded="${infoBuka}">
        <span>${esc(ringkas)}</span><i class="ib-panah ${infoBuka ? 'naik' : ''}">${icon('chev')}</i></button>
      <div class="ib-info" ${infoBuka ? '' : 'hidden'}>${tags ? `<div class="ib-tags">${tags}</div>` : ''}${why}${tel}</div></div>`;
  };
  const alasanHtml = () => {
    const k = alasan?.kj?.[0];
    if (!k) return '';
    const m1 = alasan.msg[k.mulai_msg], m2 = alasan.msg[k.closing_msg];
    return `<div class="ib-why">
      <div class="ib-why-row"><span class="tg jn-${k.jenis}">${NAMA_JENIS[k.jenis] || k.jenis}</span><div><b>Kenapa?</b> ${sebab(k)}.
        ${m1 ? `<blockquote>${tandaiKata(esc(potong(m1.teks)), kataIklan(k))}<small>pelanggan · ${waktu(m1.at)}</small></blockquote>` : ''}</div></div>
      ${k.closing_at ? `<div class="ib-why-row"><span class="tg tg-close">${icon('check')}Closing</span><div><b>Kenapa closing?</b> CS mengirim pesan format order${k.orderan > 1 ? ` (${k.orderan} order)` : ''}.
        ${m2 ? `<blockquote>${tandaiKata(esc(potong(m2.teks, 220)), cfg.order)}<small>CS · ${waktu(m2.at)}</small></blockquote>` : ''}</div></div>`
        : k.jenis ? '<div class="ib-why-row muted small"><span class="tg">Belum closing</span><div>Belum ada pesan CS yang cocok dengan format order.</div></div>' : ''}
    </div>`;
  };
  const drawChat = (gulirBawah = true) => {
    if (!chat) {
      chatEl.innerHTML = `<div class="ib-kosong">${icon('chat')}<b>Inbox WhatsApp</b><span>Pilih chat di sebelah kiri. Chat berkode promo dan dari iklan CTWA otomatis ditandai oleh bot.</span><small>${icon('lock')}Hanya baca. Balas tetap dari HP / WhatsApp CS.</small></div>`;
      return;
    }
    const l = chat.lead;
    const wa = state.wa.find((w) => w.id === chat.wa_number_id);
    chatEl.innerHTML = `
      <header class="ib-head">
        <button class="btn sm ib-back" id="ibBack">${icon('back')}</button>
        <span class="ib-av ${l?.paid_at ? 'close' : chat.kode || chat.ad_name ? 'tag' : ''}">${esc(inisial(chat.nama || chat.phone))}</span>
        <div class="ib-who"><span class="ib-nm"><b>${esc(l?.nama || chat.nama || hp(chat.phone) || 'Tanpa nama')}</b>${l?.nama || chat.nama ? `<button class="ib-copy" data-salin="${esc(l?.nama || chat.nama)}" title="Salin nama" aria-label="Salin nama">${icon('copy')}</button>` : ''}${l ? `<button class="btn sm ib-edit" id="ibEdit" title="Ubah nama & nomor">${icon('edit')}</button>` : ''}</span>
          <small>${chat.phone ? `<a class="wa-link" href="https://wa.me/${esc(chat.phone)}" target="_blank" rel="noopener">${esc(hp(chat.phone))}</a><button class="ib-copy" data-salin="${esc(hp(chat.phone))}" title="Salin nomor" aria-label="Salin nomor">${icon('copy')}</button>` : 'nomor disamarkan WhatsApp'}</small></div>
        ${wa ? `<span class="ib-wa-badge" title="Masuk ke nomor CS ${esc(wa.label)} · ${esc(wa.phone || '')}">${icon('chat')}${esc(wa.label)}</span>` : ''}
      </header>
      <div class="ib-lead">
        ${mode !== 'leads' ? '' : l?.paid_at ? `<div class="ib-act ib-lunas-ok">${icon('check')}<span><b>Lunas${l.nilai ? ' · ' + rp(l.nilai) : ''}</b><small>${l.purchase_sent_at ? 'Purchase terkirim ke Meta' : dariMeta(l) ? 'belum terkirim ke Meta' : 'bukan dari iklan · tidak dikirim ke Meta'}</small></span>
            ${dariMeta(l) && !l.purchase_sent_at ? `<button class="btn sm primary" id="ibLunas">${icon('send')}Kirim ke Meta</button>` : ''}</div>`
          : `<div class="ib-act">
            <select class="mini" data-f="stage" aria-label="Tahap"><option value="" ${!l ? 'selected' : ''} disabled>Tahap –</option>${['A', 'B', 'C', 'D'].map((k) => `<option value="${k}" ${l?.stage === k ? 'selected' : ''}>${k} · ${esc(TAHAP[k])}</option>`).join('')}</select>
            <select class="mini" data-f="alasan" aria-label="Alasan"><option value="">Alasan –</option>${Object.entries(ALASAN).map(([k, v]) => `<option value="${k}" ${String(l?.alasan) === k ? 'selected' : ''}>${k} · ${esc(v)}</option>`).join('')}</select>
            <button class="btn green sm" id="ibLunas" title="${l && dariMeta(l) ? 'Tandai lunas & kirim Purchase ke Meta' : 'Tandai lunas (bukan dari iklan: tidak dikirim ke Meta)'}">${icon('check')}Lunas</button></div>`}
        ${(() => { const a = (chat.selesai ? `<button class="btn sm ib-selesai on" id="ibSelesai" title="Chat ini tidak dihitung menunggu balasan. Klik untuk membatalkan.">${icon('check')}Selesai</button>`
          : !chat.last_from_me ? `<button class="btn sm ib-selesai" id="ibSelesai" title="Pelanggan tidak perlu dibalas lagi">${icon('check')}Tandai selesai</button>` : '')
          + (['owner', 'admin'].includes(ctx.state.role) && !sebabAbaikan(chat) ? `<button class="btn sm ib-bukan" id="ibBukan" title="Teman, karyawan, kurir, supplier … tidak dihitung">${icon('eye')}Bukan pelanggan</button>` : '');
          return a ? `<div class="ib-act2">${a}</div>` : ''; })()}
      </div>
      ${infoHtml(l)}
      ${!l ? '<div id="ibSaran"></div>' : ''}
      <div class="ib-msgs" id="ibMsgs">
        ${adaLebih ? '<button class="btn sm ib-older" id="ibOlder">Pesan sebelumnya</button>' : ''}
        ${pesan.map((m, i) => {
          const hari = new Date(m.at).toDateString() !== (pesan[i - 1] ? new Date(pesan[i - 1].at).toDateString() : '');
          return `${hari ? `<div class="ib-day">${new Date(m.at).toLocaleDateString('id-ID', { weekday: 'long', day: 'numeric', month: 'long' })}</div>` : ''}
          <div class="ib-msg ${m.from_me ? 'me' : 'them'} ${sorot && sorot.id === m.id ? 'ib-sorot' : ''}" data-mid="${m.id}">
            ${sorot && sorot.id === m.id ? `<div class="ib-note sorot">${icon('alert')}Temuan Pantau${sorot.aturan ? ': ' + esc(sorot.aturan) : ''}</div>` : ''}
            ${m.ctwa ? `<div class="ib-note ctwa">Dari iklan CTWA${chat.ad_name ? ': ' + esc(chat.ad_name) : ''}</div>` : ''}
            ${alasan?.kj?.some((k) => k.mulai_msg === m.id) ? `<div class="ib-note pemicu-iklan">${icon('tag')}Pemicu: ${NAMA_JENIS[alasan.kj.find((k) => k.mulai_msg === m.id).jenis] || 'chat baru'}</div>` : ''}
            ${alasan?.kj?.some((k) => k.closing_msg === m.id) ? `<div class="ib-note pemicu-close">${icon('check')}Pemicu closing (format order)</div>` : ''}
            <div class="ib-bubble ${m.dihapus_at ? 'hapus' : ''} ${alasan?.kj?.some((k) => k.closing_msg === m.id) ? 'jadi-close' : ''}">${alasan?.kj?.some((k) => k.closing_msg === m.id) ? tandaiKata(isiPesan(m, chat.kode), cfg.order) : alasan?.kj?.some((k) => k.mulai_msg === m.id) ? tandaiKata(isiPesan(m, chat.kode), kataIklan(alasan.kj.find((k) => k.mulai_msg === m.id))) : isiPesan(m, chat.kode)}<span class="ib-time">${m.diedit_at ? 'diedit · ' : ''}${jam(m.at)}</span></div>
            ${m.dihapus_at ? `<div class="ib-note hapus">${icon('trash')}Dihapus ${m.from_me ? 'CS' : 'pelanggan'} ${jam(m.dihapus_at)} · isi tetap tersimpan</div>` : ''}
            ${m.teks_asli ? `<div class="ib-note edit" title="${esc(m.teks_asli)}">Sebelum diedit: ${esc(m.teks_asli.slice(0, 80))}${m.teks_asli.length > 80 ? '…' : ''}</div>` : ''}
            ${m.kode ? `<div class="ib-note kode">${icon('check')}Kode ${esc(m.kode)} terbaca bot · tercatat di Leads</div>` : ''}
          </div>`;
        }).join('') || '<div class="ib-day">Belum ada pesan tersimpan</div>'}
      </div>
      <footer class="ib-foot">${icon('lock')}Hanya baca · balas dari HP / WhatsApp CS. Isi chat disimpan ${esc(state.tenant.wa_simpan_hari || 60)} hari.</footer>`;
    const box = $('#ibMsgs', chatEl);
    if (sorot?.id && sorot.gulir) {
      const t = box.querySelector(`[data-mid="${sorot.id}"]`);
      if (t && sorot.cocok && sorot.cocok !== 'pesan dihapus') { const bb = t.querySelector('.ib-bubble'); if (bb && !bb.querySelector('mark.sorot-kata')) bb.innerHTML = bb.innerHTML.replace(/(<mark class="pemicu">)/g, '$1').replace(new RegExp(String(sorot.cocok).replace(/[.*+?^${}()|[\]\\]/g, '\\$&').replace(/\d(?=\d)/g, '$&[ .-]?'), 'i'), (x) => `<mark class="sorot-kata">${x}</mark>`); }
      if (t) { sorot.gulir = false; box.scrollTop = Math.max(0, t.offsetTop - box.clientHeight / 2 + t.offsetHeight / 2); t.classList.add('kedip'); setTimeout(() => t.classList.remove('kedip'), 2600); }
      else if (gulirBawah) box.scrollTop = box.scrollHeight;
    } else if (gulirBawah) box.scrollTop = box.scrollHeight;
    const bs = $('#ibSelesai', chatEl);
    if (bs) bs.onclick = async () => {
      const jadi = !chat.selesai; bs.disabled = true;
      try { await api.tandaiSelesai(chat.id, jadi); chat.selesai = jadi; const di = chats.find((x) => x.id === chat.id); if (di) di.selesai = jadi; drawChat(false); drawList();
        toast(jadi ? 'Ditandai selesai · tidak dihitung menunggu balasan' : 'Tanda selesai dibatalkan'); }
      catch (e) { bs.disabled = false; toast(/tandai_selesai|selesai/.test(e.message) ? 'Jalankan update-1.46.sql dulu' : e.message, 'err'); }
    };
    const bb = $('#ibBukan', chatEl);
    if (bb) bb.onclick = () => {
      const m = modal('Bukan pelanggan', `<form class="form" id="bpF">
        <p class="muted small"><b>${esc(chat.nama || hp(chat.phone) || 'Chat ini')}</b> masuk daftar <b>Abaikan</b>: tidak dihitung di Data Chat, closing rate, waktu balas, dan notifikasi belum dibalas. Bisa dihapus lagi di Pengaturan › Pantau &amp; Closing.</p>
        <label>Keterangan<input name="lbl" maxlength="40" placeholder="mis. Karyawan, Teman, Kurir JNE" value="${esc(chat.nama || '')}"></label>
        <div class="btn-row"><button type="button" class="btn" data-close>Batal</button><button class="btn primary">Abaikan</button></div></form>`);
      const f = m.el.querySelector('#bpF');
      f.onsubmit = async (e) => {
        e.preventDefault();
        try {
          const cfgBaru = await api.abaikanChat(chat.id, f.lbl.value.trim());
          if (cfgBaru) { ctx.state.tenant.closing_cfg = cfgBaru; CFG_ABAIKAN = cfgBaru; }
          chat.selesai = true; chat.kj = []; const di = chats.find((x) => x.id === chat.id); if (di) Object.assign(di, { selesai: true, kj: [] });
          m.close(); drawChat(false); drawList(); toast('Diabaikan · tidak dihitung lagi');
        } catch (err) { toast(/abaikan_chat/.test(err.message) ? 'Jalankan update-1.48.sql dulu' : err.message, 'err'); }
      };
    };
    $$('[data-salin]', chatEl).forEach((b) => (b.onclick = (e) => { e.preventDefault(); e.stopPropagation(); copyText(b.dataset.salin); }));
    const ib = $('#ibInfo', chatEl);
    if (ib) ib.onclick = () => {
      infoBuka = !infoBuka; ib.setAttribute('aria-expanded', infoBuka);
      ib.nextElementSibling.hidden = !infoBuka; ib.querySelector('.ib-panah').classList.toggle('naik', infoBuka);
    };
    box.addEventListener('pointerdown', () => { if (infoBuka && ib) ib.click(); });
    $('#ibBack', chatEl).onclick = () => { bukaId = null; $('#ib', el).classList.remove('lihat-chat'); chat = null; drawList(); drawChat(); };
    const older = $('#ibOlder', chatEl);
    if (older) older.onclick = async () => {
      const lama = await api.inboxMessages(chat.id, pesan[0]?.at);
      adaLebih = lama.length >= 30; pesan = lama.concat(pesan);
      const h = box.scrollHeight; drawChat(false); const b2 = $('#ibMsgs', chatEl); b2.scrollTop = b2.scrollHeight - h;
    };
    // chat tanpa lead → dibuatkan lead saat CS memilih tahap/alasan atau menekan Lunas
    const pastiLead = async () => {
      if (chat.lead) return chat.lead;
      const nl = await api.leadDariChat(chat.id);
      chat.lead = nl; chat.lead_id = nl.id; const di = chats.find((x) => x.id === chat.id); if (di) { di.lead = nl; di.lead_id = nl.id; }
      return nl;
    };
    $$('select[data-f]', chatEl).forEach((s) => (s.onchange = async () => {
      const patch = { [s.dataset.f]: s.value === '' ? null : s.dataset.f === 'alasan' ? Number(s.value) : s.value };
      try { const ld = await pastiLead(); await api.updateLead(ld.id, patch); Object.assign(ld, patch); toast('Tersimpan'); drawList(); drawChat(false); }
      catch (e) { toast(/lead_dari_chat/.test(e.message) ? 'Jalankan update-1.49.sql dulu' : e.message, 'err'); }
    }));
    if (!l) saran();
    const ed = $('#ibEdit', chatEl);
    if (ed && l) ed.onclick = () => openPelanggan(l, () => { drawChat(false); drawList(); });
    const lunas = $('#ibLunas', chatEl);
    if (lunas) lunas.onclick = async () => {
      lunas.disabled = true;
      try { const ld = await pastiLead(); openPaidModal({ ...ld, nama: ld.nama || chat.nama, phone: ld.phone || chat.phone }, [], () => buka(chat.id, true)); }
      catch (e) { toast(/lead_dari_chat/.test(e.message) ? 'Jalankan update-1.49.sql dulu' : e.message, 'err'); }
      finally { lunas.disabled = false; }
    };
  };
  // ---------- saran: chat tanpa kode ↔ klik tombol WA beberapa menit sebelumnya ----------
  const saran = async () => {
    const box = $('#ibSaran', chatEl);
    const c0 = chat;
    const pertama = pesan.find((m) => !m.from_me) || pesan[0];
    if (!box || !pertama) return;
    const t0 = Date.parse(pertama.at);
    try {
      const [ks, ls] = await Promise.all([
        api.clicks(tid, new Date(t0 - 30 * 60e3).toISOString(), new Date(t0 + 2 * 60e3).toISOString()),
        api.leads(tid, new Date(t0 - 864e5).toISOString(), new Date(t0 + 864e5).toISOString()),
      ]);
      if (chat !== c0 || !box.isConnected) return;
      const terpakai = new Set(ls.map((x) => x.click_id).filter(Boolean));
      const cocok = ks.filter((k) => !terpakai.has(k.id) && (!chat.wa_number_id || !k.wa_number_id || k.wa_number_id === chat.wa_number_id))
        .sort((a, b) => Math.abs(t0 - Date.parse(a.created_at)) - Math.abs(t0 - Date.parse(b.created_at))).slice(0, 3);
      if (!cocok.length) { box.innerHTML = ''; return; }
      box.innerHTML = `<div class="ib-saran"><b>${icon('click')}Kemungkinan dari klik tombol WA</b>
        <span class="muted small">Chat ini tanpa kode. Ada klik ke nomor ini tak lama sebelum chat masuk, mungkin pelanggan menghapus kodenya.</span>
        ${cocok.map((k) => { const m = Math.round((t0 - Date.parse(k.created_at)) / 60e3); return `<div class="ib-sr"><span><code>${esc(k.kode)}</code> · ${m >= 0 ? `${m} menit sebelum chat` : 'bersamaan'} · ${esc(k.ad_name || k.utm_content || (k.fbc ? 'dari iklan' : 'organik'))}</span>
          <button class="btn sm primary" data-k="${k.id}">Hubungkan</button></div>`; }).join('')}</div>`;
      $$('[data-k]', box).forEach((b) => (b.onclick = async () => {
        b.disabled = true;
        try {
          const leadId = await api.hubungkanChatKlik(chat.id, b.dataset.k);
          api.sendLead(leadId).catch(() => {});
          toast('Terhubung · lead tercatat & event Lead dikirim ke Meta');
          await buka(chat.id, true); muat();
        } catch (e) { toast(e.message, 'err'); b.disabled = false; }
      }));
    } catch { /* abaikan */ }
  };

  // ---------- filter campaign › ad set › iklan ----------
  let insRows = null;
  const idIklan = () => {
    if (!insRows || !(selIk.c || selIk.a || selIk.d)) return null;
    return [...new Set(insRows.filter((r) => lolosIklan(r._m, selIk)).map((r) => r.ad_id))];
  };
  const drawFilterIklan = async () => {
    const box = $('#ibIklan', el);
    if (!insRows) {
      const now = new Date();
      const ins = await api.insights(tid, ymdLocal(new Date(now - 90 * 864e5)), ymdLocal(now)).catch(() => []);
      const peta = petaIklan(ins);
      insRows = ins.map((r) => ({ ad_id: r.ad_id, _m: peta(r) }));
    }
    const ops = opsiIklan(insRows.map((r) => r._m), selIk);
    box.innerHTML = insRows.length ? `${ops.html}${selIk.c || selIk.a || selIk.d ? '<button class="btn sm" id="ibIkReset">Hapus filter iklan</button>' : ''}`
      : '<p class="muted small">Belum ada data iklan. Sinkron Meta dulu.</p>';
    box.onchange = (e) => {
      const sl = e.target.closest('select[data-f]'); if (!sl) return;
      selIk[sl.dataset.f] = sl.value;
      if (sl.dataset.f === 'c') { selIk.a = ''; selIk.d = ''; }
      if (sl.dataset.f === 'a') selIk.d = '';
      tandaiFik(); drawFilterIklan(); muat();
    };
    const rs = $('#ibIkReset', box);
    if (rs) rs.onclick = () => { selIk = { c: '', a: '', d: '' }; tandaiFik(); drawFilterIklan(); muat(); };
  };
  const tandaiFik = () => { const b = $('#ibFik', el); const on = !!(selIk.c || selIk.a || selIk.d); b.classList.toggle('aktif', on); b.innerHTML = `${icon('funnel')}Iklan${on ? ' •' : ''}`; };

  const buka = async (id, segar = false) => {
    bukaId = id;
    $('#ib', el).classList.add('lihat-chat');
    $$('.ib-row', rowsEl).forEach((b) => b.classList.toggle('on', b.dataset.id === id));
    if (!segar) chatEl.innerHTML = '<div class="loading">Memuat chat…</div>';
    try {
      const [c, m, a, tl] = await Promise.all([api.inboxChat(id), api.inboxMessages(id), api.alasanChat(id).catch(() => null), api.teleponChat(id).catch(() => [])]);
      telepon = tl || [];
      if (bukaId !== id) return;
      if (chat?.id !== id) infoBuka = false;
      chat = c; pesan = m; adaLebih = m.length >= 30; alasan = a;
      if (sorot && sorot.chat !== id) sorot = null;
      if (sorot && !segar) {
        // muat pesan lebih lama sampai pesan temuan ikut tampil (maks. 15 halaman)
        const ketemu = () => pesan.find((x) => (sorot.msg && x.id === sorot.msg)) || (!sorot.msg && sorot.at ? pesan.find((x) => Math.abs(Date.parse(x.at) - Date.parse(sorot.at)) < 2000) : null);
        for (let n = 0; !ketemu() && adaLebih && n < 15 && pesan.length && Date.parse(pesan[0].at) > Date.parse(sorot.at || 0) - 1; n++) {
          const lama = await api.inboxMessages(id, pesan[0].at); adaLebih = lama.length >= 30; pesan = lama.concat(pesan);
          if (bukaId !== id) return;
        }
        const t = ketemu();
        if (t) { sorot.id = t.id; sorot.gulir = true; } else { toast('Pesan temuan tidak ditemukan di chat (mungkin sudah lewat masa simpan)', 'warn'); sorot = null; }
      }
      const i = chats.findIndex((x) => x.id === id);
      if (i >= 0 && c) chats[i] = c;
      drawChat();
    } catch (e) { chatEl.innerHTML = `<div class="note bad" style="margin:16px"><div>${esc(e.message)}</div></div>`; }
  };

  rowsEl.onclick = (e) => { const b = e.target.closest('.ib-row'); if (b) buka(b.dataset.id); };
  let tunda = 0;
  $('#ibCari', el).oninput = (e) => { fCari = e.target.value; clearTimeout(tunda); tunda = setTimeout(() => muat(), 300); };
  $('#ibTgl', el).onchange = (e) => { fTgl = e.target.value; $('#ibTglPilih', el).hidden = fTgl !== 'pilih'; $('#ibBasis', el).hidden = !fTgl; if (fTgl !== 'pilih' || fDari || fSampai) muat(); };
  $('#ibBasis', el).onclick = (e) => { const b = e.target.closest('[data-b]'); if (!b) return; fBasis = b.dataset.b; $$('#ibBasis button', el).forEach((x) => x.classList.toggle('on', x === b)); muat(); };
  $('#ibDari', el).onchange = (e) => { fDari = e.target.value; muat(); };
  $('#ibSampai', el).onchange = (e) => { fSampai = e.target.value; muat(); };
  const waSel = $('#ibWa', el);
  if (waSel) waSel.onchange = () => { fWa = waSel.value; muat(); };
  $('#ibMode', el).onclick = (e) => {
    const b = e.target.closest('[data-m]'); if (!b || b.dataset.m === mode) return;
    mode = b.dataset.m; fTanda = '';
    try { localStorage.setItem('ld_ib_mode', mode); } catch { /* abaikan */ }
    render(el, ctx);
  };
  $('#ibFik', el).onclick = () => { bukaFilter = !bukaFilter; $('#ibIklan', el).hidden = !bukaFilter; if (bukaFilter) drawFilterIklan(); };
  if (bukaFilter || selIk.c || selIk.a || selIk.d) { bukaFilter = true; $('#ibIklan', el).hidden = false; await drawFilterIklan(); }
  $('#ibTanda', el).onclick = (e) => {
    const b = e.target.closest('[data-t]'); if (!b) return;
    fTanda = b.dataset.t; $$('#ibTanda .chip', el).forEach((x) => x.classList.toggle('on', x === b)); muat();
  };

  try { const dari = sessionStorage.getItem('ib_buka'); if (dari) { sessionStorage.removeItem('ib_buka'); bukaId = dari; } const s = sessionStorage.getItem('ib_sorot'); if (s) { sessionStorage.removeItem('ib_sorot'); sorot = JSON.parse(s); } } catch { /* abaikan */ }
  drawChat();
  await muat();
  if (bukaId) buka(bukaId);

  // segarkan tiap 15 detik: daftar chat (halaman pertama) + chat yang terbuka
  timer = setInterval(async () => {
    if (!el.isConnected) return clearInterval(timer);
    if (document.hidden || memuat) return;
    if (rowsEl.scrollTop < 40 && chats.length <= 20) await muat();
    if (chat) {
      const m = await api.inboxMessages(chat.id).catch(() => null);
      if (m && m.length && m[m.length - 1].id !== pesan[pesan.length - 1]?.id) {
        const box = $('#ibMsgs', chatEl);
        const diBawah = !box || box.scrollHeight - box.scrollTop - box.clientHeight < 80;
        const c = await api.inboxChat(chat.id).catch(() => chat);
        chat = c || chat; pesan = m; adaLebih = m.length >= 30; alasan = await api.alasanChat(chat.id).catch(() => alasan);
        if (!document.activeElement?.closest?.('#ibChat select')) drawChat(diBawah);
      }
    }
  }, 15000);
}
