# MC Surabaya — jadwal order mesin cuci

Alamat: https://app.aventra.id/app/mcsby/ (PWA, bisa dipasang di HP)

- `index.html` — seluruh aplikasi. Pengaturan ada di bagian atas script:
  `API_URL` & `API_KEY` (Apps Script spreadsheet "Jadwal KlinKlin Surabaya 2026"),
  `REKENING`, `TEKS_BAYAR`, dan `INVOICE` (kop invoice PDF: alamat & nomor cabang Surabaya).
- Data disimpan di Google Sheets lewat Apps Script (`Code.gs`, tidak ada di repo ini).
- Invoice PDF dibuat di HP memakai jsPDF (CDN jsdelivr, cadangan cdnjs).
- `sw.js` — offline & update otomatis (halaman selalu ambil versi terbaru saat online).
- Pindahan dari klinklin.online/jadwal/mcsby/ (Des 2026).
