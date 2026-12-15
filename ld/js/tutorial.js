// Aventra Leads · Tutorial bergambar & video per bagian Pengaturan (v1.40.0)
// Gambar: img/tutorial/<kunci>-<n>.jpg (dibuat dari tampilan aplikasi, bagian yang dimaksud diberi bingkai & nomor)
// "sel" dipakai pembuat gambar: CSS selector, atau "@teks judul" = kartu yang berjudul teks itu.
import { esc, icon, modal } from './ui.js';

export const TUTORIAL = {
  bisnis: { judul: 'Profil bisnis', langkah: [
    { sel: '#bag-bisnis [name=nama]', teks: 'Isi <b>nama bisnis</b>. Nama ini muncul di laporan, notifikasi, dan email tagihan.' },
    { sel: '#bag-bisnis [name=prefix]', teks: 'Isi <b>awalan kode promo</b> 2–4 huruf (mis. <b>KC</b>). Setiap klik tombol WA di landing page mendapat kode unik seperti <b>KC-8X4YSH</b>, dan kode inilah yang menyambungkan chat ke iklan asalnya.' },
    { sel: '#bag-bisnis [name=teks_promo]', teks: 'Isi <b>teks promo</b> (mis. "diskon 15%"). Teks ini ikut di pesan WA pelanggan supaya pelanggan menganggap kodenya kode promo dan tidak menghapusnya.' },
    { sel: '#bag-bisnis form .btn.primary', teks: 'Tekan <b>Simpan</b>. Perubahan awalan hanya berlaku untuk klik baru.' },
  ] },
  notif: { judul: 'Notifikasi Telegram', langkah: [
    { sel: '@Hubungkan Telegram', teks: 'Tekan <b>Buat kode</b>. Muncul kode 6 huruf yang berlaku beberapa menit.' },
    { img: 'ilu-tg-start', teks: 'Buka Telegram, cari <b>bot Aventra</b> (nama bot tertulis di kartu Hubungkan Telegram), lalu kirim <b>/start KODE</b>. Untuk grup: tambahkan bot ke grup dulu, lalu kirim perintah yang sama di grup.' },
    { sel: '@Tujuan notifikasi', teks: 'Grup / akun yang berhasil tersambung muncul di sini. Bisa lebih dari satu, dan bisa dimatikan sementara dengan saklar.' },
    { sel: '@Kirim notifikasi saat', teks: 'Pilih kabar yang dikirim: <b>nomor WA terputus</b>, <b>temuan Pantau</b>, dan <b>chat pelanggan belum dibalas</b> lebih dari waktu tertentu. Tekan <b>Simpan</b>.' },
  ] },
  wa: { judul: 'Nomor WA & Scan QR', langkah: [
    { sel: '#bag-wa #add', teks: 'Tekan <b>Tambah nomor</b>. Isi nama cabang (mis. SBY), nomor WhatsApp CS (format 628…), dan template pesan yang memuat <b>{kode}</b>.' },
    { sel: '#bag-wa .wa-card', teks: 'Di kartu nomor itu tekan <b>Scan QR</b>. QR muncul di layar dan berganti tiap beberapa detik.' },
    { img: 'ilu-wa-linked', teks: 'Di HP CS buka WhatsApp › <b>⋮</b> (Android) atau <b>Setelan</b> (iPhone) › <b>Perangkat tertaut</b>.' },
    { img: 'ilu-wa-scan', teks: 'Ketuk <b>Tautkan perangkat</b>, lalu arahkan kamera ke QR di Aventra.' },
    { sel: '#bag-wa .wa-card .badge', teks: 'Tunggu status <b>Tersambung</b>. Mulai saat itu semua chat masuk ke <b>Inbox WA</b> dan ditandai otomatis. CS tetap membalas dari HP seperti biasa.' },
    { sel: '#bag-wa #simpan', teks: 'Atur berapa lama isi chat disimpan (mis. 60 hari). Data closing & laporan tetap tersimpan walau isi chat terhapus.' },
  ] },
  ext: { judul: 'Ekstensi WhatsApp Web', langkah: [
    { sel: '@Cara pasang di Chrome', teks: 'Tekan <b>Unduh ekstensi</b>, lalu <b>ekstrak</b> file zip-nya ke satu folder di laptop CS.' },
    { img: 'ilu-chrome-ext', teks: 'Di Chrome buka alamat <b>chrome://extensions</b>, nyalakan <b>Mode pengembang (Developer mode)</b> di kanan atas.' },
    { img: 'ilu-chrome-load', teks: 'Tekan <b>Muat ekstensi yang belum dibuka (Load unpacked)</b> dan pilih folder hasil ekstrak tadi.' },
    { img: 'ilu-ext-popup', teks: 'Klik ikon Aventra Leads di toolbar, masuk dengan akun Aventra, pilih bisnis. Buka <b>web.whatsapp.com</b> dan biarkan tabnya terbuka.' },
  ] },
  pixel: { judul: 'Pixel & Conversions API', langkah: [
    { img: 'ilu-em-dataset', teks: 'Buka <b>business.facebook.com/events_manager2</b> › <b>Sumber data (Data sources)</b> › pilih Pixel Anda. Salin <b>Dataset ID</b> (15–16 angka) yang tertulis di bawah nama Pixel.' },
    { sel: '#bag-pixel [name=pixel_id]', teks: 'Tempel angkanya di <b>Pixel ID (dataset)</b>.' },
    { img: 'ilu-em-settings-token', teks: 'Kembali ke Events Manager › tab <b>Settings (Pengaturan)</b> › bagian <b>Conversions API</b> › klik <b>Generate access token</b>. Link ini hanya terlihat oleh admin / developer bisnis.' },
    { img: 'ilu-em-token-copy', teks: 'Tekan <b>Copy (Salin)</b>. Token hanya ditampilkan sekali, jadi langsung tempel ke Aventra.' },
    { sel: '#bag-pixel [name=token]', teks: 'Tempel di <b>Token Conversions API</b>, lalu Simpan. Token disimpan aman dan tidak bisa dilihat lagi dari aplikasi.' },
    { sel: '#bag-pixel #pxev', teks: 'Nyalakan event Pixel yang dikirim otomatis dari landing page (PageView, ViewContent, Contact, dst.). Tidak perlu pasang kode Pixel manual.' },
  ] },
  meta: { judul: 'Data iklan Meta Ads', langkah: [
    { img: 'ilu-am-account-id', teks: 'Buka <b>Ads Manager</b>. <b>ID akun iklan</b> adalah angka setelah <b>act=</b> di alamat browser, atau angka dalam kurung di nama akun (kiri atas).' },
    { img: 'ilu-bs-system-user', teks: 'Buka <b>business.facebook.com/settings</b> › <b>Users › System users</b> › <b>+ Add</b>. Beri nama (mis. Aventra Leads), peran <b>Admin</b>.' },
    { img: 'ilu-bs-assign', teks: 'Pada system user itu tekan <b>Assign assets</b> › <b>Ad accounts</b> › pilih akun iklan › centang <b>View performance</b> › Assign.' },
    { img: 'ilu-bs-token', teks: 'Tekan <b>Generate new token</b> › pilih app › <b>Token expiration: Never</b> › centang izin <b>ads_read</b> › Generate, lalu salin tokennya.' },
    { sel: '#bag-meta #f', teks: 'Tempel <b>ID akun iklan</b> dan <b>token</b>, nyalakan <b>Sinkron otomatis</b>, lalu Simpan.' },
    { sel: '#bag-meta #tes', teks: 'Tekan <b>Tes koneksi</b>. Kalau berhasil, spend & hasil iklan masuk ke Ringkasan dan diperbarui otomatis setiap 30 menit.' },
  ] },
  pasang: { judul: 'Pasang di landing page', langkah: [
    { sel: '@Tempel script sebelum', teks: 'Tekan <b>Salin</b> pada script Aventra.' },
    { img: 'ilu-web-paste', teks: 'Di editor website, tempel script tepat <b>sebelum &lt;/body&gt;</b>. Di WordPress bisa lewat plugin kode footer.' },
    { sel: '@Tombol WhatsApp', teks: 'Pastikan tombol WhatsApp memakai link <b>wa.me/nomor</b> nomor CS yang terdaftar. Kode promo ditambahkan otomatis ke pesan.' },
    { sel: '@URL parameters', teks: 'Salin <b>URL parameters</b> ini.' },
    { img: 'ilu-am-url-params', teks: 'Di Ads Manager buka iklan › bagian <b>Tracking</b> › tempel di <b>URL parameters</b>. Lakukan di setiap iklan yang mengarah ke landing page, supaya nama iklan ikut tercatat.' },
    { sel: '@Cek pemasangan di landing page', teks: 'Masukkan alamat landing page lalu tekan <b>Cek</b>. Aventra memeriksa script, tombol WA, dan Pixel.' },
  ] },
  tes: { judul: 'Tes pemasangan', langkah: [
    { img: 'ilu-em-test', teks: 'Di Events Manager buka tab <b>Test events</b>, salin <b>kode tes</b> (mis. TEST48462).' },
    { sel: '@Mode tes Meta', teks: 'Tempel kode tes di sini untuk menyalakan mode tes. Event hanya masuk ke Test events, tidak dipakai optimasi iklan.' },
    { sel: '@Buat link tes', teks: 'Isi alamat landing page, tekan <b>Buat link tes</b>, lalu salin linknya.' },
    { img: 'ilu-hp-tes', teks: 'Buka link tes dari HP (tab penyamaran), ketuk tombol WhatsApp, lalu kirim pesannya.' },
    { sel: '@Hasil tes 24 jam', teks: 'Klik, kode promo, chat, dan event Meta yang masuk tampil di sini. Setelah semua hijau, <b>matikan mode tes</b> dan <b>hapus data tes</b>.' },
  ] },
  api: { judul: 'API untuk ERP', langkah: [
    { sel: '@Kunci API', teks: 'Tekan <b>Buat kunci</b>, beri nama (mis. ERP Kasir). Kunci hanya tampil sekali, simpan di sistem Anda.' },
    { sel: '@Kirim closing dari ERP', teks: 'Panggil alamat ini dari ERP saat order <b>lunas</b>, dengan kode promo atau nomor HP pelanggan dan nilai order. Closing & Purchase ke Meta tercatat otomatis.' },
  ] },
  pantau: { judul: 'Pantau & Closing', langkah: [
    { sel: '@Pantau teks', teks: 'Nyalakan aturan siap pakai (rekening asing, pesan dihapus, kata kasar) atau tambah kata sendiri yang ingin diawasi.' },
    { sel: '@Rekening resmi usaha', teks: 'Isi <b>nomor rekening resmi</b>. Kalau CS mengirim nomor rekening lain, langsung jadi temuan & notifikasi.' },
    { sel: '@Abaikan (tidak dihitung)', teks: 'Isi kata, nama kontak, atau <b>nomor HP</b> yang <b>bukan pelanggan</b> (kurir, supplier, karyawan, lamaran) supaya tidak ikut dihitung.' },
    { sel: '@Cust lama', teks: '<b>Cust lama</b> = pernah <b>closing</b> sebelumnya (otomatis), atau nama kontak / kata tertentu (mis. nama bertanggal, "order lagi"). Sekadar pernah chat tidak dihitung cust lama.' },
    { sel: '@Cust baru iklan', teks: 'Isi <b>teks iklan</b>, yaitu kalimat pesan otomatis dari tombol / template iklan (mis. "Halo, saya mau tanya promo"). Chat berisi kalimat ini dihitung customer iklan.' },
    { sel: '@Closing (format order', teks: 'Isi kata dari <b>pesan format order</b> yang dikirim CS saat closing (mis. "No. Order :", "Berikut Rinciannya"). Isi juga <b>penanda nomor order</b> (mis. "No. Order"): format yang dikirim ulang dengan nomor order sama tetap 1 orderan. Tanda *tebal* diabaikan.' },
    { sel: '#bag-pantau [name=iklan_lanjut_hari]', teks: 'Chat iklan yang <b>belum closing</b> lalu chat lagi tetap dihitung <b>iklan</b> selama jumlah hari ini, supaya CPA iklan tidak tercampur organik.' },
    { sel: '#bag-pantau [name=balas_auto]', teks: 'Isi kalimat <b>salam otomatis / balas cepat</b> WhatsApp Business, atau isi detik (mis. 5). Balasan otomatis tidak dihitung di kecepatan balas CS.' },
    { sel: '#bag-pantau #kwPesan', teks: 'Coba aturan dengan contoh pesan & nama kontak sebelum disimpan.' },
    { sel: '#bag-pantau #clUlang', teks: 'Tekan <b>Simpan</b>. Setelah mengubah kata, tekan <b>Hitung ulang closing</b> supaya chat 30 hari terakhir ikut dihitung.' },
  ] },
  langganan: { judul: 'Langganan', langkah: [
    { sel: '#bag-langganan #dur', teks: 'Pilih lama langganan: 1, 3, 6 bulan, atau 1 tahun. Makin lama makin hemat.' },
    { sel: '#bag-langganan #tkGrid', teks: 'Pilih paket: <b>Starter</b> 1 nomor CS, <b>Growth</b> 5 nomor CS, <b>Scale</b> 20 nomor CS per bisnis + tambah bisnis & API.' },
    { sel: '#bag-langganan #bayarBtn', teks: 'Isi nomor HP lalu tekan <b>Bayar sekarang</b>.' },
    { img: 'ilu-bayar-qris', teks: 'Bayar lewat QRIS, transfer bank, atau e-wallet. Setelah pembayaran diterima, langganan aktif otomatis dan bukti dikirim ke email.' },
    { sel: '@Riwayat tagihan', teks: 'Semua tagihan & statusnya tersimpan di sini.' },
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

export const gambar = (kunci, i) => `img/tutorial/${TUTORIAL[kunci].langkah[i].img || `${kunci}-${i + 1}`}.jpg`;

export function bukaTutorial(kunci, video) {
  const t = TUTORIAL[kunci]; if (!t) return;
  let i = 0;
  const m = modal(`Tutorial · ${t.judul}`, '<div class="tut"></div>', { wide: true });
  m.el.classList.add('modal-tut');
  const box = m.el.querySelector('.tut');
  const draw = () => {
    const l = t.langkah[i];
    box.innerHTML = `<div class="tut-img"><img src="${gambar(kunci, i)}" alt="Langkah ${i + 1}" title="Ketuk untuk memperbesar" onerror="this.parentNode.classList.add('kosong')"></div>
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
    if (i + 1 < t.langkah.length) new Image().src = gambar(kunci, i + 1);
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
