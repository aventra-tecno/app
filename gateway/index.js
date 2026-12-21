// Aventra Leads · WhatsApp Gateway v1.4.0
// Menyambungkan nomor WhatsApp lewat scan QR (seperti WhatsApp Web), lalu MEMBACA chat masuk:
//   - pesan berisi kode promo (mis. MR-6JDANQ)  → dicatat sebagai lead dari landing page + event Lead ke Meta
//   - pesan pertama dari iklan Click to WhatsApp → dicatat sebagai lead CTWA (ID iklan + ctwa_clid)
//   - semua chat pribadi (masuk & balasan CS) disimpan untuk menu Inbox (teks saja, dihapus otomatis sesuai lama simpan)
// Program ini TIDAK PERNAH mengirim pesan, tidak menandai pesan dibaca, dan tidak tampil "online".
import fs from 'node:fs';
import path from 'node:path';
import makeWASocket, { useMultiFileAuthState, DisconnectReason, fetchLatestBaileysVersion, Browsers } from '@whiskeysockets/baileys';
import { createClient } from '@supabase/supabase-js';
import QRCode from 'qrcode';
import pino from 'pino';
import { mulaiTelegram } from './telegram.js';
import { mulaiUpdater } from './updater.js';
import { teksPesan, iklanCtwa, nomorPengirim, bukanChatPribadi, jenisPesan, cariKode, nomorSaya, kontakDariBaileys, perubahanPesan } from './proses.js';

const VERSI = '1.8.6';

