// Aventra Leads · tombol Install aplikasi (PWA) — v1.36.0
import { icon, modal } from './ui.js';

let tawaran = window.__bip || null;   // event beforeinstallprompt (ditangkap lebih awal di index.html)
const semua = () => document.querySelectorAll('[data-install]');
export const terpasang = () => matchMedia('(display-mode: standalone)').matches || navigator.standalone === true;

addEventListener('beforeinstallprompt', (e) => { e.preventDefault(); tawaran = e; });
export const adaTawaran = () => !!(tawaran || (tawaran = window.__bip));
addEventListener('appinstalled', () => { tawaran = null; semua().forEach((b) => b.remove()); });

export function tombolInstall(kelas = '', teks = 'Install aplikasi') {
  if (terpasang()) return '';
  return `<button type="button" class="btn install-btn ${kelas}" data-install>${icon('download')}<span>${teks}</span></button>`;
}

export function pasangInstall(root = document) {
  root.querySelectorAll('[data-install]').forEach((b) => (b.onclick = install));
}

async function install() {
  if (tawaran || (tawaran = window.__bip)) {
    tawaran.prompt();
    const { outcome } = await tawaran.userChoice;
    tawaran = null;
    if (outcome === 'accepted') semua().forEach((b) => b.remove());
    return;
  }
  const ua = navigator.userAgent;
  const ios = /iPhone|iPad|iPod/i.test(ua) || (/Macintosh/.test(ua) && 'ontouchend' in document);
  const hp = /Android|Mobi/i.test(ua);
  const langkah = ios
    ? ['Buka halaman ini di <b>Safari</b>.', 'Ketuk tombol <b>Bagikan</b> (kotak dengan panah ke atas).', 'Pilih <b>Tambah ke Layar Utama</b>, lalu <b>Tambah</b>.']
    : hp
      ? ['Buka halaman ini di <b>Chrome</b>.', 'Ketuk menu <b>⋮</b> di kanan atas.', 'Pilih <b>Install aplikasi</b> atau <b>Tambahkan ke layar utama</b>.']
      : ['Buka di <b>Chrome</b> atau <b>Edge</b>.', 'Klik ikon <b>Install</b> di ujung kanan kolom alamat, atau menu <b>⋮</b> › <b>Install Aventra Leads</b>.', 'Aplikasi muncul di desktop & menu Start.'];
  modal('Install Aventra Leads', `<div class="install-panduan">
    <p class="muted">Buka Aventra Leads seperti aplikasi biasa, langsung dari layar utama, tanpa mengetik alamat.</p>
    <ol>${langkah.map((l) => `<li>${l}</li>`).join('')}</ol></div>`);
}
