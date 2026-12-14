// Aventra Leads · Tutorial bergambar & video per bagian Pengaturan (v1.40.0)
// Gambar: img/tutorial/<kunci>-<n>.jpg (dibuat dari tampilan aplikasi, bagian yang dimaksud diberi bingkai & nomor)
// "sel" dipakai pembuat gambar: CSS selector, atau "@teks judul" = kartu yang berjudul teks itu.
import { esc, icon, modal } from './ui.js';

export const TUTORIAL = {
  bisnis: { judul: 'Profil bisnis', langkah: [
    { sel: '#bag-bisnis [name=nama]', teks: 'Isi <b>nama bisnis</b> Anda.' },
    { sel: '#bag-bisnis [name=prefix]', teks: 'Isi <b>awalan kode promo</b> 2–4 huruf. Kode yang dibagikan ke pelanggan jadi seperti <b>KC-8X4YSH</b>.' },
    { sel: '#bag-bisnis [name=teks_promo]', teks: 'Isi <b>teks promo</b> yang ikut di pesan WhatsApp pelanggan, supaya kodenya tidak dihapus.' },
    { sel: '#bag-bisnis form .btn.primary', teks: 'Tekan <b>Simpan</b>.' },
  ] },
  notif: { judul: 'Notifikasi', langkah: [
    { sel: '@Hubungkan Telegram', teks: 'Tekan <b>Buat kode</b>, lalu kirim <b>/start KODE</b> ke bot Telegram Aventra dari grup atau chat pribadi.' },
    { sel: '@Tujuan notifikasi', teks: 'Grup / akun yang tersambung muncul di sini. Nyalakan atau matikan sesuai kebutuhan.' },
    { sel: '@Kirim notifikasi saat', teks: 'Pilih kabar yang dikirim: nomor WA terputus, temuan Pantau, chat telat dibalas. Lalu <b>Simpan</b>.' },
  ] },
  wa: { judul: 'Nomor WA & Scan QR', langkah: [
    { sel: '#bag-wa #add', teks: 'Tekan <b>Tambah nomor</b>, isi nama cabang & nomor WhatsApp CS.' },
    { sel: '#bag-wa .wa-card', teks: 'Tekan <b>Scan QR</b>. Di HP CS buka WhatsApp › <b>Perangkat tertaut</b> › <b>Tautkan perangkat</b>, lalu scan QR-nya.' },
    { sel: '#bag-wa .wa-card .badge', teks: 'Status <b>Tersambung</b> artinya chat sudah tercatat otomatis di Inbox WA.' },
    { sel: '#bag-wa #simpan', teks: 'Atur berapa lama isi chat disimpan.' },
  ] },
  ext: { judul: 'Ekstensi WhatsApp Web', langkah: [
    { sel: '@Cara pasang di Chrome', teks: 'Unduh ekstensi, ekstrak, lalu pasang lewat <b>chrome://extensions</b> › <b>Load unpacked</b>.' },
    { sel: '@Yang bisa dilakukan ekstensi', teks: 'Masuk dengan akun Aventra, buka WhatsApp Web, dan chat berkode tercatat otomatis.' },
  ] },
  pixel: { judul: 'Pixel & Conversions API', langkah: [
    { sel: '#bag-pixel [name=pixel_id]', teks: 'Salin <b>Pixel ID</b> (dataset) dari Events Manager, tempel di sini.' },
    { sel: '#bag-pixel [name=token]', teks: 'Tempel <b>token Conversions API</b>. Token disimpan aman dan tidak bisa dilihat lagi.' },
    { sel: '#bag-pixel #pxev', teks: 'Pilih event Pixel yang dikirim otomatis dari landing page.' },
    { sel: '@Cara mengambil token', teks: 'Belum punya token? Ikuti panduan singkat ini.' },
  ] },
  meta: { judul: 'Data iklan Meta Ads', langkah: [
    { sel: '#bag-meta #f', teks: 'Isi <b>ID akun iklan</b> dan <b>token Meta Ads</b>, nyalakan sinkron otomatis.' },
    { sel: '#bag-meta #tes', teks: 'Tekan <b>Tes koneksi</b>. Kalau berhasil, spend & hasil iklan masuk ke Ringkasan setiap 30 menit.' },
  ] },
  pasang: { judul: 'Pasang di landing page', langkah: [
    { sel: '@Cek pemasangan di landing page', teks: 'Masukkan alamat landing page lalu tekan <b>Cek</b> untuk memeriksa pemasangan.' },
    { sel: '@Tempel script sebelum', teks: 'Salin script lalu tempel sebelum <b>&lt;/body&gt;</b> di landing page.' },
    { sel: '@Tombol WhatsApp', teks: 'Arahkan tombol WhatsApp ke nomor CS. Kode promo ditambahkan otomatis.' },
    { sel: '@URL parameters', teks: 'Tempel <b>URL parameters</b> di setiap iklan Meta supaya nama iklan ikut tercatat.' },
  ] },
  tes: { judul: 'Tes pemasangan', langkah: [
    { sel: '@Mode tes Meta', teks: 'Isi kode <b>Test events</b> dari Events Manager selama uji coba.' },
    { sel: '@Buat link tes', teks: 'Buat link tes, buka dari HP, lalu klik tombol WhatsApp.' },
    { sel: '@Hasil tes 24 jam', teks: 'Klik, kode promo, dan event yang masuk tampil di sini.' },
  ] },
  api: { judul: 'API untuk ERP', langkah: [
    { sel: '@Kunci API', teks: 'Buat <b>kunci API</b> untuk sistem kasir / ERP Anda.' },
    { sel: '@Kirim closing dari ERP', teks: 'Kirim closing & omzet dari ERP memakai contoh perintah ini.' },
  ] },
  pantau: { judul: 'Pantau & Closing', langkah: [
    { sel: '@Pantau teks', teks: 'Nyalakan aturan pantau siap pakai, atau tambah kata yang ingin diawasi.' },
    { sel: '@Rekening resmi usaha', teks: 'Isi <b>rekening resmi</b>. Rekening lain yang dikirim CS akan ditandai.' },
    { sel: '@Cust baru iklan', teks: 'Isi <b>teks iklan</b> (kalimat dari tombol / template iklan) supaya chat dihitung customer iklan.' },
    { sel: '@Closing (format order', teks: 'Isi kata <b>format order</b> yang dikirim CS saat closing.' },
    { sel: '#bag-pantau #kwPesan', teks: 'Coba aturan dengan contoh pesan sebelum disimpan.' },
    { sel: '#bag-pantau #clUlang', teks: 'Tekan <b>Simpan</b>. Setelah mengubah kata, tekan <b>Hitung ulang closing</b> supaya chat lama ikut dihitung.' },
  ] },
  langganan: { judul: 'Langganan', langkah: [
    { sel: '#bag-langganan #dur', teks: 'Pilih lama langganan. Makin lama makin hemat.' },
    { sel: '#bag-langganan #tkGrid', teks: 'Pilih paket sesuai jumlah nomor CS.' },
    { sel: '#bag-langganan #bayarBtn', teks: 'Tekan <b>Bayar</b>, selesaikan lewat QRIS, transfer, atau e-wallet. Langsung aktif.' },
    { sel: '@Riwayat tagihan', teks: 'Semua tagihan & bukti bayar ada di sini.' },
  ] },
};

