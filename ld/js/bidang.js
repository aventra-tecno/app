// Aventra Leads · kata-kata aplikasi menyesuaikan lini bisnis (v1.45.0)
// Jawaban kuis disimpan di tenants.profil: { bidang, cara, petugas, layanan, bayar }
import { TAHAP, ALASAN, esc, modal, toast } from './ui.js';

export const BIDANG = {
  jasa_rumah: { nama: 'Jasa ke rumah / panggilan', contoh: 'cleaning, servis AC, pijat panggilan, laundry, pest control', petugas: 'teknisi', layanan: 'servis cuci AC', cara: 'booking',
    alasan: ['Tidak membalas', 'Merasa mahal', 'Di luar area layanan', 'Jadwal penuh', 'Layanan tidak tersedia', 'Nanti dulu', 'Minta {petugas} tertentu', 'Lainnya'],
    benchmark: 'Jasa panggilan 20–35%. Tergantung kecepatan balas & jadwal kosong.',
    tipA: 'Langsung tanya alamat/area dan detail kebutuhan (mis. jumlah unit, ukuran, keluhan) supaya harga bisa disebut di balasan kedua.',
    tipB: 'Tegaskan harga sudah termasuk transport & alat, kirim foto hasil kerja sebelum–sesudah, dan sebut garansi pengerjaan.',
    tipD: 'Kirim nama & foto {petugas} yang datang sehari sebelumnya; pelanggan lebih jarang membatalkan bila sudah "kenal".',
    teksIklan: 'Halo, saya mau tanya promo {layanan}' },
  kecantikan: { nama: 'Klinik, salon & kecantikan', contoh: 'klinik kecantikan, salon, spa, barbershop, nail art', petugas: 'terapis', layanan: 'facial', cara: 'booking',
    alasan: ['Tidak membalas', 'Merasa mahal', 'Lokasi terlalu jauh', 'Jadwal penuh', 'Perawatan tidak tersedia', 'Ragu dengan hasil', 'Minta {petugas} tertentu', 'Lainnya'],
    benchmark: 'Klinik & salon 15–30%. Naik bila ada foto hasil & promo pertama kali.',
    tipA: 'Tanya keluhan atau hasil yang diinginkan, lalu kirim foto sebelum–sesudah perawatan yang sesuai.',
    tipB: 'Jelaskan tahapan perawatan, bahan/produk yang dipakai, dan sertifikasi {petugas}. Tawarkan harga khusus kunjungan pertama.',
    tipD: 'Kirim pengingat H-1 dengan persiapan sebelum perawatan; tawarkan ganti jadwal yang mudah daripada batal.',
    teksIklan: 'Halo, saya mau tanya promo {layanan}' },
  produk: { nama: 'Toko online / jual produk', contoh: 'fashion, kosmetik, elektronik, sparepart, furnitur', petugas: 'admin', layanan: 'produk', cara: 'kirim',
    alasan: ['Tidak membalas', 'Merasa mahal', 'Ongkir mahal', 'Stok habis', 'Varian / ukuran tidak ada', 'Nanti dulu', 'Ragu kualitas / keaslian', 'Lainnya'],
    benchmark: 'Toko online lewat WA 10–25%. Naik bila ongkir & stok dijawab cepat.',
    tipA: 'Kirim foto/video asli produk dan tanya varian/ukuran yang dicari; jangan hanya kirim link katalog.',
    tipB: 'Beri bonus kecil atau gratis ongkir dengan batas waktu, tunjukkan ulasan pembeli & bukti barang asli.',
    tipD: 'Ingatkan pembayaran 1–2 jam setelah pelanggan setuju, tawarkan metode bayar lain atau COD bila tersedia.',
    teksIklan: 'Halo kak, {layanan} ini masih ada?' },
  kuliner: { nama: 'Makanan, minuman & katering', contoh: 'katering, kue, frozen food, nasi box, hampers', petugas: 'admin', layanan: 'nasi box', cara: 'kirim',
    alasan: ['Tidak membalas', 'Merasa mahal', 'Di luar area antar', 'Kuota tanggal penuh', 'Menu tidak tersedia', 'Nanti dulu', 'Belum memenuhi minimal order', 'Lainnya'],
    benchmark: 'Katering & kuliner 15–30%. Tergantung kecepatan kirim menu & harga per porsi.',
    tipA: 'Kirim menu bergambar dan langsung tanya tanggal acara, jumlah porsi, dan alamat antar.',
    tipB: 'Sebut harga per porsi dan paket hemat, tawarkan tester / foto acara sebelumnya.',
    tipD: 'Minta DP untuk mengunci tanggal, kirim ringkasan menu & jam antar, konfirmasi ulang H-1.',
    teksIklan: 'Halo, saya mau pesan {layanan}' },
  properti: { nama: 'Properti & otomotif', contoh: 'rumah, kavling, apartemen, mobil, motor, kontraktor', petugas: 'marketing', layanan: 'unit rumah', cara: 'survei',
    alasan: ['Tidak membalas', 'Harga / DP tidak cocok', 'Lokasi tidak cocok', 'Unit sudah terjual', 'Tipe tidak cocok', 'Masih membandingkan', 'Pembiayaan belum disetujui', 'Lainnya'],
    benchmark: 'Properti & otomotif 2–8% (closing butuh waktu lama). Ukur juga jumlah survei.',
    tipA: 'Tanya budget, lokasi incaran, dan untuk siapa (tinggal/investasi), lalu kirim 2–3 pilihan yang paling cocok.',
    tipB: 'Kirim simulasi cicilan/DP, bukan hanya harga total. Tunjukkan legalitas dan progres pembangunan/kondisi unit.',
    tipD: 'Follow up dalam 24 jam setelah survei, tanya keberatan utama, tawarkan skema bayar atau promo akhir bulan.',
    teksIklan: 'Halo, saya tertarik {layanan}, boleh info lengkap?' },
  pendidikan: { nama: 'Pendidikan & kursus', contoh: 'bimbel, les privat, kursus bahasa, pelatihan, pesantren', petugas: 'pengajar', layanan: 'les privat', cara: 'booking',
    alasan: ['Tidak membalas', 'Biaya terasa mahal', 'Lokasi / jadwal kelas tidak cocok', 'Kelas penuh', 'Program tidak sesuai', 'Diskusi dulu dengan keluarga', 'Minta {petugas} tertentu', 'Lainnya'],
    benchmark: 'Kursus & pendidikan 10–25%. Kelas percobaan biasanya menaikkan closing.',
    tipA: 'Tanya usia/kelas, tujuan belajar, dan kendala sekarang, lalu tawarkan kelas percobaan.',
    tipB: 'Sebut biaya per pertemuan, hasil/testimoni murid, dan profil {petugas}.',
    tipD: 'Kirim jadwal & materi pertemuan pertama, ingatkan H-1, dan sapa orang tua setelah kelas pertama.',
    teksIklan: 'Halo, saya mau tanya {layanan}' },
  travel: { nama: 'Travel, event & acara', contoh: 'tour, umroh, sewa mobil, wedding organizer, dekorasi', petugas: 'konsultan', layanan: 'paket tour', cara: 'survei',
    alasan: ['Tidak membalas', 'Harga terasa mahal', 'Tanggal tidak cocok', 'Kuota penuh', 'Paket tidak sesuai', 'Diskusi dulu dengan keluarga', 'Dokumen / syarat belum siap', 'Lainnya'],
    benchmark: 'Travel & event 5–15%. Closing sering terjadi beberapa hari setelah chat pertama.',
    tipA: 'Tanya tanggal, jumlah peserta, dan budget, lalu kirim itinerary/portofolio yang sesuai.',
    tipB: 'Rinci apa saja yang termasuk & tidak termasuk, bandingkan dengan biaya sendiri, tawarkan cicilan/DP ringan.',
    tipD: 'Kunci dengan DP & batas waktu harga, kirim checklist dokumen, follow up rutin sampai pelunasan.',
    teksIklan: 'Halo, saya mau info {layanan}' },
  lainnya: { nama: 'Lainnya', contoh: 'usaha lain yang closing lewat WhatsApp', petugas: 'tim', layanan: 'layanan', cara: 'booking',
    alasan: ['Tidak membalas', 'Merasa mahal', 'Di luar area', 'Jadwal / stok penuh', 'Tidak tersedia', 'Nanti dulu', 'Permintaan khusus', 'Lainnya'],
    benchmark: 'Umumnya 10–30%. Tergantung kecepatan balas & kejelasan penawaran.',
    tipA: 'Tanya satu kebutuhan utama pelanggan dan kirim harga/penawaran singkat di balasan kedua.',
    tipB: 'Sertakan manfaat, bukti (testimoni/foto), dan promo dengan batas waktu setiap kali menyebut harga.',
    tipD: 'Kirim ringkasan pesanan + minta konfirmasi/DP, lalu follow up sebelum waktu yang disepakati.',
    teksIklan: 'Halo, saya mau tanya {layanan}' },
};

