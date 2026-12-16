// Aventra Leads · halaman login sederhana (v1.30.0): masuk, daftar, lupa password, password baru — tanpa animasi latar
import { tombolInstall, pasangInstall } from './pwa.js';
import { api } from './api.js';
import { esc, icon, toast } from './ui.js';
import { lacak } from './pixel.js';

const logo = `<img class="lg-logo" src="img/logo-lockup.png" alt="Aventra" onerror="this.outerHTML='<b class=&quot;lg-logo brand-text&quot;>aventra</b>'">`;
export const stopLogin = () => {};
// data dari link Mayar / email: ?bayar=KODE&email=...
const Q = new URLSearchParams(location.search);
const BAYAR = { kode: Q.get('bayar') || '', email: Q.get('email') || '' };
if (BAYAR.kode) { try { localStorage.setItem('ld_kode_bayar', BAYAR.kode); } catch { /* abaikan */ } }
const langkahBeli = (n) => `<ol class="lg-langkah">${['Pilih paket', 'Bayar', 'Buat akun'].map((l, i) => `<li class="${i + 1 < n ? 'ok' : i + 1 === n ? 'on' : ''}"><b>${i + 1 < n ? '✓' : i + 1}</b>${l}</li>`).join('')}</ol>`;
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
      <div class="lg-trust">
        <div class="lg-trust-row">
          <span><i>${icon('lock')}</i><b>Koneksi terenkripsi</b></span>
          <span><i>${icon('shield')}</i><b>Data bisnis privat</b></span>
          <span><i>${icon('card')}</i><b>Pembayaran aman</b></span>
        </div>
        <div class="lg-bayar"><small>Pembayaran bisa via:</small><span>QRIS</span><span>Virtual Account</span><span>Transfer bank</span><span>E-wallet</span></div>
      </div>
      ${tombolInstall('lg-install')}
      <p class="lg-foot">aventra · PT. Klinhome Indonesia</p></div></main></div>`;
  pasangInstall(root);
  const f = root.querySelector('#lf');
  const head = (t, s) => `<div class="lg-brand">${logo}<h1>${t}</h1>${s ? `<p>${s}</p>` : ''}</div>`;
  const sibuk = (b, teks) => { b.disabled = !!teks; if (teks) { b.dataset.asli = b.textContent; b.textContent = teks; } else b.textContent = b.dataset.asli; };

  function draw(m) {
    const byr = root.querySelector('.lg-bayar'); if (byr) byr.hidden = !['beli', 'daftar'].includes(m);   // metode bayar hanya saat buat akun
    if (m === 'masuk' || m === 'daftar') {
      const daftar = m === 'daftar';
      const sudahBayar = daftar && BAYAR.kode;
      f.innerHTML = `${daftar ? (sudahBayar ? langkahBeli(3) : langkah(1)) : ''}${head(daftar ? 'Buat akun' : 'Masuk', sudahBayar ? 'Langkah terakhir — paket langsung aktif' : daftar ? 'Isi data di bawah, lalu pilih paket & bayar' : 'Masuk ke Aventra Leads')}
        ${sudahBayar ? `<div class="lg-info" id="infoBayar">${icon('sync')} Mengecek pembayaran…</div>` : ''}
        ${daftar ? field('store', 'bisnis', 'text', 'Nama bisnis (mis. Kilau Clean)', `required maxlength="60" autocomplete="organization" value="${esc(localStorage.getItem('ld_nama_bisnis') || '')}"`) : ''}
        ${field('mail', 'email', 'email', 'Email', `required autocomplete="email" ${sudahBayar && BAYAR.email ? `value="${esc(BAYAR.email)}" readonly` : ''}`)}
        ${field('lock', 'password', 'password', daftar ? 'Password (min. 6 karakter)' : 'Password', `required minlength="6" autocomplete="${daftar ? 'new-password' : 'current-password'}"`)}
        ${daftar ? '' : '<div class="lg-row"><a href="#" id="lupa">Lupa password?</a></div>'}
        <button class="btn primary lg-btn" id="kirim">${sudahBayar ? 'Buat akun & mulai' : daftar ? 'Lanjut pilih paket' : 'Masuk'}</button>
        <div class="lg-or"><span>atau</span></div>
        <button type="button" class="btn lg-btn ghost2" id="swap">${daftar ? 'Sudah punya akun? Masuk' : 'Buat akun baru'}</button>`;
      // v1.57.1: "Buat akun baru" = alur yang sama dengan landing page (pilih paket → bayar → buat akun)
      f.querySelector('#swap').onclick = () => draw(daftar ? 'masuk' : 'beli');
      if (sudahBayar) cekBayar();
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
    } else if (m === 'beli') {
      return beliPaket();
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
  // kembali dari Mayar / dari email: ?daftar=1&bayar=KODE&email=...
  async function cekBayar() {
    const box = f.querySelector('#infoBayar'); if (!box) return;
    try {
      const r = await api.beliPaket({ aksi: 'cek_beli', kode: BAYAR.kode });
      if (r.bisnis && f.bisnis && !f.bisnis.value) f.bisnis.value = r.bisnis;
      box.innerHTML = r.status === 'lunas'
        ? `${icon('check')}<span>Pembayaran <b>${esc(r.paket)}</b> diterima. Buat akun memakai email <b>${esc(r.email)}</b> — paket langsung aktif.</span>`
        : `${icon('clock')}<span>Pembayaran <b>${esc(r.paket)}</b> belum terkonfirmasi. Kalau sudah bayar, tunggu 1–2 menit lalu muat ulang halaman ini.</span>`;
      box.classList.toggle('warn', r.status !== 'lunas');
    } catch (err) { box.innerHTML = esc(err.message); box.classList.add('warn'); }
  }

  // halaman beli paket (tanpa akun): pilih paket → data diri → bayar di Mayar
  async function beliPaket() {
    f.innerHTML = `${langkahBeli(1)}${head('Pilih paket', '')}<div class="loading">Memuat paket…</div>`;
    f.closest('.lg-box').classList.add('lebar');
    let paket = [], tingkat = [];
    let promos = [];
    try { [paket, tingkat, promos] = await Promise.all([api.hargaPaket(), api.tingkatPaket(), api.promoLanding()]); } catch (err) { toast(err.message, 'err'); }
    paket = paket.filter((p) => p.tingkat && p.hari >= 30);
    tingkat = tingkat.filter((k) => k.aktif !== false && paket.some((p) => p.tingkat === k.kode));
    const DUR = [[1, '1 bulan'], [3, '3 bulan'], [6, '6 bulan'], [12, '1 tahun']].filter(([b]) => paket.some((p) => p.bulan === b));
    const [k0, b0] = String(new URLSearchParams(location.search).get('beli') || '').split('_');
    let pilih = tingkat.some((k) => k.kode === k0) ? k0 : (tingkat.find((k) => k.kode === 'growth') || tingkat[0])?.kode;
    let bulan = DUR.some(([d]) => d === Number(b0)) ? Number(b0) : DUR.some(([d]) => d === 12) ? 12 : DUR[0]?.[0];
    const rp = (n) => 'Rp' + Number(n || 0).toLocaleString('id-ID');
    f.classList.add('bl-2'); root.querySelector('.login-pg').classList.add('pg-lebar');
    f.innerHTML = `${langkahBeli(1)}${head('Pilih paket', '')}
      <div class="bl-kiri"><div class="seg dur-seg bl-dur" id="blDur">${DUR.map(([b, l]) => `<button type="button" data-b="${b}">${l}</button>`).join('')}</div>
      <div class="bl-paket" id="blPaket"></div>
      ${promos.length ? `<div class="bl-promo-hint">${promos.slice(0, 2).map((x) => `<div><span class="bl-gift">${icon('spark')}</span><span class="grow"><b>${esc(x.judul || 'Promo')}</b><small>Kode <b class="pm-kode">${esc(x.kode)}</b>${x.keterangan ? ' · ' + esc(x.keterangan) : ''}${x.sampai ? ` · s/d ${new Date(x.sampai).toLocaleDateString('id-ID', { day: 'numeric', month: 'short' })}` : ''}</small></span><button type="button" class="btn sm" data-tempel="${esc(x.kode)}">Tempel</button></div>`).join('')}</div>` : ''}
      <div class="bl-kode"><label class="fi"><span class="fi-ic">${icon('tag')}</span><input name="promo" maxlength="20" placeholder="Kode promo (opsional)" autocomplete="off"></label><button type="button" class="btn" id="blPakai">Pakai</button></div>
      </div><div class="bl-kanan"><div class="bl-sub">Data Anda</div>
      <div class="bl-ringkas" id="blRingkas"></div>
      ${field('users', 'nama', 'text', 'Nama Anda', 'required maxlength="60" autocomplete="name"')}
      ${field('store', 'bisnis', 'text', 'Nama bisnis (mis. Kilau Clean)', 'required maxlength="60" autocomplete="organization"')}
      ${field('mail', 'email', 'email', 'Email (dipakai untuk login nanti)', 'required autocomplete="email"')}
      ${field('phone', 'hp', 'tel', 'Nomor HP / WhatsApp', 'required inputmode="tel" autocomplete="tel"')}
      <button class="btn primary lg-btn" id="kirim">Bayar sekarang</button>
      <p class="lg-kecil">Bayar lewat Mayar (QRIS, transfer bank, e-wallet). Setelah lunas, Anda menerima email dan diarahkan membuat akun dengan <b>email yang sama</b>.</p>
      <button type="button" class="btn lg-btn ghost2" id="keMasuk">Sudah punya akun? Masuk</button></div>`;
    const gambar = () => {
      f.querySelectorAll('#blDur button').forEach((b) => b.classList.toggle('on', Number(b.dataset.b) === bulan));
      f.querySelector('#blPaket').innerHTML = tingkat.map((k) => {
        const p = paket.find((x) => x.tingkat === k.kode && x.bulan === bulan), p1 = paket.find((x) => x.tingkat === k.kode && x.bulan === 1);
        return `<label class="bl-kartu ${p ? '' : 'off'}"><input type="radio" name="tk" value="${k.kode}" ${k.kode === pilih && p ? 'checked' : ''} ${p ? '' : 'disabled'}>
          <span class="bl-nama">${esc(k.nama)}${k.kode === 'growth' ? '<em>Paling dipilih</em>' : ''}</span>
          <span class="bl-harga">${p ? `${rp(bulan > 1 ? Math.round(p.harga / bulan / 1000) * 1000 : p.harga)}<i>/bulan</i>` : '—'}</span>
          <small>${p ? (bulan > 1 ? `Dibayar ${rp(p.harga)} untuk ${DUR.find(([d]) => d === bulan)?.[1]}${p1 && p.harga < p1.harga * bulan ? ` · <b>hemat ${rp(p1.harga * bulan - p.harga)}</b>` : ''}` : 'Dibayar per bulan') : ''}</small></label>`;
      }).join('');
      f.querySelectorAll('input[name=tk]').forEach((r) => (r.onchange = () => { pilih = r.value; }));
    };
    // kode promo: total dibayar = harga − potongan
    let promoOk = null;
    const ringkas = async () => {
      const box = f.querySelector('#blRingkas'), p = paket.find((x) => x.tingkat === pilih && x.bulan === bulan);
      const kode = f.promo.value.trim().toUpperCase();
      promoOk = null;
      if (!p) { box.innerHTML = ''; return; }
      let r = null;
      if (kode) { box.innerHTML = '<small class="muted">Mengecek kode promo…</small>'; try { r = await api.cekPromo(kode, p.kode); } catch (err) { r = { ok: false, alasan: err.message }; } }
      if (kode !== f.promo.value.trim().toUpperCase()) return;   // sudah diganti lagi
      if (r?.ok) promoOk = r.kode;
      box.innerHTML = `<div><span>Harga paket</span><b>${rp(p.harga)}</b></div>
        ${r?.ok ? `<div class="hemat"><span>Promo ${esc(r.kode)}${r.jenis === 'persen' ? ` (${r.nilai}%)` : ''}</span><b>−${rp(r.potongan)}</b></div>` : ''}
        ${r && !r.ok ? `<p class="bl-promo-gagal">${icon('alert')}${esc(r.alasan || 'Kode promo tidak berlaku')}</p>` : ''}
        <div class="total"><span>Total dibayar</span><b>${rp(r?.ok ? r.total : p.harga)}</b></div>
        ${p.bulan > 1 ? `<p class="bl-perbulan">Setara <b>${rp(Math.round((r?.ok ? r.total : p.harga) / p.bulan))}/bulan</b> selama ${p.bulan === 12 ? '1 tahun' : p.bulan + ' bulan'}${r?.ok ? ` · hemat ${rp(Math.round(r.potongan / p.bulan))}/bulan` : ''}</p>` : ''}`;
      f.querySelector('#kirim').textContent = `Bayar ${rp(r?.ok ? r.total : p.harga)}`;
    };
    f.querySelector('#blPakai').onclick = ringkas;
    f.promo.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); ringkas(); } });
    f.promo.addEventListener('input', () => { if (!f.promo.value.trim()) ringkas(); });
    f.querySelectorAll('[data-tempel]').forEach((b) => (b.onclick = () => { f.promo.value = b.dataset.tempel; ringkas(); }));
    f.querySelector('#blPaket').addEventListener('change', ringkas);
    f.querySelector('#blDur').onclick = (e) => { const b = e.target.closest('[data-b]'); if (b) { bulan = Number(b.dataset.b); gambar(); ringkas(); } };
    f.querySelector('#keMasuk').onclick = () => { history.replaceState(null, '', location.pathname); f.closest('.lg-box').classList.remove('lebar'); f.classList.remove('bl-2'); root.querySelector('.login-pg').classList.remove('pg-lebar'); draw('masuk'); };
    gambar();
    const qPromo = new URLSearchParams(location.search).get('promo');
    if (qPromo) f.promo.value = qPromo.toUpperCase();
    ringkas();
    f.onsubmit = async (e) => {
      e.preventDefault(); if (!f.reportValidity()) return;
      const p = paket.find((x) => x.tingkat === pilih && x.bulan === bulan);
      if (!p) return toast('Pilih paket dulu', 'err');
      const b = f.querySelector('#kirim'); sibuk(b, 'Membuat tagihan…');
      lacak('checkout', 'InitiateCheckout', { currency: 'IDR', value: p.harga, content_name: p.nama, content_ids: [p.kode], content_type: 'product' });
      try {
        const ck = Object.fromEntries(document.cookie.split('; ').map((x) => x.split('=')));
        if (f.promo.value.trim() && !promoOk) { await ringkas(); if (!promoOk) { sibuk(b); return toast('Kode promo tidak berlaku. Hapus atau ganti kodenya.', 'err'); } }
        const r = await api.beliPaket({ aksi: 'beli', paket: p.kode, kode_promo: promoOk || undefined, nama: f.nama.value.trim(), bisnis: f.bisnis.value.trim(), email: f.email.value.trim(), hp: f.hp.value, fbp: ck._fbp, fbc: ck._fbc });
        try { localStorage.setItem('ld_nama_bisnis', f.bisnis.value.trim()); localStorage.setItem('ld_kode_bayar', r.kode || ''); } catch { /* abaikan */ }
        if (r.link && r.link !== '#') location.href = r.link; else { toast('Tagihan dibuat (mode demo)'); sibuk(b); }
      } catch (err) { toast(err.message, 'err'); sibuk(b); }
    };
    setTimeout(() => f.querySelector('input[name=nama]')?.focus(), 60);
  }
  draw(mode);
}
