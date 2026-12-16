// Aventra Leads · halaman login sederhana (v1.30.0): masuk, daftar, lupa password, password baru — tanpa animasi latar
import { tombolInstall, pasangInstall } from './pwa.js';
import { api } from './api.js';
import { esc, icon, toast } from './ui.js';
import { lacak } from './pixel.js';

const logo = `<img class="lg-logo" src="img/logo-lockup.png" alt="Aventra" onerror="this.outerHTML='<b class=&quot;lg-logo brand-text&quot;>aventra</b>'">`;
export const stopLogin = () => {};
// penanda langkah pendaftaran: 1 Akun → 2 Paket → 3 Bayar
export const langkah = (n) => `<ol class="lg-langkah">${['Akun', 'Pilih paket', 'Bayar'].map((l, i) => `<li class="${i + 1 < n ? 'ok' : i + 1 === n ? 'on' : ''}"><b>${i + 1 < n ? '✓' : i + 1}</b>${l}</li>`).join('')}</ol>`;   // dipertahankan untuk app.js (dulu menghentikan animasi)

const field = (ic, name, type, ph, extra = '') => `
  <label class="fi"><span class="fi-ic">${icon(ic)}</span>
    <input name="${name}" type="${type}" placeholder="${ph}" ${extra}>
    ${type === 'password' ? `<button type="button" class="fi-eye" tabindex="-1" aria-label="Lihat password">${icon('eye')}</button>` : ''}
  </label>`;
const pesanError = (m) => ({
  'Invalid login credentials': 'Email atau password salah',
  'Email not confirmed': 'Email belum dikonfirmasi. Cek kotak masuk (juga folder Spam).',
  'User already registered': 'Email ini sudah terdaftar. Silakan masuk atau pakai Lupa password.',
}[m] || (/rate limit/i.test(m) ? 'Terlalu sering. Tunggu beberapa menit lalu coba lagi.' : m));