export const CARA = {
  booking: { nama: 'Booking jadwal (petugas datang / pelanggan datang di jam tertentu)', C: 'Bahas jadwal', D: 'Sepakat, batal',
    tipC: ['Tawarkan 2 pilihan jam yang pasti (mis. "besok 10.00 atau 13.00?"), jangan tanya "kapan bisanya?".', 'Sebut slot yang tersisa hari itu supaya pelanggan cepat memutuskan.', 'Minta alamat/detail sekaligus saat jadwal disepakati.'],
    tipD: ['Kirim konfirmasi berisi jadwal, alamat, harga, dan minta DP bila memungkinkan.', 'Kirim pengingat H-1 dan 1 jam sebelum jadwal.', 'Sediakan {petugas} pengganti supaya tidak membatalkan karena berhalangan.'] },
  kirim: { nama: 'Kirim barang / pesan antar', C: 'Bahas ongkir & stok', D: 'Setuju, belum bayar',
    tipC: ['Hitung ongkir langsung begitu alamat diterima, sebut estimasi tiba.', 'Pastikan stok & varian sebelum menyebut total, supaya tidak ada pembatalan.', 'Tawarkan pilihan kurir / ambil sendiri / COD bila ada.'],
    tipD: ['Kirim total + nomor rekening resmi + batas waktu bayar dalam satu pesan.', 'Follow up 1–2 jam kemudian dengan pengingat stok terbatas.', 'Kirim bukti pengiriman & nomor resi setelah bayar supaya pelanggan order lagi.'] },
  survei: { nama: 'Konsultasi / survei dulu, baru deal', C: 'Bahas survei / penawaran', D: 'Sudah survei, belum deal',
    tipC: ['Ajak survei / konsultasi gratis dengan 2 pilihan waktu.', 'Kirim contoh penawaran atau portofolio sebelum survei.', 'Catat kebutuhan detail supaya penawaran setelah survei tepat sasaran.'],
    tipD: ['Kirim penawaran tertulis maksimal 24 jam setelah survei.', 'Tanya langsung keberatan utama: harga, waktu, atau keputusan keluarga.', 'Tawarkan termin pembayaran atau promo dengan batas waktu.'] },
  datang: { nama: 'Pelanggan datang ke lokasi / toko', C: 'Atur waktu datang', D: 'Janji datang, tidak datang',
    tipC: ['Kirim lokasi Google Maps, jam buka, dan patokan parkir.', 'Tawarkan reservasi slot supaya tidak antre.', 'Sebut promo khusus bila datang hari ini/besok.'],
    tipD: ['Kirim pengingat pagi hari di hari kedatangan.', 'Tanya ulang jam datang 1–2 jam sebelumnya.', 'Kalau batal, langsung tawarkan jadwal pengganti.'] },
};