// ID video YouTube dari berbagai bentuk link
export function ytId(url) {
  const s = String(url || '').trim();
  const m = s.match(/(?:youtu\.be\/|youtube\.com\/(?:watch\?(?:.*&)?v=|embed\/|shorts\/|live\/))([\w-]{11})/) || s.match(/^([\w-]{11})$/);
  return m ? m[1] : null;
}

export function bukaVideo(url, judul = 'Video tutorial') {
  const id = ytId(url);
  if (!id) return;
  const m = modal(judul, `<div class="vid-box"><iframe src="https://www.youtube-nocookie.com/embed/${id}?autoplay=1&rel=0" title="${esc(judul)}"
    allow="autoplay; encrypted-media; picture-in-picture; fullscreen" allowfullscreen></iframe></div>`, { wide: true });
  m.el.classList.add('modal-video');
  return m;
}

export function bukaTutorial(kunci, video) {
  const t = TUTORIAL[kunci]; if (!t) return;
  let i = 0;
  const m = modal(`Tutorial · ${t.judul}`, '<div class="tut"></div>', { wide: true });
  m.el.classList.add('modal-tut');
  const box = m.el.querySelector('.tut');
  const draw = () => {
    const l = t.langkah[i];
    box.innerHTML = `<div class="tut-img"><img src="img/tutorial/${kunci}-${i + 1}.jpg" alt="Langkah ${i + 1}" title="Ketuk untuk memperbesar" onerror="this.parentNode.classList.add('kosong')"></div>
      <div class="tut-teks"><span class="tut-no">${i + 1}</span><p>${l.teks}</p></div>
      <div class="tut-nav"><button class="btn sm" data-a="prev" ${i ? '' : 'disabled'}>${icon('back')}Sebelumnya</button>
        <span class="tut-dot">${t.langkah.map((_, k) => `<i class="${k === i ? 'on' : ''}"></i>`).join('')}</span>
        ${i < t.langkah.length - 1 ? `<button class="btn sm primary" data-a="next">Lanjut${icon('chev')}</button>`
          : ytId(video) ? `<button class="btn sm primary" data-a="video">${icon('play')}Tonton video</button>` : `<button class="btn sm primary" data-a="tutup">Selesai</button>`}</div>`;
    const ti = box.querySelector('.tut-img'); ti.onclick = () => ti.classList.toggle('zoom');
    box.querySelector('[data-a=prev]').onclick = () => { i--; draw(); };
    const n = box.querySelector('[data-a=next]'); if (n) n.onclick = () => { i++; draw(); };
    const v = box.querySelector('[data-a=video]'); if (v) v.onclick = () => { m.close(); bukaVideo(video, `Video · ${t.judul}`); };
    const c = box.querySelector('[data-a=tutup]'); if (c) c.onclick = () => m.close();
    new Image().src = `img/tutorial/${kunci}-${Math.min(i + 2, t.langkah.length)}.jpg`;
  };
  draw();
  // geser kiri/kanan di HP
  let x0 = null;
  box.addEventListener('touchstart', (e) => { x0 = e.touches[0].clientX; }, { passive: true });
  box.addEventListener('touchend', (e) => { if (x0 == null) return; const d = e.changedTouches[0].clientX - x0; x0 = null;
    if (Math.abs(d) > 50) { const j = i + (d < 0 ? 1 : -1); if (j >= 0 && j < t.langkah.length) { i = j; draw(); } } });
}

// tombol Tutorial + Video di kepala setiap bagian
export function tombolBantuan(kunci, video) {
  if (!TUTORIAL[kunci] && !ytId(video)) return '';
  return `<span class="bantuan">${TUTORIAL[kunci] ? `<button type="button" class="btn sm" data-tut="${kunci}">${icon('info')}Tutorial</button>` : ''}${ytId(video) ? `<button type="button" class="btn sm vid" data-vid="${kunci}">${icon('play')}Video</button>` : ''}</span>`;
}