export function showLogin(root, onDone, mode = 'masuk') {
  root.innerHTML = `<div class="login-pg">
    <aside class="lg-side" aria-hidden="true">
      <img class="lg-side-logo" src="img/logo-full-light.png" alt="" onerror="this.remove()">
      <div class="lg-side-isi">
        <span class="lg-chip">Leads · WhatsApp · Meta</span>
        <h2>Setiap chat jelas asalnya,<br>setiap closing jelas hasilnya.</h2>
        <ul class="lg-poin">
          <li><i>${icon('chat')}</i><span><b>Inbox WA terpantau</b>Chat iklan, organik & pelanggan lama terpisah otomatis</span></li>
          <li><i>${icon('chart')}</i><span><b>Data Chat harian</b>Chat masuk, closing & orderan per cabang</span></li>
          <li><i>${icon('check')}</i><span><b>Purchase ke Meta</b>Iklan belajar dari pelanggan yang benar-benar bayar</span></li>
        </ul>
      </div>
      <small>aventra · PT. Klinhome Indonesia</small>
    </aside>
    <main class="lg-main"><div class="lg-box"><form class="lg-form" id="lf" novalidate></form>
      <p class="lg-aman">${icon('lock')}Koneksi aman · data bisnis Anda privat</p>
      ${tombolInstall('lg-install')}
      <p class="lg-foot">aventra · PT. Klinhome Indonesia</p></div></main></div>`;
  pasangInstall(root);
  const f = root.querySelector('#lf');
  const head = (t, s) => `<div class="lg-brand">${logo}<h1>${t}</h1><p>${s}</p></div>`;
  const sibuk = (b, teks) => { b.disabled = !!teks; if (teks) { b.dataset.asli = b.textContent; b.textContent = teks; } else b.textContent = b.dataset.asli; };

  function draw(m) {
    if (m === 'masuk' || m === 'daftar') {
      const daftar = m === 'daftar';
      f.innerHTML = `${daftar ? langkah(1) : ''}${head(daftar ? 'Buat akun' : 'Masuk', daftar ? 'Isi data di bawah, lalu pilih paket & bayar' : 'Masuk ke Aventra Leads')}
        ${daftar ? field('store', 'bisnis', 'text', 'Nama bisnis (mis. Kilau Clean)', `required maxlength="60" autocomplete="organization" value="${esc(localStorage.getItem('ld_nama_bisnis') || '')}"`) : ''}
        ${field('mail', 'email', 'email', 'Email', 'required autocomplete="email"')}
        ${field('lock', 'password', 'password', daftar ? 'Password (min. 6 karakter)' : 'Password', `required minlength="6" autocomplete="${daftar ? 'new-password' : 'current-password'}"`)}
        ${daftar ? '' : '<div class="lg-row"><a href="#" id="lupa">Lupa password?</a></div>'}
        <button class="btn primary lg-btn" id="kirim">${daftar ? 'Lanjut pilih paket' : 'Masuk'}</button>
        <div class="lg-or"><span>atau</span></div>
        <button type="button" class="btn lg-btn ghost2" id="swap">${daftar ? 'Sudah punya akun? Masuk' : 'Buat akun baru'}</button>`;
      f.querySelector('#swap').onclick = () => draw(daftar ? 'masuk' : 'daftar');
      const l = f.querySelector('#lupa'); if (l) l.onclick = (e) => { e.preventDefault(); draw('lupa'); };
      f.onsubmit = async (e) => {
        e.preventDefault(); if (!f.reportValidity()) return;
        const b = f.querySelector('#kirim'); sibuk(b, daftar ? 'Mendaftar…' : 'Masuk…');
        try {
          if (daftar) {
            try { localStorage.setItem('ld_nama_bisnis', f.bisnis.value.trim()); } catch { /* abaikan */ }
            const r = await api.signUp(f.email.value.trim(), f.password.value);
            lacak('daftar', 'CompleteRegistration', { content_name: 'Akun Aventra Leads' }, r?.user?.id ? 'daftar_' + r.user.id : undefined);
            if (r?.session) return onDone();                    // konfirmasi email dimatikan: langsung masuk
            const em = f.email.value.trim();
            f.innerHTML = `${head('Cek email Anda', 'Satu langkah lagi')}
              <div class="lg-info">Link aktivasi sudah dikirim ke <b>${esc(em)}</b>. Buka link itu, lalu masuk — Anda langsung diarahkan ke pilihan paket & pembayaran. Tidak ada? Cek folder Spam.</div>
              <button type="button" class="btn primary lg-btn" id="ke">Ke halaman masuk</button>`;
            f.querySelector('#ke').onclick = () => draw('masuk');
          } else { await api.signIn(f.email.value.trim(), f.password.value); onDone(); }
        } catch (err) { toast(pesanError(err.message), 'err'); sibuk(b); }
      };
    } else if (m === 'lupa') {
      f.innerHTML = `${head('Lupa password?', 'Kami kirim link untuk membuat password baru')}
        ${field('mail', 'email', 'email', 'Email terdaftar', 'required autocomplete="email"')}
        <button class="btn primary lg-btn" id="kirim">Kirim link reset</button>
        <button type="button" class="btn lg-btn ghost2" id="back">Kembali ke halaman masuk</button>`;
      f.querySelector('#back').onclick = () => draw('masuk');
      f.onsubmit = async (e) => {
        e.preventDefault(); if (!f.reportValidity()) return;
        const b = f.querySelector('#kirim'); sibuk(b, 'Mengirim…');
        const em = f.email.value.trim();
        try {
          await api.resetPassword(em);
          f.innerHTML = `${head('Cek email Anda', 'Link reset sudah dikirim')}
            <div class="lg-info">Buka email ke <b>${esc(em)}</b>, lalu klik <b>Buat password baru</b>. Tidak ada? Cek folder Spam, atau kirim ulang setelah 1 menit.</div>
            <button type="button" class="btn lg-btn ghost2" id="back2">Kembali ke halaman masuk</button>`;
          f.querySelector('#back2').onclick = () => draw('masuk');
        } catch (err) { toast(pesanError(err.message), 'err'); sibuk(b); }
      };
    } else if (m === 'baru') {
      f.innerHTML = `${head('Buat password baru', 'Masukkan password baru untuk akun Anda')}
        ${field('lock', 'p1', 'password', 'Password baru (min. 6 karakter)', 'required minlength="6" autocomplete="new-password"')}
        ${field('lock', 'p2', 'password', 'Ulangi password baru', 'required minlength="6" autocomplete="new-password"')}
        <button class="btn primary lg-btn" id="kirim">Simpan password</button>`;
      f.onsubmit = async (e) => {
        e.preventDefault(); if (!f.reportValidity()) return;
        if (f.p1.value !== f.p2.value) return toast('Password tidak sama', 'err');
        const b = f.querySelector('#kirim'); sibuk(b, 'Menyimpan…');
        try { await api.updatePassword(f.p1.value); toast('Password diperbarui'); onDone(); } catch (err) { toast(pesanError(err.message), 'err'); sibuk(b); }
      };
    }
    f.querySelectorAll('.fi-eye').forEach((b) => (b.onclick = () => {
      const i = b.parentElement.querySelector('input'); const show = i.type === 'password';
      i.type = show ? 'text' : 'password'; b.innerHTML = icon(show ? 'eyeoff' : 'eye');
    }));
    setTimeout(() => f.querySelector('input')?.focus(), 60);
  }
  draw(mode);
}
