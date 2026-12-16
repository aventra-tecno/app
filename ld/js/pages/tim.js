// Aventra Leads · Tim & Akses (v1.7.0 · v1.24.0 akses per cabang)
import { api } from '../api.js';
import { esc, icon, modal, toast, $, $$ } from '../ui.js';
import { MENU_LIST } from '../app.js';

const PERAN = {
  owner: { label: 'Owner', desc: 'Semua akses' },
  admin: { label: 'Admin', desc: 'Bisa ubah pengaturan, token & tim' },
  cs: { label: 'CS', desc: 'Catat chat, tahap & closing' },
};
const JABATAN = ['CS', 'CS Surabaya', 'CS Malang', 'Admin Iklan', 'Marketing', 'Supervisor', 'Kepala Cabang'];
const APP_URL = 'https://app.aventra.id/app/ld/';
// kata sandi acak mudah dibaca (tanpa huruf/angka yang mirip)
const buatSandi = () => { const h = 'abcdefghjkmnpqrstuvwxyz', a = '23456789'; const r = (s) => s[crypto.getRandomValues(new Uint32Array(1))[0] % s.length];
  return Array.from({ length: 4 }, () => r(h)).join('') + Array.from({ length: 4 }, () => r(a)).join(''); };

export async function render(el, ctx) {
  const { state } = ctx;
  const tid = state.tenant.id;
  const list = await api.members(tid);
  const waLabel = Object.fromEntries(state.wa.map((w) => [w.id, w.label]));
  const menuLabel = Object.fromEntries(MENU_LIST.map((m) => [m.id, m.label]));
  const aktif = list.filter((m) => m.status === 'aktif'), undang = list.filter((m) => m.status !== 'aktif');

  const card = (m) => {
    const owner = m.role === 'owner';
    const menus = owner || !Array.isArray(m.menus)
      ? `<span class="mchip all">Semua menu${m.role === 'cs' ? ' (kecuali Pengaturan & Tim)' : ''}</span>`
      : m.menus.length ? m.menus.map((k) => `<span class="mchip">${esc(menuLabel[k] || k)}</span>`).join('') : '<span class="mchip none">Belum ada menu</span>';
    return `<div class="person ${m.status === 'aktif' ? '' : 'pending'}">
      <div class="person-top">
        <span class="avatar lg">${esc((m.nama || m.email || '?').trim()[0].toUpperCase())}</span>
        <div class="grow"><b>${esc(m.nama || m.email)}</b><small>${esc(m.jabatan || PERAN[m.role]?.label || m.role)}</small><small>${esc(m.email)}</small></div>
        <span class="badge ${owner ? 'ok' : m.role === 'admin' ? 'info' : ''}">${PERAN[m.role]?.label || m.role}</span>
      </div>
      ${m.status !== 'aktif' ? '<div class="note warn small"><div>Menunggu orang ini membuat akun dengan email di atas.</div></div>' : ''}
      <div class="mchips">${menus}</div>
      ${state.wa.length > 1 ? `<div class="mchips"><span class="mchip-lbl">${icon('store')}Cabang</span>${m.role !== 'cs' || !Array.isArray(m.wa_ids) ? '<span class="mchip all">Semua nomor WA</span>' : m.wa_ids.map((w) => `<span class="mchip cab">${esc(waLabel[w] || '?')}</span>`).join('')}</div>` : ''}
      <div class="person-act">
        <button class="btn sm" data-edit="${esc(m.user_id || m.undangan_id)}">${icon('edit')}${owner ? 'Ubah nama' : 'Ubah akses'}</button>
        ${owner || m.status !== 'aktif' || m.user_id === state.user?.id ? '' : `<button class="btn sm" data-sandi="${esc(m.user_id)}">${icon('lock')}Kata sandi</button>`}
        ${owner ? '' : `<button class="btn sm danger-ghost" data-del="${esc(m.user_id || m.undangan_id)}">${icon('trash')}${m.status === 'aktif' ? 'Keluarkan' : 'Batalkan'}</button>`}
      </div>
    </div>`;
  };

  el.innerHTML = `
  <div class="toolbar">
    <div class="grow"><b class="h-count">${aktif.length} orang aktif</b>${undang.length ? ` <span class="muted">· ${undang.length} undangan</span>` : ''}</div>
    <button class="btn primary" id="add">${icon('plus')}Tambah orang</button>
  </div>
  <div class="people">${list.map(card).join('') || '<div class="card empty">Belum ada anggota</div>'}</div>
  <div class="card help mt">
    <h3>Cara kerja</h3>
    <ol>
      <li>Tambah orang dengan email, jabatan, dan menu yang boleh ia buka.</li>
      <li>Isi <b>kata sandi awal</b> → akunnya langsung dibuat. Kirim info login (email + kata sandi) lewat tombol WhatsApp yang muncul. Ia bisa mengganti kata sandi sendiri di menu akun.</li>
      <li>Kalau kata sandi dikosongkan, ia daftar sendiri di <b>${APP_URL}</b> → <b>Buat akun baru</b> memakai email yang sama.</li>
      <li>Lupa kata sandi? Owner/admin bisa membuat yang baru lewat tombol <b>Kata sandi</b> (khusus akun yang dibuat dari sini).</li>
      <li><b>CS</b> tidak bisa membuka Pengaturan & Tim walau dicentang. Menu lain bisa dipilih bebas.</li>
      <li><b>Cabang</b>: CS bisa dibatasi hanya melihat chat, leads, dan klik dari nomor WA cabangnya. Owner & admin selalu melihat semua cabang.</li>
    </ol>
  </div>`;

  // kalau yang diubah akun sendiri, perbarui nama di pojok kiri bawah
  const afterSelf = async (m) => {
    if (!m || m.email !== state.user?.email) return;
    const me = await api.myMember(tid);
    Object.assign(state, { nama: me.nama, jabatan: me.jabatan });
    document.querySelector('#meBtn b').textContent = me.nama || 'Tanpa nama';
  };
  const byId = (id) => list.find((m) => (m.user_id || m.undangan_id) === id);
  $('#add', el).onclick = () => form(null);
  $$('[data-edit]', el).forEach((b) => (b.onclick = () => form(byId(b.dataset.edit))));
  $$('[data-sandi]', el).forEach((b) => (b.onclick = () => resetSandi(byId(b.dataset.sandi))));
  $$('[data-del]', el).forEach((b) => (b.onclick = async () => {
    const m = byId(b.dataset.del);
    if (!confirm(m.status === 'aktif' ? `Keluarkan ${m.email} dari bisnis ini?` : `Batalkan undangan ${m.email}?`)) return;
    try {
      if (m.status === 'aktif') await api.removeMember(tid, m.user_id); else await api.removeInvite(m.undangan_id);
      toast('Selesai'); render(el, ctx);
    } catch (e) { toast(e.message, 'err'); }
  }));

  function form(m) {
    const edit = !!m;
    const cur = m || { role: 'cs', jabatan: '', menus: ['leads', 'klik'] };
    const semua = !Array.isArray(cur.menus);
    const isOwner = cur.role === 'owner';
    const md = modal(isOwner ? 'Ubah nama owner' : edit ? 'Ubah akses' : 'Tambah orang', `
    <form class="form" id="tf">
      <label>Nama<input name="nama" required value="${esc(cur.nama || '')}" placeholder="mis. Rina"></label>
      <label>Email<input name="email" type="email" required value="${esc(cur.email || '')}" ${edit ? 'disabled' : ''} placeholder="cs.surabaya@gmail.com"></label>
      ${edit ? '' : `<label>Kata sandi awal<span class="pw-row"><input name="sandi" minlength="8" maxlength="72" autocomplete="new-password" value="${buatSandi()}"><button type="button" class="btn sm" id="pwAcak" title="Buat ulang">${icon('sync')}</button></span></label>
      <small class="muted">Akun langsung dibuat, tidak perlu daftar sendiri. Ia bisa mengganti kata sandi kapan saja di menu akun. Kosongkan bila ia ingin daftar sendiri.</small>`}
      <label>Jabatan<input name="jabatan" list="jbList" value="${esc(cur.jabatan || '')}" placeholder="mis. CS Surabaya"></label>
      <datalist id="jbList">${JABATAN.map((j) => `<option value="${j}">`).join('')}</datalist>
      ${isOwner ? '<p class="muted small">Owner selalu punya semua akses.</p><button class="btn primary block">Simpan</button></form>' : `
      <div class="field-lbl">Peran</div>
      <div class="role-pick">
        ${['cs', 'admin'].map((r) => `<label class="role-opt"><input type="radio" name="role" value="${r}" ${cur.role === r ? 'checked' : ''}>
          <span><b>${PERAN[r].label}</b><small>${PERAN[r].desc}</small></span></label>`).join('')}
      </div>
      <div class="field-lbl">Menu yang bisa dilihat</div>
      <label class="check"><input type="checkbox" name="semua" ${semua ? 'checked' : ''}> Semua menu</label>
      <div class="menu-grid" id="mg">
        ${MENU_LIST.map((x) => `<label class="menu-opt" data-admin="${x.admin}"><input type="checkbox" value="${x.id}" ${semua || cur.menus.includes(x.id) ? 'checked' : ''}><span>${x.label}</span>${x.admin ? '<small>khusus admin</small>' : ''}</label>`).join('')}
      </div>
      ${state.wa.length > 1 ? `<div id="cabBox">
        <div class="field-lbl">Cabang (nomor WA) yang bisa dilihat</div>
        <label class="check"><input type="checkbox" name="semuaCab" ${!Array.isArray(cur.wa_ids) ? 'checked' : ''}> Semua cabang</label>
        <div class="menu-grid" id="cg">${state.wa.map((w) => `<label class="menu-opt cab-opt"><input type="checkbox" value="${w.id}" ${!Array.isArray(cur.wa_ids) || cur.wa_ids.includes(w.id) ? 'checked' : ''}><span>${esc(w.label)}</span><small>${esc(w.phone)}</small></label>`).join('')}</div>
        <p class="muted small" id="cabAdm" hidden>Admin selalu melihat semua cabang.</p>
      </div>` : ''}
      <button class="btn primary block">${edit ? 'Simpan' : 'Tambah'}</button>
    </form>`}`);
    const f = md.el.querySelector('#tf');
    const acak = md.el.querySelector('#pwAcak'); if (acak) acak.onclick = () => { f.sandi.value = buatSandi(); };
    if (!isOwner) { f.onchange = () => sync(); setTimeout(() => sync()); }
    const sync = () => {
      const cs = f.role.value === 'cs', all = f.semua.checked;
      if (f.semuaCab) {
        md.el.querySelectorAll('.cab-opt input').forEach((c) => { c.disabled = !cs || f.semuaCab.checked; if (f.semuaCab.checked) c.checked = true; });
        f.semuaCab.disabled = !cs; md.el.querySelector('#cabAdm').hidden = cs;
      }
      md.el.querySelectorAll('.menu-opt:not(.cab-opt)').forEach((o) => {
        const lock = all || (cs && o.dataset.admin === 'true');
        const c = o.querySelector('input');
        c.disabled = lock; o.classList.toggle('off', cs && o.dataset.admin === 'true');
        if (all) c.checked = !(cs && o.dataset.admin === 'true');
        if (cs && o.dataset.admin === 'true') c.checked = false;
      });
    };
    f.onsubmit = async (e) => {
      e.preventDefault();
      const nama = f.nama.value.trim();
      if (isOwner) {
        try { await api.updateMember(tid, m.user_id, nama, 'admin', f.jabatan.value.trim(), null); md.close(); afterSelf(m); render(el, ctx); } catch (err) { toast(err.message, 'err'); }
        return;
      }
      const role = f.role.value, jabatan = f.jabatan.value.trim();
      const menus = f.semua.checked ? null : [...md.el.querySelectorAll('.menu-opt:not(.cab-opt) input:checked')].map((c) => c.value);
      const cab = !f.semuaCab || f.semuaCab.checked || role !== 'cs' ? [] : [...md.el.querySelectorAll('.cab-opt input:checked')].map((c) => c.value);
      if (f.semuaCab && !f.semuaCab.checked && role === 'cs' && !cab.length) return toast('Pilih minimal satu cabang', 'err');
      if (menus && !menus.length) return toast('Pilih minimal satu menu', 'err');
      try {
        let akun = null;
        if (!edit) {
          const email = f.email.value.trim(), sandi = f.sandi.value.trim();
          if (sandi) {
            if (sandi.length < 8) return toast('Kata sandi minimal 8 karakter', 'err');
            akun = await api.timAkun({ aksi: 'buat', tenant_id: tid, email, password: sandi });
            akun = { ...akun, email, sandi, nama };
          }
          const r = await api.addMember(tid, email, nama, role, jabatan, menus);
          if (!akun) toast(r === 'diundang' ? 'Undangan dibuat. Minta ia membuat akun dengan email itu.' : 'Ditambahkan');
        } else if (m.status === 'aktif') await api.updateMember(tid, m.user_id, nama, role, jabatan, menus);
        else await api.updateInvite(m.undangan_id, nama, role, jabatan, menus);
        if (f.semuaCab) {
          const email = (m?.email || f.email.value.trim()).toLowerCase();
          const x = (await api.members(tid)).find((y) => (y.email || '').toLowerCase() === email);
          if (x?.user_id && x.role === 'cs') await api.aturCabang(tid, x.user_id, cab);
          else if (x?.undangan_id) await api.aturCabangUndangan(tid, x.undangan_id, cab);
        }
        md.close(); afterSelf(m); render(el, ctx);
        if (akun) infoLogin(akun);
      } catch (err) { toast(err.message, 'err'); }
    };
  }
  // info login untuk dikirim ke anggota baru
  function infoLogin(a) {
    if (a.status === 'sudah_ada') {
      modal('Sudah punya akun', `<p><b>${esc(a.email)}</b> sudah punya akun Aventra Leads, jadi kata sandinya <b>tidak diubah</b>. Ia cukup masuk dengan kata sandinya sendiri — bisnis ini langsung muncul di akunnya.</p>
        <p class="muted small">Lupa kata sandi? Ia bisa memakai "Lupa kata sandi" di halaman login.</p>`);
      return;
    }
    const teks = `Halo ${a.nama || ''}, kamu sudah ditambahkan ke ${state.tenant.nama} di Aventra Leads.

Buka: ${APP_URL}
Email: ${a.email}
Kata sandi: ${a.sandi}

Setelah masuk, kata sandi bisa diganti di menu akun (klik nama di pojok).`;
    const md = modal('Akun dibuat', `<p>Kirim info login ini ke <b>${esc(a.nama || a.email)}</b>:</p>
      <pre class="info-login">${esc(teks)}</pre>
      <div class="btn-row"><button class="btn" id="ilSalin">${icon('copy')}Salin</button><a class="btn green" target="_blank" rel="noopener" href="https://wa.me/?text=${encodeURIComponent(teks)}">${icon('chat')}Kirim via WhatsApp</a></div>
      <p class="muted small">Kata sandi ini tidak disimpan di aplikasi dan tidak bisa dilihat lagi setelah jendela ini ditutup.</p>`);
    md.el.querySelector('#ilSalin').onclick = async () => { try { await navigator.clipboard.writeText(teks); toast('Disalin'); } catch { toast('Gagal menyalin', 'err'); } };
  }
  // atur ulang kata sandi anggota (akun yang dibuat dari bisnis ini)
  function resetSandi(m) {
    const md = modal('Atur ulang kata sandi', `<form class="form" id="rsF">
      <p class="muted small">Untuk <b>${esc(m.nama || m.email)}</b>. Hanya bisa untuk akun yang dibuat dari Tim & Akses bisnis ini.</p>
      <label>Kata sandi baru<span class="pw-row"><input name="sandi" minlength="8" maxlength="72" required value="${buatSandi()}"><button type="button" class="btn sm" id="rsAcak">${icon('sync')}</button></span></label>
      <button class="btn primary block">Simpan kata sandi</button></form>`);
    const f = md.el.querySelector('#rsF');
    md.el.querySelector('#rsAcak').onclick = () => { f.sandi.value = buatSandi(); };
    f.onsubmit = async (e) => {
      e.preventDefault();
      try { await api.timAkun({ aksi: 'reset', tenant_id: tid, user_id: m.user_id, password: f.sandi.value.trim() }); md.close(); infoLogin({ status: 'dibuat', email: m.email, sandi: f.sandi.value.trim(), nama: m.nama }); }
      catch (err) { toast(err.message, 'err'); }
    };
  }
}
