# Aventra WA Gateway

Program kecil yang menyambungkan nomor WhatsApp ke Aventra Leads lewat **scan QR**, mirip WhatsApp Web. Program ini dijalankan di VPS.

Setiap chat masuk dibaca otomatis:

- Pesan berisi **kode promo** (misalnya `MR-6JDANQ`) dicatat di Leads, dan event **Lead** dikirim ke Meta.
- Pesan pertama dari iklan **Click to WhatsApp** dicatat sebagai lead **CTWA** (ID iklan dan ctwa_clid), walaupun pesannya tidak berisi kode.
- Saat pertama tersambung, chat 7 hari terakhir yang berisi kode ikut tercatat.
- **(v1.1.0)** Semua chat pribadi, baik pesan masuk maupun balasan CS dari HP, disimpan ke menu **Inbox WA**. Yang disimpan hanya teksnya; foto, video, dan pesan suara cukup ditandai jenisnya. Isi chat dihapus otomatis setelah 60 hari (bisa diatur 30–180 hari di Pengaturan → Nomor WA & Scan QR).
- **(v1.2.0)** Nomor HP dan nama pelanggan diisi otomatis. Urutan nama: yang diubah CS di aplikasi, lalu nama kontak yang disimpan CS di HP, lalu nama profil WhatsApp pelanggan. Selama gateway aktif, ekstensi Chrome hanya menjadi cadangan dan tidak membuat lead baru.
- **(v1.3.0, Premium)** Pesan yang dihapus atau diedit CS tetap tersimpan dengan tandanya. Data ini dipakai fitur Pantau Teks dan Closing rate.
- **(v1.4.0, Premium)** Panggilan WhatsApp masuk ikut dicatat untuk kolom Telepon di menu Data Chat.
- **(v1.7.0)** Notifikasi super admin ke Telegram (order, pembayaran, bisnis baru, nomor terputus) dan isi lonceng notifikasi di aplikasi.
- **(v1.7.1)** Notifikasi Telegram super admin untuk usul fitur / lapor bug dari pengguna.
- **(v1.8.0)** Grup konsultasi Telegram: link undangan sekali pakai dari bot & anggota yang langganannya habis dikeluarkan otomatis (bot harus admin grup).
- **(v1.8.1)** Telepon WhatsApp dicocokkan ke chat pelanggan (termasuk ID samaran) + status diangkat / tak terjawab. Butuh update-1.43.sql.
- **(v1.6.0)** Update otomatis: gateway mengunduh versi terbaru sendiri lalu menyala ulang. Tidak perlu lagi buka VPS untuk update.
- **(v1.5.1)** Token bot Telegram bisa diatur dari menu Super Admin.
- **(v1.5.0)** Notifikasi Telegram: temuan Pantau, nomor WA terputus/tersambung, chat belum dibalas lebih dari X menit.

Program ini **hanya membaca**. Ia tidak mengirim pesan, tidak menandai pesan sebagai dibaca, dan tidak membuat nomor tampil "online".

> Program ini memakai Baileys, yaitu API WhatsApp **tidak resmi**. WhatsApp bisa memblokir nomor yang memakainya. Uji dulu di **1 nomor** selama 1–2 minggu.

## 1. Siapkan Supabase (sekali saja)

1. Jalankan `update-1.14.sql`, `update-1.16.sql`, lalu `update-1.17.sql`, berurutan, di SQL Editor.
2. Deploy ulang Edge Function **lead** dengan `lead.ts` yang baru.
3. Buka Edge Functions → **Secrets**, lalu tambahkan `GATEWAY_SECRET`. Isinya teks acak yang panjang, misalnya hasil generate password 40 karakter. Nilai yang sama nanti diisi di `.env`.

## 2. Pasang di VPS

Butuh **Node.js 20 atau lebih baru**. Unduh dari <https://nodejs.org> (pilih versi LTS).

1. Ekstrak zip gateway ini ke satu folder, misalnya `C:\aventra-wa` atau `/opt/aventra-wa`.
2. Salin `.env.example` menjadi `.env`, lalu isi:
   - `SUPABASE_SECRET_KEY`: kunci **sb_secret_…** dari Supabase → Project Settings → API Keys. **Jangan** pakai kunci publishable.
   - `GATEWAY_SECRET`: sama persis dengan yang diisi di Supabase.
