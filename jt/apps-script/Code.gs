/**
 * Jurnal Trading — server Google Spreadsheet (Google Apps Script)
 *
 * CARA PASANG (sekali saja):
 * 1. Buat Google Spreadsheet baru, beri nama misalnya "Jurnal Trading".
 * 2. Menu Ekstensi > Apps Script. Hapus isi Code.gs, tempel SELURUH file ini.
 * 3. Ganti KUNCI di bawah dengan kata sandi kamu sendiri (bebas, minimal 8 huruf).
 * 4. Klik Simpan, lalu Terapkan (Deploy) > Deployment baru > jenis: Aplikasi web.
 *      - Jalankan sebagai: Saya
 *      - Yang memiliki akses: Siapa saja
 *    Klik Terapkan, izinkan akses (Advanced > Go to ... > Allow).
 * 5. Salin "URL aplikasi web" (berakhiran /exec) ke aplikasi Jurnal Trading > Setelan,
 *    bersama KUNCI yang sama.
 * Kalau kode ini diubah lagi: Terapkan > Kelola deployment > edit (ikon pensil) > Versi: Baru > Terapkan.
 *
 * Foto disimpan di Google Drive (folder "Jurnal Trading - Foto"), bisa dilihat lewat link.
 */

const KUNCI = 'ganti-kunci-ini';          // <-- GANTI dengan kata sandimu sendiri
const SHEET = 'Jurnal';
const FOLDER = 'Jurnal Trading - Foto';
const KOLOM = ['No', 'Tanggal', 'Hari', 'Jam', 'Pair', 'Posisi', 'M15', 'M5', 'Konfirmasi',
  'Entry', 'SL', 'TP1', 'TP2', 'TP3', 'Lot', 'Hasil', 'PL', 'RR', 'Catatan',
  'FotoEntry', 'FotoHasil', 'ID', 'Dibuat', 'Diubah'];

function doGet(e) {
  return out({ ok: true, app: 'jurnal-trading', pesan: 'Server jalan. Pakai dari aplikasi.' });
}

function doPost(e) {
  try {
    const req = JSON.parse(e.postData.contents || '{}');
    if (req.key !== KUNCI) return out({ ok: false, error: 'Kunci salah' });
    const a = req.action;
    if (a === 'ping') return out({ ok: true, pesan: 'Terhubung', sheet: SpreadsheetApp.getActive().getName() });
    if (a === 'list') return out({ ok: true, rows: list() });
    if (a === 'save') return out({ ok: true, row: save(req.data || {}) });
    if (a === 'delete') return out({ ok: true, deleted: hapus(req.id) });
    if (a === 'upload') return out(Object.assign({ ok: true }, upload(req.name, req.mime, req.data)));
    return out({ ok: false, error: 'Aksi tidak dikenal: ' + a });
  } catch (err) {
    return out({ ok: false, error: String(err && err.message || err) });
  }
}

function out(o) {
  return ContentService.createTextOutput(JSON.stringify(o)).setMimeType(ContentService.MimeType.JSON);
}

function sheet() {
  const ss = SpreadsheetApp.getActive();
  let sh = ss.getSheetByName(SHEET);
  if (!sh) {
    sh = ss.insertSheet(SHEET);
    sh.getRange(1, 1, 1, KOLOM.length).setValues([KOLOM]).setFontWeight('bold').setBackground('#26348B').setFontColor('#FFFFFF');
    sh.setFrozenRows(1);
  }
  return sh;
}

function list() {
  const sh = sheet();
  const n = sh.getLastRow();
  if (n < 2) return [];
  const head = sh.getRange(1, 1, 1, KOLOM.length).getValues()[0];
  const vals = sh.getRange(2, 1, n - 1, KOLOM.length).getValues();
  const tz = Session.getScriptTimeZone();
  return vals.filter(r => r[21]).map(r => {
    const o = {};
    head.forEach((h, i) => {
      let v = r[i];
      if (v instanceof Date) v = (h === 'Jam') ? Utilities.formatDate(v, tz, 'HH:mm') : Utilities.formatDate(v, tz, h === 'Tanggal' ? 'yyyy-MM-dd' : 'yyyy-MM-dd HH:mm');
      o[h] = v;
    });
    return o;
  });
}

function save(d) {
  const lock = LockService.getScriptLock();
  lock.waitLock(20000);
  try {
    const sh = sheet();
    const n = sh.getLastRow();
    const now = new Date();
    let rowIdx = -1, no = 0, dibuat = now;
    if (n >= 2) {
      const ids = sh.getRange(2, 22, n - 1, 1).getValues();
      const nos = sh.getRange(2, 1, n - 1, 1).getValues();
      nos.forEach(x => { const v = Number(x[0]) || 0; if (v > no) no = v; });
      if (d.ID) ids.forEach((x, i) => { if (x[0] === d.ID) rowIdx = i + 2; });
    }
    let rec;
    if (rowIdx > 0) {
      const old = sh.getRange(rowIdx, 1, 1, KOLOM.length).getValues()[0];
      rec = KOLOM.map((k, i) => (k in d) ? d[k] : old[i]);
      rec[0] = old[0]; rec[21] = old[21]; rec[22] = old[22]; rec[23] = now;
      sh.getRange(rowIdx, 1, 1, KOLOM.length).setValues([rec]);
    } else {
      rec = KOLOM.map(k => (k in d) ? d[k] : '');
      rec[0] = no + 1;                                  // nomor otomatis
      rec[21] = Utilities.getUuid();
      rec[22] = dibuat; rec[23] = now;
      sh.appendRow(rec);
      rowIdx = sh.getLastRow();
    }
    sh.getRange(rowIdx, 2).setNumberFormat('yyyy-mm-dd');
    sh.getRange(rowIdx, 4).setNumberFormat('@');
    const o = {}; KOLOM.forEach((k, i) => o[k] = rec[i]);
    o.Dibuat = String(o.Dibuat); o.Diubah = String(o.Diubah);
    return o;
  } finally {
    lock.releaseLock();
  }
}

function hapus(id) {
  const sh = sheet();
  const n = sh.getLastRow();
  if (n < 2 || !id) return false;
  const ids = sh.getRange(2, 22, n - 1, 1).getValues();
  for (let i = ids.length - 1; i >= 0; i--) if (ids[i][0] === id) { sh.deleteRow(i + 2); return true; }
  return false;
}

function folder() {
  const it = DriveApp.getFoldersByName(FOLDER);
  return it.hasNext() ? it.next() : DriveApp.createFolder(FOLDER);
}

function upload(name, mime, b64) {
  const blob = Utilities.newBlob(Utilities.base64Decode(b64), mime || 'image/jpeg', name || ('foto-' + Date.now() + '.jpg'));
  const f = folder().createFile(blob);
  f.setSharing(DriveApp.Access.ANYONE_WITH_LINK, DriveApp.Permission.VIEW);
  return { id: f.getId(), url: 'https://drive.google.com/file/d/' + f.getId() + '/view' };
}