// ---------------------------------------------------------------- pengaturan (.env)
try {
  for (const line of fs.readFileSync(new URL('./.env', import.meta.url), 'utf8').split(/\r?\n/)) {
    const m = /^\s*([A-Z_]+)\s*=\s*(.*)\s*$/.exec(line);
    if (m && !process.env[m[1]]) process.env[m[1]] = m[2].replace(/^["']|["']$/g, '');
  }
} catch { /* tanpa .env: pakai variabel lingkungan */ }
const URL_ = process.env.SUPABASE_URL;
const SECRET = process.env.SUPABASE_SECRET_KEY;
const GW_SECRET = process.env.GATEWAY_SECRET || '';
const SESSION_DIR = path.resolve(process.env.SESSION_DIR || './sesi');
if (!URL_ || !SECRET) { console.error('Isi SUPABASE_URL dan SUPABASE_SECRET_KEY di file .env'); process.exit(1); }
if (SECRET.startsWith('sb_publishable')) { console.error('SUPABASE_SECRET_KEY harus kunci sb_secret_…, bukan publishable'); process.exit(1); }
fs.mkdirSync(SESSION_DIR, { recursive: true });

const db = createClient(URL_, SECRET, { auth: { persistSession: false } });
const log = pino({ level: 'warn' });
const jam = () => new Date().toLocaleString('id-ID', { hour12: false });
const say = (...a) => console.log(`[${jam()}]`, ...a);

const socks = new Map();
const segarIds = new Set();   // sesi yang sengaja disambung ulang (penjaga) → tidak dicatat sebagai putus       // id sesi → { sock, id, tenant, stop, prefix }
const prefixOf = new Map();    // tenant_id → awalan kode (MR, KH, …)
const sudah = new Set();       // id pesan yang sudah diproses
const TUJUH_HARI = 7 * 864e5;

// v1.8.4: catatan penting ke tabel gateway_log (tampil di Super Admin › Ringkasan), disimpan 7 hari
let logMati = false; const logAkhir = new Map();
async function catat(level, pesan, ent) {
  if (logMati) return;
  const kunci = (ent?.id || '') + level + pesan;
  if (Date.now() - (logAkhir.get(kunci) || 0) < 10 * 60e3) return;   // pesan sama tidak diulang dalam 10 menit
  logAkhir.set(kunci, Date.now()); if (logAkhir.size > 500) logAkhir.clear();
  const { error } = await db.from('gateway_log').insert({ level, pesan: String(pesan).slice(0, 600), session_id: ent?.id || null, tenant_id: ent?.tenant || null });
  if (error && /gateway_log|schema cache|does not exist/i.test(error.message)) { logMati = true; say('Log gateway belum aktif (jalankan update-1.58.sql).'); }
}
const nm = (ent, row) => (row?.label || ent?.label || ent?.id?.slice(0, 8) || '?');

const upd = (id, patch) => db.from('wa_sessions').update(patch).eq('id', id).then(({ error }) => error && say('Gagal update sesi:', error.message));
const hapusFolder = (id) => fs.rmSync(path.join(SESSION_DIR, id), { recursive: true, force: true });

async function tambahTercatat(id) {
  const { data } = await db.from('wa_sessions').select('chat_tercatat').eq('id', id).maybeSingle();
  await upd(id, { chat_tercatat: (data?.chat_tercatat || 0) + 1 });
}

// event Lead ke Meta lewat Edge Function "lead" (server yang memutuskan kirim/lewati)
async function kirimLead(leadId) {
  if (!GW_SECRET) return;
  try {
    await fetch(`${URL_}/functions/v1/lead`, {
      method: 'POST', headers: { 'Content-Type': 'application/json', 'x-gateway-secret': GW_SECRET },
      body: JSON.stringify({ lead_id: leadId }),
    });
  } catch (e) { say('Gagal kirim Lead:', e.message); }
}

// LID (ID tersamar WhatsApp) → nomor HP, bila Baileys sudah mengetahui pasangannya
async function nomorDariLid(ent, jid) {
  if (!jid?.endsWith('@lid')) return '';
  try {
    const pn = await ent.sock?.signalRepository?.lidMapping?.getPNForLID?.(jid);
    return (/^(\d{8,15})/.exec(String(pn || '')) || [])[1] || '';
  } catch { return ''; }
}

// pesan dihapus / diedit: salinan asli di Aventra TIDAK ikut hilang, hanya diberi tanda
async function catatPerubahan(ent, jid, ubah, ts) {
  const at = new Date(ts).toISOString();
  const { error } = ubah.jenis === 'hapus'
    ? await db.rpc('wa_hapus', { p_session: ent.id, p_jid: jid, p_msg_id: ubah.target, p_at: at })
    : await db.rpc('wa_edit', { p_session: ent.id, p_jid: jid, p_msg_id: ubah.target, p_teks: ubah.teks, p_at: at });
  if (error) say(`Catat pesan ${ubah.jenis} gagal:`, error.message);
}

// ---------------------------------------------------------------- proses satu pesan (masuk atau balasan CS)
async function proses(ent, m) {
  try {
    const mid = m?.key?.id;
    if (!mid || sudah.has(ent.id + mid) || bukanChatPribadi(m)) return;
    const ubah = perubahanPesan(m);
    if (ubah) { sudah.add(ent.id + mid); return catatPerubahan(ent, m.key.remoteJid, ubah, Number(m.messageTimestamp || 0) * 1000 || Date.now()); }
    const tipe = jenisPesan(m);
    if (!tipe) return;                                        // reaksi, pesan dihapus/diedit, pesan sistem
    sudah.add(ent.id + mid);
    if (sudah.size > 20000) sudah.delete(sudah.values().next().value);
    const ts = Number(m.messageTimestamp || 0) * 1000 || Date.now();
    if (Date.now() - ts > TUJUH_HARI) return;                 // lebih dari 7 hari: lewati

    const dariCS = !!m.key.fromMe;
    const my = nomorSaya(ent.sock.user?.id);
    let phone = nomorPengirim(m);
    if (!phone) phone = await nomorDariLid(ent, m.key.remoteJid);   // WhatsApp menyamarkan nomor (LID): coba peta LID → nomor
    const nama = dariCS ? '' : (m.pushName || '').trim();
    const teks = teksPesan(m);
    let leadId = null, kodePertama = null, ad = null, adName = null;

    if (!dariCS) {
      const prefix = prefixOf.get(ent.tenant);
      const kode = cariKode(teks, prefix ? [prefix] : []);
      for (const k of kode) {
        const { data, error } = await db.rpc('wa_catat', { p_tenant: ent.tenant, p_kode: k, p_phone: phone, p_nama: nama, p_my_phone: my });
        if (error) { say('wa_catat gagal:', error.message); continue; }
        if (data?.status === 'kode_tidak_ada') continue;
        kodePertama ??= k;
        leadId ??= data?.lead?.id || null;
        if (data?.status === 'baru') { say(`✓ ${k} tercatat (${phone || 'tanpa nomor'} · ${nama})`); await tambahTercatat(ent.id); }
        if (data?.lead?.id && !data.lead.lead_sent_at) await kirimLead(data.lead.id);
      }
      if (!kode.length) {
        ad = iklanCtwa(m);
        if (ad) {
          const { data, error } = await db.rpc('wa_ctwa', {
            p_tenant: ent.tenant, p_phone: phone, p_nama: nama, p_ad_id: ad.ad_id, p_ad_title: ad.judul, p_ctwa_clid: ad.ctwa_clid, p_my_phone: my,
          });
          if (error) say('wa_ctwa gagal:', error.message);
          else {
            leadId = data?.lead?.id || null;
            adName = data?.lead?.ad_name || ad.judul || null;
            if (data?.status === 'baru') { say(`✓ chat CTWA tercatat (${phone || 'tanpa nomor'} · iklan ${ad.ad_id || '?'})`); await tambahTercatat(ent.id); }
          }
        }
      }
    }

    // simpan ke Inbox (isi teks saja; foto/video/suara hanya jenisnya)
    const { error } = await db.rpc('wa_pesan', {
      p_session: ent.id, p_jid: m.key.remoteJid, p_phone: phone, p_nama: nama, p_msg_id: mid, p_from_me: dariCS,
      p_tipe: tipe, p_teks: teks || null, p_at: new Date(ts).toISOString(), p_kode: kodePertama,
      p_ad_id: ad?.ad_id || null, p_ad_name: ad ? (adName || ad.judul || 'Iklan CTWA') : null, p_lead: leadId,
    });
    if (error) { say('Simpan inbox gagal:', error.message); catat('error', 'Simpan pesan ke Inbox gagal: ' + error.message, ent); }
  } catch (e) { say('Error proses pesan:', e.message); catat('error', 'Error memproses pesan: ' + e.message, ent); }
}

// ---------------------------------------------------------------- sambungkan satu nomor
async function mulai(row) {
  if (socks.has(row.id)) return;
  const ent = { id: row.id, label: row.label, tenant: row.tenant_id, stop: false, sock: null, pernahTerhubung: false, akhir: Date.now(), mulai: Date.now(), gagalBuka: 0 };
  socks.set(row.id, ent);
  const dir = path.join(SESSION_DIR, row.id);
  const { state, saveCreds } = await useMultiFileAuthState(dir);
  ent.pernahTerhubung = !!state.creds?.me;
  let version;
  try { ({ version } = await fetchLatestBaileysVersion()); } catch { /* pakai bawaan */ }

  const sock = makeWASocket({
    auth: state, version, logger: log,
    browser: Browsers.ubuntu('Aventra Leads'),
    markOnlineOnConnect: false,      // tidak tampil "online"
    syncFullHistory: false,          // hanya riwayat terbaru
    getMessage: async () => undefined,
  });
  ent.sock = sock;
  sock.ev.on('creds.update', saveCreds);

  sock.ev.on('connection.update', async (u) => {
    if (u.qr) {
      const qr = await QRCode.toDataURL(u.qr, { margin: 1, width: 320 });
      await upd(row.id, { status: 'qr', qr, info: 'Scan QR dari WhatsApp > Perangkat tertaut', last_seen: new Date().toISOString() });
      say(`[${row.label || row.id}] QR baru siap di dashboard`);
      catat('info', 'QR baru siap, menunggu scan', ent);
    }
    if (u.connection === 'open') {
      ent.pernahTerhubung = true; ent.akhir = Date.now(); ent.mulai = Date.now(); ent.disegarkan = false;
      await upd(row.id, { status: 'terhubung', qr: null, phone: nomorSaya(sock.user?.id), info: null, last_seen: new Date().toISOString() });
      say(`[${row.label || row.id}] terhubung sebagai ${nomorSaya(sock.user?.id)}`);
      catat('info', `Tersambung sebagai ${nomorSaya(sock.user?.id)}`, ent);
      // titik awal "pesan terakhir" bila belum pernah tercatat, supaya nomor yang tidak menerima pesan sama sekali tetap ketahuan "Diam"
      db.from('wa_sessions').update({ pesan_at: new Date().toISOString() }).eq('id', row.id).is('pesan_at', null).then(() => {}, () => {});
    }
    if (u.connection === 'close') {
      socks.delete(row.id);
      if (ent.stop) return;
      const code = u.lastDisconnect?.error?.output?.statusCode;
      if (code === DisconnectReason.loggedOut) {
        hapusFolder(row.id);
        await upd(row.id, { status: 'keluar', qr: null, info: 'Perangkat dikeluarkan dari WhatsApp. Klik Scan ulang untuk menyambung lagi.' });
        say(`[${row.label || row.id}] keluar (logged out)`);
        catat('error', 'Perangkat dikeluarkan dari WhatsApp (logged out). Perlu Scan ulang.', ent);
        return;
      }
      if (!ent.pernahTerhubung && (code === DisconnectReason.timedOut || code === 408)) {
        await upd(row.id, { status: 'error', qr: null, info: 'QR kedaluwarsa (tidak di-scan). Klik Scan ulang.' });
        catat('peringatan', 'QR kedaluwarsa (tidak di-scan)', ent);
        return;
      }
      await upd(row.id, { status: 'terputus', info: `Menyambung ulang… (kode ${code ?? '-'})` });
      if (!ent.disegarkan && !segarIds.delete(ent.id)) catat('peringatan', `Sambungan putus (kode ${code ?? '-'}: ${String(u.lastDisconnect?.error?.message || '').slice(0, 120)}), menyambung ulang`, ent);
      setTimeout(() => cekSesi().catch(() => {}), 4000);
    }
  });

  sock.ev.on('messages.upsert', async ({ messages, type }) => {
    ent.akhir = Date.now(); if (type === 'notify') ent.pesanAt = Date.now();
    for (const m of messages || []) {
      // pesan yang gagal dibuka (kunci enkripsi rusak) → dicatat di log supaya ketahuan
      if (m?.messageStubType === 2 && !m.key?.fromMe) { ent.gagalBuka++; if (ent.gagalBuka % 5 === 1) { say(`[${nm(ent)}] ${ent.gagalBuka} pesan gagal dibuka (enkripsi). Bila terus bertambah: Scan ulang nomor ini.`); catat('peringatan', `${ent.gagalBuka} pesan gagal dibuka (kunci enkripsi). Bila terus bertambah: Scan ulang nomor ini.`, ent); } }
      // v1.8.6: balasan CS dari HP yang tidak bisa dibaca → dicatat di log (untuk mencari penyebab balasan CS hilang)
      if (m?.key?.fromMe && !bukanChatPribadi(m) && !perubahanPesan(m) && !jenisPesan(m) && !m.message?.reactionMessage && !m.message?.protocolMessage) {
        ent.csHilang = (ent.csHilang || 0) + 1;
        const isi = m.message ? Object.keys(m.message).join(',') : 'kosong';
        if (ent.csHilang % 3 === 1) {
          say(`[${nm(ent)}] ${ent.csHilang} balasan CS tidak terbaca (stub ${m.messageStubType ?? '-'}, isi ${isi}, ${type})`);
          catat('peringatan', `${ent.csHilang} balasan CS dari HP tidak terbaca (stub ${m.messageStubType ?? '-'} · isi: ${isi} · ${type}). Bila terus bertambah: Scan ulang nomor ini.`, ent);
        }
      }
      await proses(ent, m);
    }
  });
  // panggilan WA masuk → kolom "Telepon" di menu Data Chat
  sock.ev.on('call', async (calls) => {
    for (const k of calls || []) {
      if (!k?.id || k.isGroup) continue;
      const from = String(k.from || k.chatId || '');
      const phone = from.endsWith('@s.whatsapp.net') ? from.split('@')[0].split(':')[0] : '';
      // v1.8.1: ID samaran (LID) ikut dikirim supaya panggilan bisa dicocokkan ke chat pelanggan
      const jid = from.includes('@') ? from.replace(/:\d+@/, '@') : null;
      const pn = phone ? '' : await nomorDariLid(ent, jid);
      const { error } = await db.rpc('wa_telepon', { p_session: ent.id, p_call_id: k.id, p_phone: phone || from.split('@')[0].split(':')[0], p_video: !!k.isVideo,
        p_status: k.status || null, p_at: new Date(k.date || Date.now()).toISOString(), p_jid: jid, p_pn: pn || null });
      let err = error;
      if (err && /p_jid|p_pn|function|schema cache/i.test(err.message)) {   // database belum update-1.43 → cara lama
        ({ error: err } = await db.rpc('wa_telepon', { p_session: ent.id, p_call_id: k.id, p_phone: phone || from.split('@')[0].split(':')[0], p_video: !!k.isVideo,
          p_status: k.status || null, p_at: new Date(k.date || Date.now()).toISOString() }));
      }
      if (err) say('Catat telepon gagal:', err.message);
    }
  });
  // sebagian penghapusan datang sebagai pembaruan status pesan (REVOKE)
  sock.ev.on('messages.update', async (list) => {
    ent.akhir = Date.now();
    for (const u of list || []) {
      if (u?.update?.messageStubType === 1 && u.key?.id && u.key.remoteJid && !u.key.remoteJid.endsWith('@g.us')) {
        await catatPerubahan(ent, u.key.remoteJid, { jenis: 'hapus', target: u.key.id }, Date.now());
      }
    }
  });
  // riwayat singkat saat pertama tersambung: kode di chat 7 hari terakhir ikut tercatat
  sock.ev.on('messaging-history.set', async ({ messages, contacts }) => {
    await simpanKontak(ent, contacts);
    for (const m of messages || []) await proses(ent, m);
  });
  // nama kontak yang disimpan / diganti CS di HP
  sock.ev.on('contacts.upsert', (list) => simpanKontak(ent, list));
  sock.ev.on('contacts.update', (list) => simpanKontak(ent, list));
}

// kirim nama kontak HP CS ke database (prioritas di atas nama profil WA, di bawah nama yang diubah di aplikasi)
async function simpanKontak(ent, list) {
  const items = (list || []).map(kontakDariBaileys).filter(Boolean);
  for (let i = 0; i < items.length; i += 300) {
    const { data, error } = await db.rpc('wa_kontak', { p_session: ent.id, p_items: items.slice(i, i + 300) });
    if (error) { say('Simpan nama kontak gagal:', error.message); return; }
    if (data) say(`[${ent.id.slice(0, 8)}] ${data} nama kontak diperbarui`);
  }
}

async function hentikan(id, logout = false) {
  const ent = socks.get(id);
  if (!ent) return;
  ent.stop = true;
  socks.delete(id);
  try { if (logout) await ent.sock?.logout(); else ent.sock?.end(undefined); } catch { /* abaikan */ }
}

// ---------------------------------------------------------------- loop: ikuti perintah dari dashboard
let cekJalan = false;
async function cekSesi() {
  if (cekJalan) return;
  cekJalan = true;
  try {
    const [{ data: rows, error }, { data: tenants }] = await Promise.all([
      db.from('wa_sessions').select('*'),
      db.from('tenants').select('id, prefix'),
    ]);
    if (error) { say('Gagal membaca wa_sessions:', error.message); return; }
    (tenants || []).forEach((t) => prefixOf.set(t.id, (t.prefix || '').toUpperCase()));
    const ada = new Set((rows || []).map((r) => r.id));

    for (const id of [...socks.keys()]) if (!ada.has(id)) { await hentikan(id, true); hapusFolder(id); say(`Sesi ${id} dihapus`); }

    for (const r of rows || []) {
      if (r.perintah === 'logout') {
        await hentikan(r.id, true); hapusFolder(r.id);
        await upd(r.id, { status: 'keluar', perintah: null, qr: null, info: 'Diputuskan dari dashboard' });
        continue;
      }
      if (r.perintah === 'restart') {
        await hentikan(r.id, false);
        if (r.status !== 'terhubung') hapusFolder(r.id);
        await upd(r.id, { status: 'baru', perintah: null, qr: null, info: 'Menyiapkan QR…' });
        await mulai({ ...r, status: 'baru' });
        continue;
      }
      if (!['keluar', 'error'].includes(r.status) && !socks.has(r.id)) await mulai(r);
    }
  } finally { cekJalan = false; }
}

let mintaTerakhir = null;
async function detak() {
  await db.from('gateway_status').upsert({ id: 1, versi: VERSI, last_seen: new Date().toISOString() });
  // tombol "Update gateway sekarang" di menu Super Admin
  const { data: gs } = await db.from('gateway_status').select('minta_update').eq('id', 1).maybeSingle();
  if (gs?.minta_update) {
    if (mintaTerakhir === null) mintaTerakhir = gs.minta_update;           // permintaan lama sebelum gateway menyala: abaikan
    else if (gs.minta_update !== mintaTerakhir) { mintaTerakhir = gs.minta_update; say('Update diminta dari Super Admin'); updater.cek({ paksa: true }); }
  } else if (mintaTerakhir === null) mintaTerakhir = '';
  const hidup = [...socks.values()].filter((e) => e.sock?.user).map((e) => e.id);
  if (hidup.length) await db.from('wa_sessions').update({ last_seen: new Date().toISOString() }).in('id', hidup);
  // waktu pesan terakhir yang diterima tiap nomor → dasar tanda "Diam" di aplikasi & Telegram
  for (const e of socks.values()) {
    if (e.pesanAt && e.pesanAt !== e.pesanTerkirim) {
      const { error } = await db.from('wa_sessions').update({ pesan_at: new Date(e.pesanAt).toISOString() }).eq('id', e.id);
      if (!error) e.pesanTerkirim = e.pesanAt;
    }
  }
}

// ---------------------------------------------------------------- penjaga sesi "diam"
// v1.8.3: kadang sambungan WhatsApp tetap "terhubung" tapi pesan berhenti masuk.
// Sambung ulang otomatis bila 2 jam tanpa pesan sama sekali, dan setiap 6 jam sekali.
// Saat tersambung ulang, WhatsApp mengirim pesan yang tertunda, jadi chat yang terlewat ikut tercatat.
const SEPI = 2 * 3600e3, SEGAR = 6 * 3600e3;
function jagaSesi() {
  const now = Date.now();
  for (const ent of socks.values()) {
    if (ent.stop || !ent.sock?.user) continue;
    const sepi = now - ent.akhir > SEPI, lama = now - ent.mulai > SEGAR;
    if (!sepi && !lama) continue;
    say(`[${nm(ent)}] ${sepi ? 'tidak ada pesan 2 jam' : 'penyegaran rutin 6 jam'} → sambung ulang`);
    catat(sepi ? 'peringatan' : 'info', sepi ? 'Tidak ada pesan 2 jam → sambung ulang otomatis' : 'Penyegaran rutin 6 jam → sambung ulang', ent);
    ent.akhir = now; ent.mulai = now; ent.disegarkan = true; segarIds.add(ent.id);
    try { ent.sock.end(undefined); } catch { /* close → cekSesi menyambung lagi */ }
  }
}

say(`Aventra WA Gateway v${VERSI} berjalan. Folder sesi: ${SESSION_DIR}`);
if (!GW_SECRET) say('Peringatan: GATEWAY_SECRET kosong → event Lead tidak dikirim dari gateway.');
await detak().catch((e) => say('Gagal detak:', e.message));
catat('info', `Gateway v${VERSI} menyala`);
const bersihLog = () => db.from('gateway_log').delete().lt('at', new Date(Date.now() - 7 * 864e5).toISOString()).then(() => {}, () => {});
bersihLog(); setInterval(bersihLog, 6 * 3600e3);
await cekSesi().catch((e) => say('Gagal cek sesi:', e.message));
setInterval(() => cekSesi().catch((e) => say('Gagal cek sesi:', e.message)), 5000);
setInterval(() => detak().catch(() => {}), 30000);
setInterval(jagaSesi, 5 * 60e3);
// hapus isi chat yang melewati "lama simpan" tiap bisnis (default 60 hari), tiap 6 jam
const bersihkan = () => db.rpc('wa_bersihkan').then(({ data, error }) => { if (error) say('Pembersihan inbox gagal:', error.message); else if (data) say(`Inbox: ${data} data lama dihapus`); });
bersihkan(); setInterval(bersihkan, 6 * 3600e3);
// update otomatis dari app.aventra.id/app/gateway/ (matikan dengan AUTO_UPDATE=off)
const updater = mulaiUpdater({ versi: VERSI, say, onUpdate: async () => { for (const id of [...socks.keys()]) await hentikan(id, false); } });
// notifikasi Telegram (opsional, isi TELEGRAM_BOT_TOKEN di .env)
mulaiTelegram({ db, token: (process.env.TELEGRAM_BOT_TOKEN || '').trim(), say });

const keluar = async () => { say('Berhenti…'); for (const id of [...socks.keys()]) await hentikan(id, false); process.exit(0); };
process.on('SIGINT', keluar);
process.on('SIGTERM', keluar);
process.on('unhandledRejection', (e) => say('Error tak tertangani:', e?.message || e));
