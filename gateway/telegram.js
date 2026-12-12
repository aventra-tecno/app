// Notifikasi Telegram — token bot diambil dari menu Super Admin (tabel app_secrets),
// cadangan: TELEGRAM_BOT_TOKEN di .env. Token dicek ulang tiap 1 menit (ganti token tanpa restart).
// 1. Menghubungkan: pengguna/grup mengirim "/start KODE" ke bot (kode dari Pengaturan › Notifikasi)
// 2. Mengirim: temuan Pantau, nomor WA terputus/tersambung lagi, chat belum dibalas > X menit
const API = 'https://api.telegram.org/bot';
const h = (s) => String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
const potong = (s, n) => { s = String(s ?? '').replace(/\s+/g, ' ').trim(); return s.length > n ? s.slice(0, n - 1) + '…' : s; };
const jam = (iso) => new Date(iso).toLocaleString('id-ID', { timeZone: 'Asia/Jakarta', day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit' });

export function mulaiTelegram({ db, token: tokenEnv, say }) {
  let token = '';
  let offset = 0;
  let botName = null;

  async function tg(method, body) {
    const r = await fetch(API + token + '/' + method, {
      method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body || {}),
      signal: AbortSignal.timeout(40000),
    });
    const j = await r.json().catch(() => ({}));
    if (!j.ok) { const e = new Error(j.description || 'HTTP ' + r.status); e.code = j.error_code || r.status; throw e; }
    return j.result;
  }

  async function kirim(chatId, html) {
    try {
      await tg('sendMessage', { chat_id: chatId, text: html, parse_mode: 'HTML', disable_web_page_preview: true });
      return true;
    } catch (e) {
      // bot diblokir / dikeluarkan dari grup → matikan tujuan ini
      if (e.code === 403 || /chat not found|kicked|blocked/i.test(e.message)) {
        await db.from('telegram_tujuan').update({ aktif: false }).eq('chat_id', String(chatId));
        say(`Telegram: tujuan ${chatId} dimatikan (${e.message})`);
      } else say('Telegram: gagal kirim:', e.message);
      return false;
    }
  }

  // kirim ke semua tujuan aktif sebuah bisnis
  const tujuanCache = new Map();
  async function kirimBisnis(tenantId, html) {
    let t = tujuanCache.get(tenantId);
    if (!t || Date.now() - t.at > 60000) {
      const { data } = await db.from('telegram_tujuan').select('chat_id').eq('tenant_id', tenantId).eq('aktif', true);
      t = { at: Date.now(), ids: (data || []).map((x) => x.chat_id) };
      tujuanCache.set(tenantId, t);
    }
    let ok = false;
    for (const id of t.ids) ok = (await kirim(id, html)) || ok;
    return { ada: t.ids.length > 0, ok };
  }

  // ---------------------------------------------------- menerima pesan ke bot
  async function terima() {
    try {
      const upd = await tg('getUpdates', { offset, timeout: 25, allowed_updates: ['message'] });
      for (const u of upd) {
        offset = u.update_id + 1;
        const m = u.message;
        if (!m?.text) continue;
        const chatId = String(m.chat.id);
        const nama = m.chat.title || [m.chat.first_name, m.chat.last_name].filter(Boolean).join(' ') || m.chat.username || chatId;
        const teks = m.text.trim();
        const kode = (teks.match(/^\/start(?:@\w+)?\s+(\S+)/i)?.[1] || teks.match(/^(AV[0-9A-F]{8})$/i)?.[1] || '').toUpperCase();
        if (kode) {
          const { data, error } = await db.rpc('tg_hubungkan', { p_kode: kode, p_chat_id: chatId, p_nama: nama });
          if (error) { say('Telegram: gagal menghubungkan:', error.message); continue; }
          tujuanCache.clear();
          await kirim(chatId, data
            ? `✅ Terhubung ke <b>${h(data)}</b> (Aventra Leads).\nNotifikasi akan dikirim ke chat ini. Ketik /stop untuk berhenti.`
            : '❌ Kode tidak dikenal. Ambil kode terbaru di Aventra Leads › Pengaturan › Notifikasi.');
          if (data) say(`Telegram: ${nama} terhubung ke ${data}`);
        } else if (/^\/stop/i.test(teks)) {
          await db.from('telegram_tujuan').update({ aktif: false }).eq('chat_id', chatId);
          tujuanCache.clear();
          await kirim(chatId, '🔕 Notifikasi dihentikan. Kirim ulang /start KODE untuk menyalakan lagi.');
        } else if (/^\/start/i.test(teks) && m.chat.type === 'private') {
          await kirim(chatId, 'Halo! Untuk menerima notifikasi, buka Aventra Leads › Pengaturan › Notifikasi lalu klik tombol <b>Hubungkan Telegram</b>.');
        }
      }
    } catch (e) {
      if (!token) { menerima = false; return; }
      if (e.code === 409) say('Telegram: token ini sedang dipakai program lain (webhook / gateway kedua).');
      else if (e.code === 401) { say('Telegram: token bot salah. Perbaiki di menu Super Admin › Bot Telegram.'); menerima = false; return; }
      else if (e.name !== 'TimeoutError') say('Telegram: gagal menerima:', e.message);
      await new Promise((r) => setTimeout(r, 5000));
    }
    if (token) setImmediate(terima); else menerima = false;
  }
  let menerima = false;

  // ---------------------------------------------------- notifikasi
  const cfgOf = (t) => ({ pantau: true, putus: true, lambat_menit: 0, ...(t?.notif_cfg || {}) });
  const pro = (t) => t?.plan === 'pro' && (!t.plan_until || new Date(t.plan_until) > new Date());
  let jalan = false;

  async function periksa() {
    if (jalan || !token) return;
    jalan = true;
    try {
      const { data: tujuan } = await db.from('telegram_tujuan').select('tenant_id').eq('aktif', true);
      const ids = [...new Set((tujuan || []).map((x) => x.tenant_id))];
      if (!ids.length) return;
      const [{ data: tenants }, { data: nomor }] = await Promise.all([
        db.from('tenants').select('id, nama, plan, plan_until, notif_cfg').in('id', ids),
        db.from('wa_numbers').select('id, label').in('tenant_id', ids),
      ]);
      const T = new Map((tenants || []).map((t) => [t.id, t]));
      const label = new Map((nomor || []).map((n) => [n.id, n.label]));

      // 1) temuan Pantau (hanya yang baru, maks 2 jam ke belakang)
      const { data: temuan } = await db.from('pantau_temuan')
        .select('id, tenant_id, aturan_nama, wa_number_id, phone, nama, from_me, teks, cocok, at')
        .in('tenant_id', ids).is('notif_at', null).gte('at', new Date(Date.now() - 2 * 3600e3).toISOString())
        .order('at').limit(60);
      const perT = new Map();
      for (const x of temuan || []) (perT.get(x.tenant_id) || perT.set(x.tenant_id, []).get(x.tenant_id)).push(x);
      for (const [tid, list] of perT) {
        const t = T.get(tid);
        if (cfgOf(t).pantau && pro(t)) {
          const baris = list.slice(0, 8).map((x) =>
            `• <b>${h(x.aturan_nama || 'Aturan')}</b> · ${h(label.get(x.wa_number_id) || '-')} · ${x.from_me ? 'CS' : 'pelanggan'}\n` +
            `  ${h(x.nama || x.phone || 'tanpa nama')} · ${jam(x.at)}\n  “${h(potong(x.teks, 140))}”`);
          const lebih = list.length > 8 ? `\n…dan ${list.length - 8} temuan lain.` : '';
          await kirimBisnis(tid, `🚨 <b>Pantau Chat · ${h(t.nama)}</b>\n${list.length} temuan baru:\n\n${baris.join('\n\n')}${lebih}\n\nTinjau di menu Pantau Chat.`);
        }
        await db.from('pantau_temuan').update({ notif_at: new Date().toISOString() }).in('id', list.map((x) => x.id));
      }

      // 2) nomor WA terputus / tersambung lagi
      const { data: sesi } = await db.from('wa_sessions').select('id, tenant_id, label, phone, status, info, last_seen, notif_putus_at').in('tenant_id', ids);
      for (const s of sesi || []) {
        const t = T.get(s.tenant_id);
        const lama = !s.last_seen || Date.now() - new Date(s.last_seen) > 5 * 60e3;
        const putus = ['keluar', 'error'].includes(s.status) || (s.status === 'terputus' && lama);
        const nama = h(s.label || s.phone || 'Nomor WA');
        if (putus && !s.notif_putus_at) {
          if (cfgOf(t).putus) await kirimBisnis(s.tenant_id, `⚠️ <b>${nama}</b> (${h(t?.nama)}) terputus dari gateway.\n${h(s.info || '')}\nChat baru TIDAK tercatat sampai disambungkan lagi (Pengaturan › Nomor WA & Scan QR).`);
          await db.from('wa_sessions').update({ notif_putus_at: new Date().toISOString() }).eq('id', s.id);
        } else if (s.status === 'terhubung' && s.notif_putus_at) {
          if (cfgOf(t).putus) await kirimBisnis(s.tenant_id, `✅ <b>${nama}</b> (${h(t?.nama)}) tersambung lagi.`);
          await db.from('wa_sessions').update({ notif_putus_at: null }).eq('id', s.id);
        }
      }

      // 3) chat belum dibalas lebih dari X menit (24 jam terakhir)
      for (const t of tenants || []) {
        const menit = Number(cfgOf(t).lambat_menit) || 0;
        if (menit < 5 || !pro(t)) continue;
        const batas = new Date(Date.now() - menit * 60e3).toISOString();
        const { data: chats } = await db.from('wa_chats')
          .select('id, nama, phone, wa_number_id, last_text, last_at, notif_lambat_at')
          .eq('tenant_id', t.id).eq('last_from_me', false).lt('last_at', batas)
          .gte('last_at', new Date(Date.now() - 24 * 3600e3).toISOString()).order('last_at').limit(100);
        const baru = (chats || []).filter((c) => !c.notif_lambat_at || new Date(c.notif_lambat_at) < new Date(c.last_at));
        if (!baru.length) continue;
        const baris = baru.slice(0, 10).map((c) =>
          `• ${h(c.nama || c.phone || 'tanpa nama')} · ${h(label.get(c.wa_number_id) || '-')} · sejak ${jam(c.last_at)}\n  “${h(potong(c.last_text, 80))}”`);
        const lebih = baru.length > 10 ? `\n…dan ${baru.length - 10} chat lain.` : '';
        await kirimBisnis(t.id, `⏰ <b>${baru.length} chat belum dibalas &gt; ${menit} menit</b> · ${h(t.nama)}\n\n${baris.join('\n')}${lebih}`);
        await db.from('wa_chats').update({ notif_lambat_at: new Date().toISOString() }).in('id', baru.map((c) => c.id));
      }
    } catch (e) {
      say('Telegram: gagal memeriksa notifikasi:', e.message);
    } finally { jalan = false; }
  }

  // ambil token (Super Admin → .env), mulai / ganti bot bila berubah
  let berjalan = false;
  async function cekToken() {
    let baru = '';
    try {
      const { data } = await db.from('app_secrets').select('nilai').eq('kunci', 'telegram_bot_token').maybeSingle();
      baru = (data?.nilai || '').trim();
    } catch { /* tabel belum ada (update-1.24 belum dijalankan) */ }
    baru = baru || tokenEnv || '';
    if (baru === token) return;
    token = baru; offset = 0;
    if (!token) { say('Telegram: token bot kosong → notifikasi Telegram mati.'); await db.from('gateway_status').upsert({ id: 1, bot: null }); return; }
    try {
      const me = await tg('getMe');
      botName = me.username;
      say(`Telegram: bot @${botName} aktif`);
      await db.from('gateway_status').upsert({ id: 1, bot: botName });
      await tg('deleteWebhook', {}).catch(() => {});
      if (!menerima) { menerima = true; terima(); }
      if (!berjalan) { berjalan = true; setTimeout(periksa, 10000); setInterval(periksa, 60000); }
    } catch (e) {
      say('Telegram: token tidak bisa dipakai:', e.message);
      await db.from('gateway_status').upsert({ id: 1, bot: null });
    }
  }
  cekToken();
  setInterval(cekToken, 60000);
}
