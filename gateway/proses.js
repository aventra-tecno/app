// Aventra WA Gateway · fungsi murni untuk membaca pesan Baileys (bisa diuji tanpa WhatsApp)
export const ALPHA = '[ABCDEFGHJKLMNPQRSTUVWXYZ23456789]{6}';

// isi teks dari berbagai jenis pesan
export function teksPesan(m) {
  const msg = m?.message || {};
  const inner = msg.ephemeralMessage?.message || msg.viewOnceMessage?.message || msg.viewOnceMessageV2?.message || msg.documentWithCaptionMessage?.message || msg;
  return inner.conversation || inner.extendedTextMessage?.text || inner.imageMessage?.caption || inner.videoMessage?.caption
    || inner.documentMessage?.caption || inner.buttonsResponseMessage?.selectedDisplayText || inner.listResponseMessage?.title || '';
}

// contextInfo (berisi data iklan CTWA bila chat dari iklan)
export function konteks(m) {
  const msg = m?.message || {};
  const inner = msg.ephemeralMessage?.message || msg;
  for (const v of Object.values(inner)) if (v && typeof v === 'object' && v.contextInfo) return v.contextInfo;
  return null;
}

// data iklan Click to WhatsApp (externalAdReply: sourceId = ID iklan, ctwaClid = ID klik)
export function iklanCtwa(m) {
  const ci = konteks(m);
  const ad = ci?.externalAdReply;
  if (!ad && ci?.conversionSource !== 'FB_Ads' && !ci?.ctwaPayload) return null;
  const id = ad?.sourceId ? String(ad.sourceId) : '';
  const clid = ad?.ctwaClid ? String(ad.ctwaClid) : '';
  if (!id && !clid && ci?.conversionSource !== 'FB_Ads') return null;
  return { ad_id: id, judul: ad?.title || ad?.body || '', ctwa_clid: clid, url: ad?.sourceUrl || '' };
}

const digits = (jid) => { const x = /^(\d{8,15})(?::\d+)?@s\.whatsapp\.net$/.exec(jid || ''); return x ? x[1] : ''; };

// nomor pengirim: jid biasa, atau jid alternatif bila WhatsApp memakai LID (ID tersamar)
export function nomorPengirim(m) {
  const k = m?.key || {};
  return digits(k.remoteJid) || digits(k.remoteJidAlt) || digits(k.senderPn) || digits(k.participantPn) || digits(k.participantAlt) || '';
}

// chat yang tidak disimpan sama sekali: grup, status, newsletter, broadcast
export function bukanChatPribadi(m) {
  const j = m?.key?.remoteJid || '';
  return !j || j.endsWith('@g.us') || j === 'status@broadcast' || j.endsWith('@newsletter') || j.endsWith('@broadcast');
}
// pesan yang tidak dibaca untuk kode/iklan: dari diri sendiri (CS) + semua yang bukan chat pribadi
export function abaikan(m) {
  return !!m?.key?.fromMe || bukanChatPribadi(m);
}

// jenis pesan untuk Inbox; null = bukan pesan yang perlu disimpan (reaksi, hapus, edit, sistem)
export function jenisPesan(m) {
  const msg = m?.message;
  if (!msg) return null;
  const inner = msg.ephemeralMessage?.message || msg.viewOnceMessage?.message || msg.viewOnceMessageV2?.message || msg.documentWithCaptionMessage?.message || msg;
  if (inner.conversation || inner.extendedTextMessage) return 'teks';
  if (inner.imageMessage) return 'foto';
  if (inner.videoMessage || inner.ptvMessage) return 'video';
  if (inner.audioMessage) return 'suara';
  if (inner.documentMessage) return 'dokumen';
  if (inner.stickerMessage) return 'stiker';
  if (inner.locationMessage || inner.liveLocationMessage) return 'lokasi';
  if (inner.contactMessage || inner.contactsArrayMessage) return 'kontak';
  if (inner.buttonsResponseMessage || inner.listResponseMessage || inner.templateButtonReplyMessage) return 'teks';
  if (inner.protocolMessage || inner.reactionMessage || inner.senderKeyDistributionMessage || inner.pollUpdateMessage || inner.messageContextInfo && Object.keys(inner).length === 1) return null;
  return 'lainnya';
}

// cari kode promo untuk awalan-awalan bisnis (mis. ['MR','KH'])
export function cariKode(teks, prefixes) {
  if (!teks || !prefixes?.length) return [];
  const re = new RegExp(`\\b(${prefixes.map((p) => p.replace(/[^A-Z]/g, '')).join('|')})-${ALPHA}\\b`, 'g');
  return [...new Set((teks.toUpperCase().match(re) || []))];
}

// nomor WhatsApp akun ini (CS) dari sock.user.id = '62857xxx:12@s.whatsapp.net'
export const nomorSaya = (id) => (/^(\d{8,15})/.exec(id || '') || [])[1] || '';

// nama kontak yang disimpan CS di HP (Baileys: contact.name), dengan nomor dari id / phoneNumber
export function kontakDariBaileys(c) {
  const nama = (c?.name || '').trim();
  if (!nama) return null;
  const phone = digits(c.phoneNumber) || digits(c.id) || digits(c.jid) || (/^\d{8,15}$/.test(c.phoneNumber || '') ? c.phoneNumber : '');
  return phone ? { phone, nama } : null;
}

// pesan "dihapus untuk semua" / "diedit": { jenis: 'hapus'|'edit', target: id pesan asli, teks? }
export function perubahanPesan(m) {
  const msg = m?.message;
  const pm = msg?.protocolMessage || msg?.ephemeralMessage?.message?.protocolMessage
    || msg?.editedMessage?.message?.protocolMessage;
  if (!pm?.key?.id) return null;
  const tipe = typeof pm.type === 'string' ? pm.type : Number(pm.type);
  if (tipe === 0 || tipe === 'REVOKE') return { jenis: 'hapus', target: pm.key.id };
  if (tipe === 14 || tipe === 'MESSAGE_EDIT') {
    const teks = teksPesan({ message: pm.editedMessage || {} });
    return teks ? { jenis: 'edit', target: pm.key.id, teks } : null;
  }
  return null;
}
