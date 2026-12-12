// Tes fungsi pembaca pesan: node test-proses.js
import assert from 'node:assert/strict';
import { teksPesan, iklanCtwa, nomorPengirim, abaikan, bukanChatPribadi, jenisPesan, cariKode, nomorSaya, kontakDariBaileys, perubahanPesan } from './proses.js';

const biasa = { key: { remoteJid: '6281234567890@s.whatsapp.net', fromMe: false }, pushName: 'Budi', message: { conversation: 'Halo Mahyra, saya mau pesan. Kode promo: MR-6JDANQ (bonus 15 menit)' } };
assert.equal(teksPesan(biasa).includes('MR-6JDANQ'), true);
assert.deepEqual(cariKode(teksPesan(biasa), ['MR', 'KH']), ['MR-6JDANQ']);
assert.equal(nomorPengirim(biasa), '6281234567890');
assert.equal(abaikan(biasa), false);

const lid = { key: { remoteJid: '123456789012345@lid', remoteJidAlt: '6289911112222@s.whatsapp.net' }, message: { extendedTextMessage: { text: 'kode kh-ab23cd ya' } } };
assert.equal(nomorPengirim(lid), '6289911112222');
assert.deepEqual(cariKode(teksPesan(lid), ['MR', 'KH']), ['KH-AB23CD']);

const ctwa = { key: { remoteJid: '6285511112222@s.whatsapp.net' }, message: { extendedTextMessage: { text: 'Halo, saya mau pijat', contextInfo: { conversionSource: 'FB_Ads', externalAdReply: { sourceId: '120219999', ctwaClid: 'ARabc123', title: 'Pijat Panggilan Surabaya', sourceUrl: 'https://fb.me/x' } } } } };
assert.deepEqual(iklanCtwa(ctwa), { ad_id: '120219999', judul: 'Pijat Panggilan Surabaya', ctwa_clid: 'ARabc123', url: 'https://fb.me/x' });
assert.equal(iklanCtwa(biasa), null);

assert.equal(abaikan({ key: { remoteJid: '1203630@g.us' } }), true);
assert.equal(abaikan({ key: { remoteJid: '628@s.whatsapp.net', fromMe: true } }), true);
assert.equal(abaikan({ key: { remoteJid: 'status@broadcast' } }), true);
assert.deepEqual(cariKode('contoh MR-ZZZ', ['MR']), []);
assert.deepEqual(cariKode('MR-I0OL11', ['MR']), []);          // huruf I/O & angka 0/1 tidak dipakai di kode
assert.equal(nomorSaya('6285778082138:12@s.whatsapp.net'), '6285778082138');
// Inbox: jenis pesan & chat pribadi
assert.equal(jenisPesan(biasa), 'teks');
assert.equal(jenisPesan(ctwa), 'teks');
assert.equal(jenisPesan({ message: { imageMessage: { caption: 'x' } } }), 'foto');
assert.equal(jenisPesan({ message: { audioMessage: {} } }), 'suara');
assert.equal(jenisPesan({ message: { reactionMessage: { text: '👍' } } }), null);
assert.equal(jenisPesan({ message: { protocolMessage: { type: 0 } } }), null);
assert.equal(jenisPesan({}), null);
assert.equal(bukanChatPribadi({ key: { remoteJid: '628@s.whatsapp.net', fromMe: true } }), false);
assert.equal(bukanChatPribadi({ key: { remoteJid: '1203630@g.us' } }), true);
// nama kontak dari HP CS
assert.deepEqual(kontakDariBaileys({ id: '6281234567890@s.whatsapp.net', name: 'Bu Rina', notify: 'Rina' }), { phone: '6281234567890', nama: 'Bu Rina' });
assert.deepEqual(kontakDariBaileys({ id: '1234@lid', phoneNumber: '6289911112222@s.whatsapp.net', name: 'Pak Dodo' }), { phone: '6289911112222', nama: 'Pak Dodo' });
assert.equal(kontakDariBaileys({ id: '6281@s.whatsapp.net', notify: 'Profil saja' }), null);
assert.equal(kontakDariBaileys({ id: '1234@lid', name: 'Tanpa nomor' }), null);
// pesan dihapus / diedit
assert.deepEqual(perubahanPesan({ message: { protocolMessage: { type: 0, key: { id: 'ABC' } } } }), { jenis: 'hapus', target: 'ABC' });
assert.deepEqual(perubahanPesan({ message: { protocolMessage: { type: 14, key: { id: 'X1' }, editedMessage: { conversation: 'rek ganti 123' } } } }), { jenis: 'edit', target: 'X1', teks: 'rek ganti 123' });
assert.equal(perubahanPesan({ message: { conversation: 'halo' } }), null);
assert.equal(perubahanPesan({ message: { protocolMessage: { type: 3, key: { id: 'Z' } } } }), null);
console.log('Semua tes proses.js lulus ✓');
