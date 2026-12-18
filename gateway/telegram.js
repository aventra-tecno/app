// Notifikasi Telegram — token bot diambil dari menu Super Admin (tabel app_secrets),
// cadangan: TELEGRAM_BOT_TOKEN di .env. Token dicek ulang tiap 1 menit (ganti token tanpa restart).
// 1. Menghubungkan: pengguna/grup mengirim "/start KODE" ke bot (kode dari Pengaturan › Notifikasi)
// 2. Mengirim: temuan Pantau, nomor WA terputus/tersambung lagi, chat belum dibalas > X menit
// 3. Grup konsultasi (v1.8.0): /start G… → link undangan sekali pakai; langganan habis → dikeluarkan otomatis.
//    Bot harus ADMIN di grup (izin: undang lewat link & blokir anggota). Ketik /idgrup di grup untuk melihat ID-nya.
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
    if (!token) return false;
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
      const upd = await tg('getUpdates', { offset, timeout: 25, allowed_updates: ['message', 'chat_member'] });
      for (const u of upd) {
        offset = u.update_id + 1;
        if (u.chat_member) { await anggotaBerubah(u.chat_member).catch((e) => say('Telegram grup:', e.message)); continue; }
        const m = u.message;
        if (!m?.text) continue;
        const chatId = String(m.chat.id);
        const nama = m.chat.title || [m.chat.first_name, m.chat.last_name].filter(Boolean).join(' ') || m.chat.username || chatId;
        const teks = m.text.trim();
        const kode = (teks.match(/^\/start(?:@\w+)?\s+(\S+)/i)?.[1] || teks.match(/^(AV[0-9A-F]{8})$/i)?.[1] || '').toUpperCase();
        if (/^\/idgrup/i.test(teks)) {
          await kirim(chatId, m.chat.type === 'private' ? 'Ketik /idgrup di dalam grup, bukan di chat pribadi.' : `ID grup ini: <code>${h(chatId)}</code>\nTempel di Aventra › Super Admin › Paket & Harga › Link bonus.`);
        } else if (/^G[0-9A-F]{10}$/.test(kode) && m.chat.type === 'private') {
          await mintaGrup(kode, m.from).catch((e) => { say('Telegram grup:', e.message); kirim(chatId, '❌ Gagal membuat link grup, coba lagi beberapa menit lagi.'); });
        } else if (kode) {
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

  // ---------------------------------------------------- grup konsultasi (keluar otomatis)
  async function cfgGrup() {
    const { data } = await db.from('app_secrets').select('nilai').eq('kunci', 'bonus_cfg').maybeSingle();
    let c = {}; try { c = JSON.parse(data?.nilai || '{}'); } catch { /* abaikan */ }
    return c.grup_jenis === 'telegram' && c.grup_tg_id ? String(c.grup_tg_id).trim() : null;
  }
  const namaTg = (u) => [u?.first_name, u?.last_name].filter(Boolean).join(' ') || (u?.username ? '@' + u.username : String(u?.id || ''));

  async function mintaGrup(kode, from) {
    const grup = await cfgGrup();
    const { data: g } = await db.from('grup_anggota').select('*').eq('kode', kode).maybeSingle();
    if (!g) return kirim(from.id, '❌ Kode tidak dikenal. Klik lagi tombol <b>Gabung grup</b> di Aventra Leads › Pengaturan › Langganan.');
    if (!grup) return kirim(from.id, '❌ Grup belum diatur admin Aventra.');
    const { data: boleh } = await db.rpc('grup_boleh', { p_user: g.user_id });
    if (!boleh) return kirim(from.id, '⛔ Langganan Aventra Leads Anda belum aktif atau paketnya belum termasuk grup konsultasi. Aktifkan di Pengaturan › Langganan.');
    if (g.status === 'bergabung') return kirim(from.id, '✅ Anda sudah tergabung di grup.');
    const r = await tg('createChatInviteLink', { chat_id: grup, name: ('Aventra ' + (g.email || '')).slice(0, 32), member_limit: 1, expire_date: Math.floor(Date.now() / 1000) + 86400 });
    await db.from('grup_anggota').update({ status: 'diundang', link: r.invite_link, tg_user_id: from.id, tg_nama: namaTg(from), diundang_at: new Date().toISOString() }).eq('id', g.id);
    await tg('sendMessage', { chat_id: from.id, parse_mode: 'HTML', text: '👥 <b>Grup konsultasi Aventra Leads</b>\nLink ini khusus untuk Anda, sekali pakai, berlaku 24 jam.\nAnda tetap di grup selama langganan aktif.',
      reply_markup: { inline_keyboard: [[{ text: 'Gabung grup', url: r.invite_link }]] } });
    say(`Telegram grup: link undangan dibuat untuk ${g.email || g.user_id}`);
  }

  async function anggotaBerubah(cm) {
    const grup = await cfgGrup();
    if (!grup || String(cm.chat.id) !== grup) return;
    const u = cm.new_chat_member?.user; const st = cm.new_chat_member?.status;
    if (!u || u.is_bot) return;
    if (['member', 'administrator', 'creator', 'restricted'].includes(st)) {
      const link = cm.invite_link?.invite_link;
      let q = db.from('grup_anggota').select('id').in('status', ['diundang', 'diminta', 'keluar', 'dikeluarkan', 'kedaluwarsa']);
      q = link ? q.eq('link', link) : q.eq('tg_user_id', u.id);
      const { data } = await q.order('diminta_at', { ascending: false }).limit(1);
      if (data?.[0]) await db.from('grup_anggota').update({ status: 'bergabung', tg_user_id: u.id, tg_nama: namaTg(u), gabung_at: new Date().toISOString(), keluar_at: null }).eq('id', data[0].id);
    } else if (st === 'left' || st === 'kicked') {
      await db.from('grup_anggota').update({ status: st === 'left' ? 'keluar' : 'dikeluarkan', keluar_at: new Date().toISOString() })
        .eq('tg_user_id', u.id).eq('status', 'bergabung');
    }
  }

  // langganan habis → keluarkan dari grup (dicek tiap 30 menit)
  let rapih = false;
  async function rapikanGrup() {
    if (!token || rapih) return; rapih = true;
    try {
      const grup = await cfgGrup(); if (!grup) return;
      const { data } = await db.from('grup_anggota').select('id, user_id, status, tg_user_id, link').in('status', ['diundang', 'bergabung']);
      const cek = new Map();
      for (const g of data || []) {
        if (!cek.has(g.user_id)) { const { data: b } = await db.rpc('grup_boleh', { p_user: g.user_id }); cek.set(g.user_id, !!b); }
        if (cek.get(g.user_id)) continue;
        if (g.status === 'diundang') {
          if (g.link) await tg('revokeChatInviteLink', { chat_id: grup, invite_link: g.link }).catch(() => {});
          await db.from('grup_anggota').update({ status: 'kedaluwarsa', catatan: 'langganan habis sebelum bergabung' }).eq('id', g.id);
          continue;
        }
        if (!g.tg_user_id) continue;
        try {
          await tg('banChatMember', { chat_id: grup, user_id: g.tg_user_id, until_date: Math.floor(Date.now() / 1000) + 60 });
          await tg('unbanChatMember', { chat_id: grup, user_id: g.tg_user_id, only_if_banned: true });   // bisa gabung lagi setelah perpanjang
          await db.from('grup_anggota').update({ status: 'dikeluarkan', keluar_at: new Date().toISOString(), catatan: 'langganan habis' }).eq('id', g.id);
          await kirim(g.tg_user_id, '⏳ Langganan Aventra Leads Anda sudah berakhir, jadi Anda dikeluarkan dari grup konsultasi.\nPerpanjang di Pengaturan › Langganan, lalu klik <b>Gabung grup</b> lagi.');
          say(`Telegram grup: ${g.tg_user_id} dikeluarkan (langganan habis)`);
        } catch (e) {
          await db.from('grup_anggota').update({ catatan: 'gagal mengeluarkan: ' + e.message }).eq('id', g.id);
          say('Telegram grup: gagal mengeluarkan', g.tg_user_id, e.message, '(pastikan bot admin & boleh memblokir anggota)');
        }
      }
    } catch (e) { say('Telegram grup:', e.message); } finally { rapih = false; }
  }

  // ---------------------------------------------------- notifikasi
  const cfgOf = (t) => ({ pantau: true, putus: true, lambat_menit: 0, ...(t?.notif_cfg || {}) });
  const pro = (t) => t?.plan === 'pro' && (!t.plan_until || new Date(t.plan_until) > new Date());
  let jalan = false;

  // ---------------------------------------------------- notifikasi super admin (dari tabel notifikasi)
  const SA_JENIS = { gateway: 'gateway', putus: 'putus', tersambung: 'putus', order: 'order', bayar: 'bayar', daftar: 'daftar', masukan: 'masukan' };
  const SA_IKON = { gateway: '🖥️', putus: '⚠️', tersambung: '✅', order: '🛒', bayar: '💰', daftar: '🆕', masukan: '💡' };
  async function periksaSA() {
    const { data: list } = await db.from('notifikasi').select('id, jenis, judul, isi, created_at')
      .eq('untuk_sa', true).is('tg_at', null).gte('created_at', new Date(Date.now() - 2 * 3600e3).toISOString()).order('id').limit(30);
    if (!list?.length) return;
    const [{ data: tujuan }, { data: set }] = await Promise.all([
      db.from('sa_telegram').select('chat_id').eq('aktif', true),
      db.from('app_setting').select('nilai').eq('kunci', 'sa_notif').maybeSingle(),
    ]);
    const on = { gateway: true, putus: true, order: true, bayar: true, daftar: true, masukan: true, ...(set?.nilai || {}) };
    const kirimIni = list.filter((n) => on[SA_JENIS[n.jenis]] !== false);
    if (token && tujuan?.length && kirimIni.length) {
      const teks = `🛡️ <b>Super Admin · Aventra Leads</b>\n\n` + kirimIni.slice(0, 15).map((n) =>
        `${SA_IKON[n.jenis] || '•'} <b>${h(n.judul)}</b>${n.isi ? `\n   ${h(potong(n.isi, 160))}` : ''}\n   <i>${jam(n.created_at)}</i>`).join('\n\n')
        + (kirimIni.length > 15 ? `\n\n…dan ${kirimIni.length - 15} lainnya (lihat lonceng di aplikasi).` : '');
      for (const t of tujuan) await kirim(t.chat_id, teks);
    }
    await db.from('notifikasi').update({ tg_at: new Date().toISOString() }).in('id', list.map((n) => n.id));
  }

  async function periksa() {
    if (jalan) return;
    jalan = true;
    try {
      try { await periksaSA(); } catch (e) { /* tabel notifikasi belum ada (update-1.27 belum dijalankan) */ }
      const [{ data: tujuan }, { data: tenants }, { data: nomor }] = await Promise.all([
        db.from('telegram_tujuan').select('tenant_id').eq('aktif', true),
        db.from('tenants').select('id, nama, plan, plan_until, notif_cfg'),
        db.from('wa_numbers').select('id, label'),
      ]);
      const ids = token ? [...new Set((tujuan || []).map((x) => x.tenant_id))] : [];
      const punyaTg = new Set(ids);
      const T = new Map((tenants || []).map((t) => [t.id, t]));
      const label = new Map((nomor || []).map((n) => [n.id, n.label]));

      if (ids.length) {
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
      const { data: sesi } = await db.from('wa_sessions').select('*').in('tenant_id', ids);   // v1.8.4: termasuk pesan_at (update-1.58)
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
        // v1.8.4: "diam" = tersambung tapi 3 jam tanpa pesan sama sekali di jam kerja (09.00–21.00 WIB)
        if (s.status === 'terhubung' && s.pesan_at !== undefined) {
          const jamWib = Number(new Date().toLocaleString('en-GB', { timeZone: 'Asia/Jakarta', hour: '2-digit', hour12: false }));
          const diam = s.pesan_at && Date.now() - new Date(s.pesan_at) > 3 * 3600e3;
          if (diam && !s.notif_diam_at && jamWib >= 9 && jamWib < 21) {
            if (cfgOf(t).putus) await kirimBisnis(s.tenant_id, `🔇 <b>${nama}</b> (${h(t?.nama)}) tersambung, tapi <b>tidak ada pesan masuk sejak ${jam(s.pesan_at)}</b>.\nKalau di HP cabang sebenarnya ada chat, lakukan <b>Scan ulang</b> nomor ini (Pengaturan › Nomor WA &amp; Gateway).`);
            await db.from('wa_sessions').update({ notif_diam_at: new Date().toISOString() }).eq('id', s.id);
          } else if (s.notif_diam_at && s.pesan_at && new Date(s.pesan_at) > new Date(s.notif_diam_at)) {
            if (cfgOf(t).putus) await kirimBisnis(s.tenant_id, `✅ <b>${nama}</b> (${h(t?.nama)}) kembali menerima pesan.`);
            await db.from('wa_sessions').update({ notif_diam_at: null }).eq('id', s.id);
          }
        }
      }

      }

      // 3) chat belum dibalas lebih dari X menit (24 jam terakhir) → lonceng aplikasi + Telegram bisnis
      for (const t of tenants || []) {
        const menit = Number(cfgOf(t).lambat_menit) || 0;
        if (menit < 5 || !pro(t)) continue;
        const batas = new Date(Date.now() - menit * 60e3).toISOString();
        const { data: chats } = await db.from('wa_chats')
          .select('*')   // v1.8.2: termasuk kolom selesai (bila update-1.46 sudah dijalankan)
          .eq('tenant_id', t.id).eq('last_from_me', false).lt('last_at', batas)
          .gte('last_at', new Date(Date.now() - 24 * 3600e3).toISOString()).order('last_at').limit(100);
        const baru = (chats || []).filter((c) => c.selesai !== true).filter((c) => !c.notif_lambat_at || new Date(c.notif_lambat_at) < new Date(c.last_at));
        if (!baru.length) continue;
        const baris = baru.slice(0, 10).map((c) =>
          `• ${h(c.nama || c.phone || 'tanpa nama')} · ${h(label.get(c.wa_number_id) || '-')} · sejak ${jam(c.last_at)}\n  “${h(potong(c.last_text, 80))}”`);
        const lebih = baru.length > 10 ? `\n…dan ${baru.length - 10} chat lain.` : '';
        if (punyaTg.has(t.id)) await kirimBisnis(t.id, `⏰ <b>${baru.length} chat belum dibalas &gt; ${menit} menit</b> · ${h(t.nama)}\n\n${baris.join('\n')}${lebih}`);
        const perWa = new Map();
        for (const c of baru) perWa.set(c.wa_number_id, (perWa.get(c.wa_number_id) || 0) + 1);
        for (const [w, n] of perWa) {
          await db.from('notifikasi').insert({ tenant_id: t.id, jenis: 'lambat', wa_number_id: w, link: '#/inbox',
            judul: `${n} chat belum dibalas > ${menit} menit`, isi: `${label.get(w) || 'Nomor WA'} · ${baru.filter((c) => c.wa_number_id === w).slice(0, 3).map((c) => c.nama || c.phone || 'tanpa nama').join(', ')}` }).then(() => {}, () => {});
        }
        await db.from('wa_chats').update({ notif_lambat_at: new Date().toISOString() }).in('id', baru.map((c) => c.id));
      }
    } catch (e) {
      say('Telegram: gagal memeriksa notifikasi:', e.message);
    } finally { jalan = false; }
  }

  // ambil token (Super Admin → .env), mulai / ganti bot bila berubah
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
    } catch (e) {
      say('Telegram: token tidak bisa dipakai:', e.message);
      await db.from('gateway_status').upsert({ id: 1, bot: null });
    }
  }
  cekToken();
  setInterval(cekToken, 60000);
  // pemeriksa notifikasi selalu jalan (lonceng aplikasi tetap terisi walau bot Telegram belum diisi)
  setTimeout(periksa, 10000);
  setInterval(periksa, 60000);
  setTimeout(rapikanGrup, 60000);
  setInterval(rapikanGrup, 30 * 60000);
}