const TIP_A_UMUM = ['Balas di bawah 5 menit. Chat iklan yang menunggu lebih dari 15 menit jauh lebih jarang closing.',
  'Sapaan pertama jangan hanya "ada yang bisa dibantu?". Tanya 1 kebutuhan spesifik.',
  'Follow up sekali 1–2 jam kemudian dan sekali besok pagi, dengan informasi baru (promo/foto), bukan sekadar "halo kak?".'];
const TIP_B_UMUM = ['Jangan kirim harga saja. Selalu sertakan manfaat, bukti, lalu ajakan langkah berikutnya.',
  'Siapkan 2–3 paket (hemat, populer, lengkap) supaya pelanggan memilih, bukan menolak.',
  'Saat dibilang mahal, bandingkan nilai dulu atau tawarkan paket lebih kecil sebelum memberi diskon.'];
export const SARAN_ALASAN = {
  1: 'Pelanggan tidak membalas: follow up maksimal 2 kali dengan info baru, lalu tandai dan pindah ke chat lain.',
  2: 'Keberatan harga: tonjolkan nilai & bukti, tawarkan paket lebih kecil atau cicilan/DP.',
  3: 'Masalah area/lokasi/ongkir: siapkan jawaban alternatif (biaya tambahan, cabang terdekat, titik temu).',
  4: 'Penuh/habis: tawarkan slot atau stok terdekat langsung dalam pesan yang sama, jangan berhenti di "maaf penuh".',
  5: 'Tidak tersedia: arahkan ke pilihan paling mirip yang ada.',
  6: 'Nanti dulu: tanya apa yang perlu dipertimbangkan, beri batas waktu promo, follow up di hari yang dijanjikan.',
  7: 'Permintaan khusus: catat dan tawarkan alternatif terbaik, jangan biarkan chat menggantung.',
  8: 'Isi alasan sebenarnya di Leads supaya polanya terlihat.',
};

// kata aktif (dipakai halaman lain)
export const KATA = { bidang: 'lainnya', cara: 'booking', petugas: 'tim', layanan: 'layanan', benchmark: '', teksIklan: '', saran: {}, terisi: false };

const isi = (s, p) => String(s || '').replace(/\{petugas\}/g, p.petugas).replace(/\{layanan\}/g, p.layanan);