3. Jalankan:
   - **Windows:** klik dua kali `start-windows.bat`. Pemasangan pertama butuh beberapa menit. Biarkan jendelanya terbuka.
   - **Linux:** `bash start-linux.sh`. Gateway berjalan di PM2 dan otomatis menyala lagi setelah VPS reboot (jalankan `npx pm2 startup` sekali).
4. Kalau berhasil, muncul tulisan `Aventra WA Gateway v1.8.1 berjalan`.

Opsional di Windows, supaya gateway menyala otomatis setelah VPS restart: buat **Task Scheduler** dengan pemicu "At startup" yang menjalankan `start-windows.bat`.

## 3. Sambungkan nomor

1. Di Aventra, buka **Pengaturan → Nomor WA & Scan QR**, lalu klik **Scan QR** di kartu nomor CS. Untuk nomor baru, pakai **Tambah nomor → Simpan & Scan QR**.
2. Dalam beberapa detik, QR muncul di dashboard.
3. Di HP CS, buka WhatsApp Business → **Perangkat tertaut** → **Tautkan perangkat**, lalu scan QR-nya.
4. Status berubah menjadi **Terhubung**. Selesai.

WhatsApp mengizinkan sampai 4 perangkat tertaut, dan gateway memakai 1 slot. WhatsApp Web di laptop CS tetap bisa dipakai bersamaan. Ekstensi Chrome juga boleh tetap menyala, karena chat yang sama tidak akan tercatat dua kali.

## 4. Notifikasi Telegram (opsional)

1. Di Telegram, chat **@BotFather** → `/newbot` → beri nama, misalnya *Aventra Notif* → salin **token** yang diberikan.
2. Di Aventra, buka menu **Super Admin → Bot Telegram**, tempel token, lalu simpan. Dalam 1 menit di jendela gateway muncul `Telegram: bot @namabot aktif` (tidak perlu restart).
   Cara lama tetap bisa: isi `TELEGRAM_BOT_TOKEN=token-tadi` di `.env` lalu jalankan ulang gateway. Token di Super Admin yang dipakai lebih dulu.
4. Di Aventra, buka **Pengaturan → Notifikasi** → klik **Hubungkan Telegram**. Telegram terbuka, lalu tekan **Start**.
   Untuk grup: tambahkan bot ke grup, lalu kirim `/start KODE` (kode tertera di halaman yang sama).

Satu bot dipakai untuk semua bisnis di gateway ini. Token bot jangan dibagikan ke siapa pun.

## 5. Update otomatis (mulai v1.6.0)

Gateway memeriksa versi baru di `https://app.aventra.id/app/gateway/` tiap 30 menit. Kalau ada, file diunduh, dicek sidiknya, lalu gateway menyala ulang sendiri (±10 detik). Sesi WhatsApp tidak perlu scan ulang.

- **Update sekarang:** menu **Super Admin → Ringkasan → Update gateway sekarang**.
- **Yang tidak pernah disentuh:** `.env`, folder `sesi/`, `start-windows.bat`.
- **Cadangan:** versi lama disimpan di folder `cadangan-vX.Y.Z`. Untuk kembali, salin isinya ke folder gateway lalu jalankan ulang.
- **Mematikan:** tambahkan `AUTO_UPDATE=off` di `.env` (tombol di Super Admin tetap bisa dipakai).
- Gateway harus dijalankan lewat `start-windows.bat` (atau PM2 di Linux), karena file itu yang menyalakan ulang gateway setelah update.

## File penting

| File / folder | Isi |
| --- | --- |
| `.env` | Kunci rahasia. Jangan dibagikan dan jangan di-upload ke GitHub |
| `sesi/` | Login WhatsApp tiap nomor. Kalau dihapus, nomor harus scan ulang |
| `updater.js` | Update otomatis dari app.aventra.id |
| `telegram.js` | Notifikasi Telegram (temuan Pantau, nomor terputus, chat belum dibalas) |
| `proses.js` | Cara membaca pesan (kode promo, nomor, iklan CTWA). Tes dengan `npm test` |

## Masalah umum

- **Dashboard menulis "Gateway offline":** program belum berjalan di VPS, atau `.env` salah. Lihat pesan error di jendela atau log.
- **QR kedaluwarsa:** klik **Scan ulang**, lalu scan dalam 1 menit.
- **Status "Keluar":** perangkat dihapus dari HP. Klik **Scan ulang**.
- **Kode tidak tercatat:** pastikan awalan kode bisnis (misalnya MR) sama dengan kode di pesan, dan pesan itu dikirim pelanggan, bukan oleh CS.