export function terapkanBidang(profil) {
  const p0 = profil || {};
  const b = BIDANG[p0.bidang] || BIDANG.lainnya;
  const cara = CARA[p0.cara] || CARA[b.cara] || CARA.booking;
  const p = { petugas: (p0.petugas || b.petugas).trim(), layanan: (p0.layanan || b.layanan).trim() };
  Object.assign(TAHAP, { A: 'Sapa, lalu diam', B: 'Tanya harga, hilang', C: cara.C, D: cara.D, E: 'Closing' });
  b.alasan.forEach((x, i) => { ALASAN[i + 1] = isi(x, p); });
  Object.assign(KATA, {
    bidang: BIDANG[p0.bidang] ? p0.bidang : 'lainnya', cara: CARA[p0.cara] ? p0.cara : b.cara, ...p, terisi: !!p0.bidang,
    namaBidang: b.nama, benchmark: b.benchmark, teksIklan: isi(b.teksIklan, p),
    saran: {
      A: [isi(b.tipA, p), ...TIP_A_UMUM],
      B: [isi(b.tipB, p), ...TIP_B_UMUM],
      C: cara.tipC.map((x) => isi(x, p)),
      D: [isi(b.tipD, p), ...cara.tipD.map((x) => isi(x, p))],
    },
    saranAlasan: Object.fromEntries(Object.entries(SARAN_ALASAN).map(([k, v]) => [k, isi(v, p)])),
  });
}

// kuis singkat: dijawab setelah bisnis dibuat / dibuka pertama kali, bisa diubah di Pengaturan › Bisnis
export function bukaKuisBidang(t, simpan, { bisaNanti = true } = {}) {
  const p0 = t.profil || {};
  return new Promise((selesai) => {
    const m = modal('Kenali bisnis Anda', `<form class="form kuis-bd" id="kbF">
      <p class="muted small">Jawaban ini menyesuaikan istilah, alasan gagal, dan saran pelatihan CS dengan bisnis Anda. Bisa diubah kapan saja di Pengaturan › Bisnis.</p>
      <div class="field-lbl">1. Lini bisnis</div>
      <div class="kb-grid">${Object.entries(BIDANG).map(([k, b]) => `<label class="kb-opsi"><input type="radio" name="bidang" value="${k}" ${p0.bidang === k ? 'checked' : ''} required>
        <span><b>${esc(b.nama)}</b><small>${esc(b.contoh)}</small></span></label>`).join('')}</div>
      <div class="field-lbl">2. Cara pelanggan order</div>
      <select name="cara">${Object.entries(CARA).map(([k, c]) => `<option value="${k}" ${p0.cara === k ? 'selected' : ''}>${esc(c.nama)}</option>`).join('')}</select>
      <div class="row2">
        <label>3. Sebutan petugas layanan<input name="petugas" value="${esc(p0.petugas || '')}" placeholder="mis. teknisi, terapis, kurir"></label>
        <label>4. Layanan / produk utama<input name="layanan" value="${esc(p0.layanan || '')}" placeholder="mis. cuci sofa, facial, nasi box"></label>
      </div>
      <div class="btn-row">${bisaNanti ? '<button type="button" class="btn" data-nanti>Nanti saja</button>' : ''}<button class="btn primary">Simpan</button></div>
    </form>`);
    const f = m.el.querySelector('#kbF');
    const isiBawaan = (ganti) => {
      const b = BIDANG[f.bidang.value]; if (!b) return;
      if (ganti || !p0.cara) f.cara.value = b.cara;
      f.petugas.placeholder = `mis. ${b.petugas}`; f.layanan.placeholder = `mis. ${b.layanan}`;
    };
    f.addEventListener('change', (e) => { if (e.target.name === 'bidang') isiBawaan(true); });
    isiBawaan();
    const nanti = m.el.querySelector('[data-nanti]');
    if (nanti) nanti.onclick = () => { try { localStorage.setItem('ld_kuis_nanti_' + t.id, String(Date.now())); } catch { /* abaikan */ } m.close(); selesai(null); };
    f.onsubmit = async (e) => {
      e.preventDefault();
      const b = BIDANG[f.bidang.value];
      const profil = { bidang: f.bidang.value, cara: f.cara.value, petugas: f.petugas.value.trim() || b.petugas, layanan: f.layanan.value.trim() || b.layanan };
      try { await simpan(profil); terapkanBidang(profil); m.close(); toast('Disesuaikan dengan bisnis Anda'); selesai(profil); }
      catch (err) { toast(/profil/.test(err.message) ? 'Jalankan update-1.45.sql dulu' : err.message, 'err'); }
    };
  });
}

export const ringkasBidang = (p) => {
  if (!p?.bidang) return 'Belum diisi';
  return `${BIDANG[p.bidang]?.nama || p.bidang} · ${(CARA[p.cara]?.nama || '').split(' (')[0]} · petugas: ${p.petugas} · ${p.layanan}`;
};
