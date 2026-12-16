// Aventra Leads · lapisan data (Supabase asli atau mode demo)
import { cleanName } from './ui.js';
import { SUPABASE_URL, SUPABASE_ANON_KEY, FUNCTIONS_URL, DEMO } from './config.js';

let sb = null;
// rapikan nama iklan/campaign yang tersandi dari URL
const rapi = (c) => { if (c) for (const k of ['ad_name', 'campaign_name', 'utm_campaign', 'utm_content']) if (c[k]) c[k] = cleanName(c[k]); return c; };
async function client() {
  if (!sb) {
    const { createClient } = await import('https://esm.sh/@supabase/supabase-js@2');
    sb = createClient(SUPABASE_URL, SUPABASE_ANON_KEY);
  }
  return sb;
}
const must = ({ data, error }) => { if (error) throw new Error(error.message); return data; };

// ------------------------------------------------------------------ ASLI
const real = {
  async session() { const c = await client(); return (await c.auth.getSession()).data.session; },
  async signIn(email, password) { const c = await client(); must(await c.auth.signInWithPassword({ email, password })); },
  async signUp(email, password) { const c = await client(); return must(await c.auth.signUp({ email, password, options: { emailRedirectTo: location.origin + location.pathname } })); },
  async signOut() { const c = await client(); await c.auth.signOut(); },
  async resetPassword(email) {
    const c = await client();
    must(await c.auth.resetPasswordForEmail(email, { redirectTo: location.origin + location.pathname }));
  },
  async updatePassword(pw) { const c = await client(); must(await c.auth.updateUser({ password: pw })); },

  async tenants() { const c = await client(); return must(await c.from('tenants').select('*').order('created_at')); },
  async createTenant(nama, prefix) { const c = await client(); return must(await c.rpc('buat_tenant', { p_nama: nama, p_prefix: prefix })); },
  async updateTenant(id, patch) { const c = await client(); must(await c.from('tenants').update(patch).eq('id', id)); },
  async myRole(tid) { return (await this.myMember(tid)).role; },
  // satu panggilan untuk semua data awal (update-1.41.sql); null = pakai cara lama
  async bootData(tid) { const c = await client(); const { data, error } = await c.rpc('boot_data', { p_tenant: tid || null }); return error ? null : data; },
  async myMember(tid) {
    const c = await client(); const uid = (await c.auth.getSession()).data.session?.user?.id;   // tanpa panggilan jaringan
    const r = must(await c.from('members').select('*').eq('tenant_id', tid).eq('user_id', uid).maybeSingle());
    return { role: r?.role ?? 'cs', nama: r?.nama ?? null, jabatan: r?.jabatan ?? null, menus: r?.menus ?? null, wa_ids: r?.wa_ids ?? null };
  },
  async extStatus(tid) { const c = await client(); return must(await c.rpc('ext_status', { p_tenant: tid })); },
  // ----- WhatsApp Gateway (scan QR) -----
  async waSessions(tid) { const c = await client(); return must(await c.from('wa_sessions').select('*').eq('tenant_id', tid).order('created_at')); },
  async addWaSession(tid, label, waNumberId = null) { const c = await client(); return must(await c.from('wa_sessions').insert({ tenant_id: tid, label, wa_number_id: waNumberId }).select('*').single()); },
  // ----- Inbox WA (hanya baca) -----
  async inboxChats(tid, { wa = '', filter = '', q = '', offset = 0, iklan = null, mode = 'pantau', dari = null, sampai = null, basis = 'mulai' } = {}) {
    const c = await client();
    // v1.39.0: tanggal "mulai" = tanggal chat mulai (kunjungan), sama dengan menu Data Chat
    const kjTgl = basis === 'mulai' && !!(dari || sampai);
    const LEAD = 'id, stage, alasan, paid_at, nilai, purchase_sent_at, nama, phone, sumber, click_id, ad_id, ctwa_clid, created_at';
    // v1.37.0: tab Closing di Mode Pantau = chat yang closing menurut aturan format order (wa_kunjungan)
    const kjClose = filter === 'closing' && mode === 'pantau';
    // kunjungan terakhir ikut dimuat supaya label Closing tampil di semua tab
    let r = c.from('wa_chats').select(`*, lead:leads${filter === 'closing' && !kjClose ? '!inner' : ''}(${LEAD}), kj:wa_kunjungan${kjClose || kjTgl ? '!inner' : ''}(id, jenis, mulai_at, closing_at, orderan)`).eq('tenant_id', tid)
      .order('mulai_at', { referencedTable: 'kj', ascending: false }).limit(1, { referencedTable: 'kj' });
    if (kjTgl) {
      if (dari) r = r.gte('kj.mulai_at', dari);
      if (sampai) r = r.lt('kj.mulai_at', sampai);
      if (kjClose) r = r.not('kj.closing_at', 'is', null);
    } else if (kjClose) {
      r = r.not('kj.closing_at', 'is', null);
      if (dari) r = r.gte('kj.closing_at', dari);
      if (sampai) r = r.lt('kj.closing_at', sampai);
    } else if (filter === 'closing') {
      if (dari) r = r.gte('lead.paid_at', dari);
      if (sampai) r = r.lt('lead.paid_at', sampai);
    } else {
      if (dari) r = r.gte('last_at', dari);
      if (sampai) r = r.lt('last_at', sampai);
    }
    if (wa) r = r.eq('wa_number_id', wa);
    if (filter === 'kode') r = r.not('kode', 'is', null);
    if (filter === 'ctwa') r = r.not('ad_name', 'is', null);
    if (filter === 'tanpa') r = r.is('kode', null).is('ad_name', null).is('lead_id', null);
    if (filter === 'closing' && !kjClose) r = r.not('lead.paid_at', 'is', null);
    if (filter === 'belum') r = r.eq('last_from_me', false).eq('selesai', false).gte('last_at', new Date(Date.now() - 24 * 3600e3).toISOString());
    if (iklan) r = r.in('iklan_id', iklan.length ? iklan : ['-']);
    // v1.43.1: customer iklan dari teks iklan juga masuk Mode Leads
    if (mode === 'leads') r = r.or('lead_id.not.is.null,kode.not.is.null,ad_name.not.is.null,iklan_sumber.in.(ctwa,lp),jenis.eq.iklan');
    if (['organik', 'iklan', 'lama'].includes(filter)) r = kjTgl ? r.eq('kj.jenis', filter) : r.eq('jenis', filter);
    const bersih = q.replace(/[^\p{L}\p{N} -]/gu, '').trim();
    if (bersih) {
      const d = bersih.replace(/\D/g, '').replace(/^0/, '');
      r = r.or([`nama.ilike.*${bersih}*`, `kode.ilike.*${bersih}*`, ...(d.length >= 3 ? [`phone.ilike.*${d}*`] : [])].join(','));
    }
    return must(await r.order('last_at', { ascending: false }).range(offset, offset + 19));
  },
  // ----- Pantau teks & closing rate (Premium) -----
  async pantauAturan(tid) { const c = await client(); return must(await c.from('pantau_aturan').select('*').eq('tenant_id', tid).order('created_at')); },
  async simpanAturan(row) {
    const c = await client();
    if (row.id) return must(await c.from('pantau_aturan').update(row).eq('id', row.id).select('*').single());
    return must(await c.from('pantau_aturan').insert(row).select('*').single());
  },
  async hapusAturan(id) { const c = await client(); must(await c.from('pantau_aturan').delete().eq('id', id)); },
  async temuan(tid, { from, to, aturan = '', wa = '', siapa = '', status = '', offset = 0 } = {}) {
    const c = await client();
    let r = c.from('pantau_temuan').select('*', { count: 'exact' }).eq('tenant_id', tid).gte('at', from).lt('at', to);
    if (aturan) r = r.eq('aturan_id', aturan);
    if (wa) r = r.eq('wa_number_id', wa);
    if (siapa) r = r.eq('from_me', siapa === 'cs');
    if (status === 'baru') r = r.is('ditinjau_at', null);
    if (status === 'dihapus') r = r.not('dihapus_at', 'is', null);
    const { data, error, count } = await r.order('at', { ascending: false }).range(offset, offset + 19);
    if (error) throw new Error(error.message);
    return { rows: data, total: count || 0 };
  },
  async tinjauTemuan(id, uid) { const c = await client(); must(await c.from('pantau_temuan').update({ ditinjau_at: new Date().toISOString(), ditinjau_oleh: uid }).eq('id', id)); },
  async dataChat(tid, dari, sampai, wa = null, mode = 'masuk') {
    const c = await client();
    return must(await c.rpc('data_chat', { p_tenant: tid, p_dari: dari, p_sampai: sampai, p_wa: wa, p_mode: mode }));
  },
  async konversi(tid, from, to) {
    const c = await client();
    return must(await c.from('wa_konversi').select('*').eq('tenant_id', tid)
      .or(`and(masuk_at.gte.${from},masuk_at.lt.${to}),and(closing_at.gte.${from},closing_at.lt.${to})`).limit(20000));
  },
  async mintaGabungGrup(tid) { const c = await client(); return must(await c.rpc('minta_gabung_grup', { p_tenant: tid })); },
  async hitungUlangClosing(tid, hari = 30) { const c = await client(); return must(await c.rpc('hitung_ulang_closing', { p_tenant: tid, p_hari: hari })); },
  async lengkapiLeads(tid) { const c = await client(); return must(await c.rpc('lengkapi_leads', { p_tenant: tid })); },
  async hubungkanChatKlik(chatId, clickId) { const c = await client(); return must(await c.rpc('hubungkan_chat_klik', { p_chat: chatId, p_click: clickId })); },
  // alasan chat dihitung iklan/organik/lama & pesan yang membuat closing
  async teleponChat(chatId) { const c = await client(); const { data, error } = await c.from('wa_panggilan').select('at, status, diangkat, video').eq('chat_id', chatId).order('at', { ascending: false }).limit(10); return error ? [] : data; },
  async leadDariChat(chatId) { const c = await client(); return must(await c.rpc('lead_dari_chat', { p_chat: chatId })); },
  async abaikanChat(chatId, label) { const c = await client(); return must(await c.rpc('abaikan_chat', { p_chat: chatId, p_label: label || null })); },
  async tandaiSelesai(chatId, selesai = true) { const c = await client(); must(await c.rpc('tandai_selesai', { p_chat: chatId, p_selesai: selesai })); },
  async alasanChat(chatId) {
    const c = await client();
    const { data: kj, error } = await c.from('wa_kunjungan').select('id, jenis, alasan, pemicu, mulai_at, closing_at, orderan, mulai_msg, closing_msg').eq('chat_id', chatId).order('mulai_at', { ascending: false }).limit(5);
    if (error) return null;
    const ids = [...new Set(kj.flatMap((k) => [k.mulai_msg, k.closing_msg]).filter(Boolean))];
    const ms = ids.length ? must(await c.from('wa_messages').select('id, teks, at, from_me').in('id', ids)) : [];
    return { kj, msg: Object.fromEntries(ms.map((m) => [m.id, m])) };
  },
  async inboxChat(id) {
    const c = await client();
    return must(await c.from('wa_chats').select('*, lead:leads(id, stage, alasan, paid_at, nilai, purchase_sent_at, nama, phone, sumber, click_id, ad_id, ctwa_clid, created_at)').eq('id', id).maybeSingle());
  },
  async inboxMessages(chatId, before = null) {
    const c = await client();
    let r = c.from('wa_messages').select('*').eq('chat_id', chatId);
    if (before) r = r.lt('at', before);
    return must(await r.order('at', { ascending: false }).limit(30)).reverse();
  },
  async cmdWaSession(id, perintah) { const c = await client(); must(await c.from('wa_sessions').update({ perintah }).eq('id', id)); },
  async linkWaSession(id, waNumberId, label) { const c = await client(); must(await c.from('wa_sessions').update(label ? { wa_number_id: waNumberId, label } : { wa_number_id: waNumberId }).eq('id', id)); },
  async delWaSession(id) { const c = await client(); must(await c.from('wa_sessions').delete().eq('id', id)); },
  async gatewayStatus() { const c = await client(); return must(await c.from('gateway_status').select('*').eq('id', 1).maybeSingle()); },
  // ----- tim & akses -----
  // ----- akses per cabang -----
  async aturCabang(tid, uid, ids) { const c = await client(); must(await c.rpc('atur_cabang', { p_tenant: tid, p_user: uid, p_wa: ids })); },
  async aturCabangUndangan(tid, id, ids) { const c = await client(); must(await c.rpc('atur_cabang_undangan', { p_tenant: tid, p_undangan: id, p_wa: ids })); },
  // ----- notifikasi Telegram -----
  async buatKodeTelegram(tid) { const c = await client(); return must(await c.rpc('buat_kode_telegram', { p_tenant: tid })); },
  async tgTujuan(tid) { const c = await client(); return must(await c.from('telegram_tujuan').select('*').eq('tenant_id', tid).order('created_at')); },
  async tgAktif(id, aktif) { const c = await client(); must(await c.from('telegram_tujuan').update({ aktif }).eq('id', id)); },
  async tgHapus(id) { const c = await client(); must(await c.from('telegram_tujuan').delete().eq('id', id)); },
  // ----- kecepatan balas CS -----
  async kecepatanBalas(tid, from, to) { const c = await client(); return must(await c.rpc('kecepatan_balas', { p_tenant: tid, p_from: from, p_to: to })); },
  // ----- langganan (Mayar) -----
  async hargaPaket() { const c = await client(); return must(await c.from('harga_paket').select('*').eq('aktif', true).order('urut')); },
  async tingkatPaket() { const c = await client(); return must(await c.from('tingkat_paket').select('*').order('urut')); },
  async fitur(tid) { const c = await client(); try { return must(await c.rpc('fitur_bisnis', { p_tenant: tid })); } catch { return null; } },
  async bonus(tid) { const c = await client(); try { return must(await c.rpc('bonus_bisnis', { p_tenant: tid })) || {}; } catch { return {}; } },
  async tagihan(tid) { const c = await client(); return must(await c.from('tagihan').select('*').eq('tenant_id', tid).order('created_at', { ascending: false }).limit(10)); },
  async langganan(body) {
    const c = await client(); const s = (await c.auth.getSession()).data.session;
    let r;
    try {
      r = await fetch(`${FUNCTIONS_URL}/langganan`, {
        method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${s.access_token}`, apikey: SUPABASE_ANON_KEY },
        body: JSON.stringify(body),
      });
    } catch { throw new Error('Tidak bisa menghubungi function "langganan". Pastikan sudah di-deploy dan Verify JWT OFF.'); }
    if (r.status === 404) throw new Error('Function "langganan" belum di-deploy di Supabase');
    const j = await r.json().catch(() => ({}));
    if (j.error) throw new Error(j.error);
    return j;
  },
  // ----- super admin (v1.25.0) -----
  async isSuperadmin() { const c = await client(); try { return !!must(await c.rpc('is_superadmin')); } catch { return false; } },
  async appSetting() { const c = await client(); try { return Object.fromEntries(must(await c.from('app_setting').select('kunci, nilai')).map((x) => [x.kunci, x.nilai])); } catch { return {}; } },
  async sa(fn, args = {}) { const c = await client(); return must(await c.rpc(fn, args)); },
  // ----- usul fitur & lapor bug (v1.35.0) -----
  async kirimMasukan(tid, jenis, isi, x = {}) { const c = await client(); return must(await c.rpc('kirim_masukan', { p_tenant: tid, p_jenis: jenis, p_isi: isi, p_halaman: x.halaman || null, p_versi: x.versi || null, p_perangkat: x.perangkat || null })); },
  async masukanSaya() { const c = await client(); return must(await c.rpc('masukan_saya', { p_limit: 20 })); },
  async batasWa(tid) { const c = await client(); try { return Number(must(await c.rpc('batas_wa_bisnis', { p_tenant: tid }))) || 0; } catch { return 0; } },
  // ----- lonceng notifikasi (v1.27.0) -----
  async notif(lingkup) {
    const c = await client();
    let q = c.from('notifikasi').select('id, jenis, judul, isi, link, created_at').order('id', { ascending: false }).limit(30);
    q = lingkup === 'sa' ? q.eq('untuk_sa', true) : q.eq('tenant_id', lingkup).eq('untuk_sa', false);
    const [{ data, error }, { data: d }] = await Promise.all([q, c.from('notif_dibaca').select('dibaca_at').eq('lingkup', lingkup).maybeSingle()]);
    if (error) throw new Error(error.message);
    return { rows: data || [], dibaca_at: d?.dibaca_at || null };
  },
  async notifBaca(lingkup) { const c = await client(); await c.rpc('notif_tandai_dibaca', { p_lingkup: lingkup }); },
  async klaimUndangan() { const c = await client(); try { return must(await c.rpc('klaim_undangan')); } catch { return 0; } },
  async members(tid) { const c = await client(); return must(await c.rpc('daftar_anggota', { p_tenant: tid })); },
  // beli paket tanpa akun (Edge Function langganan, aksi beli / cek_beli)
  async beliPaket(body) {
    const r = await fetch(`${FUNCTIONS_URL}/langganan`, { method: 'POST', headers: { 'Content-Type': 'application/json', apikey: SUPABASE_ANON_KEY, Authorization: `Bearer ${SUPABASE_ANON_KEY}` }, body: JSON.stringify(body) });
    const j = await r.json().catch(() => ({}));
    if (!r.ok || j.error) throw new Error(j.error || 'Gagal menghubungi server pembayaran');
    return j;
  },
  async cekPromo(kode, paket) { const c = await client(); return must(await c.rpc('hitung_promo', { p_kode: kode, p_paket: paket })); },
  async promoLanding() { try { const c = await client(); const { data } = await c.rpc('promo_landing'); return Array.isArray(data) ? data : []; } catch { return []; } },
  async klaimPembayaran(tid, kode) { const c = await client(); const { data, error } = await c.rpc('klaim_pembayaran', { p_tenant: tid, p_kode: kode || null }); return error ? null : data; },
  async timAkun(body) {
    const c = await client(); const s = (await c.auth.getSession()).data.session;
    const r = await fetch(`${FUNCTIONS_URL}/tim-akun`, { method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${s.access_token}`, apikey: SUPABASE_ANON_KEY }, body: JSON.stringify(body) });
    const j = await r.json().catch(() => ({}));
    if (!r.ok || j.error) throw new Error(j.error || (r.status === 404 ? 'Edge Function tim-akun belum di-deploy' : 'Gagal menghubungi server'));
    return j;
  },
  async addMember(tid, email, nama, role, jabatan, menus) { const c = await client(); return must(await c.rpc('tambah_anggota', { p_tenant: tid, p_email: email, p_nama: nama, p_role: role, p_jabatan: jabatan, p_menus: menus })); },
  async updateMember(tid, uid, nama, role, jabatan, menus) { const c = await client(); must(await c.rpc('ubah_anggota', { p_tenant: tid, p_user: uid, p_nama: nama, p_role: role, p_jabatan: jabatan, p_menus: menus })); },
  async updateInvite(id, nama, role, jabatan, menus) { const c = await client(); must(await c.rpc('ubah_undangan', { p_id: id, p_nama: nama, p_role: role, p_jabatan: jabatan, p_menus: menus })); },
  async renameMe(tid, nama) { const c = await client(); must(await c.rpc('ubah_nama_saya', { p_tenant: tid, p_nama: nama })); },
  async removeMember(tid, uid) { const c = await client(); must(await c.rpc('hapus_anggota', { p_tenant: tid, p_user: uid })); },
  async removeInvite(id) { const c = await client(); must(await c.rpc('hapus_undangan', { p_id: id })); },

  async waNumbers(tid) { const c = await client(); return must(await c.from('wa_numbers').select('*').eq('tenant_id', tid).order('label')); },
  async saveWa(row) {
    const c = await client();
    if (row.id) return must(await c.from('wa_numbers').update(row).eq('id', row.id).select('*').single());
    return must(await c.from('wa_numbers').insert(row).select('*').single());
  },
  async deleteWa(id) { const c = await client(); must(await c.from('wa_numbers').delete().eq('id', id)); },

  async clicks(tid, from, to) {
    const c = await client();
    return must(await c.from('clicks').select('*').eq('tenant_id', tid).gte('created_at', from).lt('created_at', to)
      .order('created_at', { ascending: false }).limit(5000)).map(rapi);
  },
  async clickByKode(tid, kode) {
    const c = await client();
    return rapi(must(await c.from('clicks').select('*').eq('tenant_id', tid).eq('kode', kode.trim().toUpperCase()).maybeSingle()));
  },
  async leads(tid, from, to) {
    const c = await client();
    return must(await c.from('leads').select('*').eq('tenant_id', tid).gte('created_at', from).lt('created_at', to)
      .order('created_at', { ascending: false }).limit(5000));
  },
  async leadByClick(clickId) { const c = await client(); return must(await c.from('leads').select('*').eq('click_id', clickId).maybeSingle()); },
  async createLead(row) { const c = await client(); return must(await c.from('leads').insert(row).select('*').single()); },
  async updateLead(id, patch) { const c = await client(); must(await c.from('leads').update(patch).eq('id', id)); },
  // chat berkode 7 hari terakhir yang event Lead-nya belum terkirim (untuk kirim susulan)
  async pendingLeads(tid) {
    const c = await client(); const sejak = new Date(Date.now() - 7 * 864e5 + 3600e3).toISOString();
    return must(await c.from('leads').select('id, created_at').eq('tenant_id', tid).not('click_id', 'is', null)
      .is('lead_sent_at', null).gte('created_at', sejak).order('created_at').limit(500));
  },
  // kirim event Lead ke Meta (hanya chat yang terhubung ke klik iklan; dicek di server)
  async sendLead(leadId) {
    const c = await client(); const s = (await c.auth.getSession()).data.session;
    const r = await fetch(`${FUNCTIONS_URL}/lead`, {
      method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${s.access_token}`, apikey: SUPABASE_ANON_KEY },
      body: JSON.stringify({ lead_id: leadId }),
    });
    return r.json().catch(() => ({}));
  },
  async cekLp(tid, url) {
    const c = await client(); const s = (await c.auth.getSession()).data.session;
    let r;
    try {
      r = await fetch(`${FUNCTIONS_URL}/cek-lp`, {
        method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${s.access_token}`, apikey: SUPABASE_ANON_KEY },
        body: JSON.stringify({ tenant_id: tid, url }),
      });
    } catch {
      throw new Error('Tidak bisa menghubungi function cek-lp. Biasanya karena function belum di-deploy dengan nama "cek-lp", atau "Verify JWT" masih ON. Buka Supabase → Edge Functions → cek-lp, matikan Verify JWT, lalu deploy ulang.');
    }
    if (r.status === 401) throw new Error('Function cek-lp menolak akses (401). Matikan "Verify JWT" di Supabase → Edge Functions → cek-lp → Details, lalu simpan.');
    if (r.status === 404) throw new Error('Function cek-lp belum di-deploy di Supabase');
    const j = await r.json().catch(() => ({}));
    if (j.error) throw new Error(j.error);
    return j;
  },
  async markPaid(leadId, nilai) {
    const c = await client(); const s = (await c.auth.getSession()).data.session;
    const r = await fetch(`${FUNCTIONS_URL}/convert`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${s.access_token}`, apikey: SUPABASE_ANON_KEY },
      body: JSON.stringify({ lead_id: leadId, nilai }),
    });
    const j = await r.json().catch(() => ({}));
    if (!r.ok && !j.lead_id) throw new Error(j.error || 'Gagal menghubungi server');
    return j;
  },
  async events(tid, from, to, limit = 2000) {
    const c = await client();
    let q = c.from('events_log').select('*').eq('tenant_id', tid);
    if (from) q = q.gte('created_at', from);
    if (to) q = q.lt('created_at', to);
    return must(await q.order('created_at', { ascending: false }).limit(limit));
  },
  async tokenStatus(tid) { const c = await client(); return must(await c.rpc('status_token', { p_tenant: tid })); },
  async testClicks(tid) {
    const c = await client();
    return must(await c.from('clicks').select('*').eq('tenant_id', tid).like('fbclid', 'TES%')
      .gte('created_at', new Date(Date.now() - 864e5).toISOString()).order('created_at', { ascending: false }).limit(20));
  },
  async leadsForClicks(ids) {
    if (!ids.length) return [];
    const c = await client(); return must(await c.from('leads').select('*').in('click_id', ids));
  },
  async deleteTestData(tid) { const c = await client(); return must(await c.rpc('hapus_data_tes', { p_tenant: tid })); },
  async insights(tid, fromDate, toDate) {
    const c = await client();
    return must(await c.from('ad_insights').select('*').eq('tenant_id', tid).gte('tanggal', fromDate).lte('tanggal', toDate).limit(5000));
  },
  async adsTokenStatus(tid) { const c = await client(); return must(await c.rpc('status_ads_token', { p_tenant: tid })); },
  async saveAdsToken(tid, token) { const c = await client(); must(await c.rpc('simpan_ads_token', { p_tenant: tid, p_token: token })); },
  async syncMeta(tid, since, until) {
    const c = await client(); const s = (await c.auth.getSession()).data.session;
    const r = await fetch(`${FUNCTIONS_URL}/meta-sync`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${s.access_token}`, apikey: SUPABASE_ANON_KEY },
      body: JSON.stringify({ tenant_id: tid, since, until }),
    });
    const j = await r.json().catch(() => ({}));
    if (!r.ok) throw new Error(j.error || 'Gagal sinkron');
    return j;
  },
  async saveToken(tid, token) { const c = await client(); must(await c.rpc('simpan_token', { p_tenant: tid, p_token: token })); },
  async keys(tid) { const c = await client(); return must(await c.from('api_keys').select('id,nama,prefix,revoked,last_used,created_at').eq('tenant_id', tid).order('created_at', { ascending: false })); },
  async createKey(tid, nama) { const c = await client(); return must(await c.rpc('buat_api_key', { p_tenant: tid, p_nama: nama })); },
  async revokeKey(id) { const c = await client(); must(await c.rpc('cabut_api_key', { p_id: id })); },
};

// ------------------------------------------------------------------ DEMO
function seeded(seed) { return () => ((seed = (seed * 16807) % 2147483647) / 2147483647); }
const D = (() => {
  const rnd = seeded(42);
  const pick = (a) => a[Math.floor(rnd() * a.length)];
  const tid = 'demo-tenant';
  const now = Date.now();
  const tenant = { id: tid, nama: 'Mahyra Relaksia (contoh)', prefix: 'MR', teks_promo: 'bonus 15 menit',
    profil: { bidang: 'jasa_rumah', cara: 'booking', petugas: 'terapis', layanan: 'pijat panggilan' },
    plan: 'pro', tingkat: 'growth', plan_until: new Date(now + 11 * 864e5).toISOString(), trial_mulai: new Date(now - 3 * 864e5).toISOString(), notif_cfg: { pantau: true, putus: true, lambat_menit: 15 }, rekening_resmi: ['7350441111'], closing_cfg: { semua: false, teks: ['saya mau pijat', 'kode promo'], nama_tanggal: true, order: ['FORMAT ORDER', 'Alamat'], order_mode: 'semua' },
    public_key: 'pk_demo1234567890abcdef', pixel_id: '123456789012345', test_event_code: 'TEST40462', pixel_browser: true, vc_name: 'Pijat Panggilan Surabaya', created_at: new Date(now - 30 * 864e5).toISOString() };
  const wa = [
    { id: 'w1', tenant_id: tid, label: 'SBY', phone: '6285778082138', template: 'Halo Mahyra Surabaya, saya mau pijat. Kode promo: {kode} ({promo})', aktif: true },
    { id: 'w2', tenant_id: tid, label: 'MLG', phone: '6285645188603', template: 'Halo Mahyra Malang, saya mau pijat. Kode promo: {kode} ({promo})', aktif: true },
  ];
  const ads = [
    { ad_id: '120210001', ad_name: 'FBM 90 Menit - Reels', campaign_name: 'Sales LP Mahyra' },
    { ad_id: '120210002', ad_name: 'Totok Wajah - Foto', campaign_name: 'Sales LP Mahyra' },
    { ad_id: '120210003', ad_name: 'Promo Malam - Carousel', campaign_name: 'Sales LP Mahyra' },
  ];
  const ABC = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  const code = () => 'MR-' + Array.from({ length: 6 }, () => ABC[Math.floor(rnd() * ABC.length)]).join('');
  const clicks = [], leads = [], events = [];
  const nama = ['Rina', 'Dewi', 'Andi', 'Mario', 'Erwin', 'Sari', 'Budi', 'Tang', 'Jatmiko', 'Lia', 'Fajar', 'Nina'];
  for (let i = 0; i < 140; i++) {
    const t = now - Math.floor(rnd() * 14 * 864e5) - (i < 4 ? 0 : 3600e3);
    const ad = pick(ads); const w = rnd() < 0.68 ? wa[0] : wa[1];
    const c = { id: 'c' + i, tenant_id: tid, kode: code(), wa_number_id: w.id, ...ad, fbc: rnd() < 0.9 ? 'fb.1.x.y' : null,
      fbp: 'fb.1.x.z', utm_content: ad.ad_name, page_url: 'https://www.mahyrarelaksia.com/', contact_sent: true,
      created_at: new Date(i < 4 ? now - i * 6 * 60e3 : t).toISOString() };
    clicks.push(c);
    events.push({ id: events.length + 1, tenant_id: tid, click_id: c.id, event_name: 'Contact', ok: true, response: { events_received: 1 }, created_at: c.created_at });
    if (i >= 4 && rnd() < 0.55) {
      const r = rnd(); const st = r < 0.22 ? 'A' : r < 0.6 ? 'B' : r < 0.7 ? 'C' : r < 0.78 ? 'D' : 'E';
      const paid = st === 'E';
      const l = { id: 'l' + i, tenant_id: tid, click_id: c.id, wa_number_id: w.id, phone: '628' + Math.floor(1e9 + rnd() * 8e9),
        nama: pick(nama), stage: st, alasan: paid ? null : (st === 'A' ? 1 : pick([1, 1, 2, 4, 6, 7])),
        nilai: paid ? pick([135000, 135000, 140000, 200000, 100000]) : null,
        paid_at: paid ? new Date(t + 3 * 3600e3).toISOString() : null,
        purchase_sent_at: paid && rnd() < 0.92 ? new Date(t + 3 * 3600e3).toISOString() : null,
        sumber: 'lp', catatan: null, created_at: new Date(t + 5 * 60e3).toISOString(),
        cs_id: w.id === 'w1' ? pick(['u2', 'u2', 'u1']) : 'u3', lead_sent_at: rnd() < 0.9 ? new Date(t + 6 * 60e3).toISOString() : null };
      if (i % 9 === 4) Object.assign(l, { sumber: 'wa', phone: null });           // contoh: dicatat ekstensi, nomor tak terbaca
      l.nama_sumber = l.sumber === 'wa' ? 'kontak' : i % 4 === 0 ? 'manual' : 'profil';
      leads.push(l);
      events.push({ id: events.length + 1, tenant_id: tid, lead_id: l.id, click_id: c.id, event_name: 'Lead', ok: true, response: { events_received: 1 }, created_at: l.created_at });
      if (paid) events.push({ id: events.length + 1, tenant_id: tid, lead_id: l.id, event_name: 'Purchase', ok: !!l.purchase_sent_at,
        response: l.purchase_sent_at ? { events_received: 1 } : { error: { message: 'Invalid OAuth access token' } }, created_at: l.paid_at });
    }
  }
  clicks.unshift({ id: 'ctes', tenant_id: tid, kode: 'MR-TES9K2', wa_number_id: 'w1', fbclid: 'TESA81B', fbc: 'fb.1.x.TESA81B', fbp: 'fb.1.x.z',
    utm_content: 'TES-AVENTRA', page_url: 'https://mahyrarelaksia.com/mahyra-sby', contact_sent: true, created_at: new Date(now - 2 * 60e3).toISOString() });
  const keys = [{ id: 'k1', nama: 'ERP Mahyra', prefix: 'ak_3f9a21c', revoked: false, last_used: new Date(now - 2 * 3600e3).toISOString(), created_at: new Date(now - 9 * 864e5).toISOString() }];
  const insights = [];
  const ymd = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  for (let d = 0; d < 30; d++) {
    const day = ymd(new Date(now - d * 864e5));
    ads.forEach((ad, i) => {
      const spend = Math.round(28000 + rnd() * 18000);
      const adset = i === 0 ? ['as1', 'SBY · Broad 23-55'] : ['as2', 'SBY · Wanita 25-45'];
      const imp = Math.round(spend / (22 + rnd() * 10) * 1000 / 1000);
      const ctr = [0.016, 0.011, 0.007][i] * (0.8 + rnd() * 0.4);
      const k = Math.round(imp * ctr);
      const lpv = Math.round(k * (0.6 + rnd() * 0.2));
      insights.push({ tenant_id: tid, tanggal: day, ad_id: ad.ad_id, ad_name: ad.ad_name, campaign_name: ad.campaign_name, campaign_id: 'cmp1',
        adset_id: adset[0], adset_name: adset[1], msg_started: 0,
        spend, impressions: imp, reach: Math.round(imp * 0.8), link_clicks: k, lpv, view_content: Math.round(lpv * 0.95), contact: 0, purchase: 0,
        purchase_value: 0, synced_at: new Date(now - 40 * 60e3).toISOString() });
    });
  }
  for (let d = 0; d < 30; d++) {
    const spend = Math.round(55000 + rnd() * 20000), imp = Math.round(spend / 24), k = Math.round(imp * 0.018), ms = Math.round(k * 0.55);
    insights.push({ tenant_id: tid, tanggal: ymd(new Date(now - d * 864e5)), ad_id: '120219999', ad_name: 'CTWA Reels Pijat', campaign_id: 'cmp2',
      campaign_name: 'CTWA Mahyra SBY', adset_id: 'as3', adset_name: 'CTWA · LLA 1%', spend, impressions: imp, reach: Math.round(imp * 0.8), link_clicks: k,
      lpv: 0, view_content: 0, contact: 0, msg_started: ms, purchase: Math.round(ms * 0.1 * rnd() * 2), purchase_value: 0,
      synced_at: new Date(now - 40 * 60e3).toISOString() });
  }
  for (let d = 0; d < 14; d++) for (let j = 0; j < 3; j++) {
    const t = now - d * 864e5 - j * 3 * 3600e3 - 3600e3; const paid = rnd() < 0.2;
    leads.push({ id: `lc${d}_${j}`, tenant_id: tid, click_id: null, wa_number_id: 'w1', phone: '628' + Math.floor(1e9 + rnd() * 8e9), nama: pick(nama),
      stage: paid ? 'E' : pick(['A', 'B', 'B', 'C']), alasan: null, nilai: paid ? 135000 : null, paid_at: paid ? new Date(t + 2 * 3600e3).toISOString() : null,
      purchase_sent_at: paid ? new Date(t + 2 * 3600e3).toISOString() : null, sumber: 'ctwa', cs_id: pick(['u2', 'u3']), ad_id: '120219999', ad_name: 'CTWA Reels Pijat',
      created_at: new Date(t).toISOString() });
  }
  tenant.ad_account_id = '1234567890';
  tenant.auto_sync = true; tenant.last_sync_at = new Date(now - 12 * 60e3).toISOString(); tenant.last_sync_info = '96 baris · otomatis';
  const wa_sessions = [{ id: 's1', label: 'SBY', status: 'terhubung', phone: '6285778082138', chat_tercatat: 23, last_seen: new Date(now - 20e3).toISOString() }];
  const team = [
    { user_id: 'u1', email: 'akhmad@contoh.id', nama: 'Akhmad Janni', role: 'owner', jabatan: 'Pemilik', menus: null, status: 'aktif' },
    { user_id: 'u2', email: 'cs.surabaya@contoh.id', nama: 'Rina', role: 'cs', jabatan: 'CS Surabaya', menus: ['leads', 'klik', 'inbox'], wa_ids: ['w1'], status: 'aktif' },
    { user_id: 'u3', email: 'marketing@contoh.id', nama: 'Dimas', role: 'admin', jabatan: 'Marketing', menus: ['ringkasan', 'funnel', 'klik', 'log'], status: 'aktif' },
    { user_id: null, undangan_id: 'i1', email: 'cs.malang@contoh.id', nama: 'Sari', role: 'cs', jabatan: 'CS Malang', menus: ['leads'], wa_ids: ['w2'], status: 'diundang' },
  ];
  const hari = (n) => new Date(now + n * 864e5).toISOString();
  const setting = { aturan_bisnis: { tambahan_wajib_bayar: true, biaya_tambahan: 100000, batas_wa_free: 1, batas_wa_pro: 3 }, trial_hari: 14, mayar_mode: 'production', app_url: 'https://app.aventra.id/app/ld/', notif_default: { pantau: true, putus: true, lambat_menit: 0 }, pengumuman: '', bot_ok: true };
  const sa = {
    bisnis: [
      { id: 'b1', nama: 'Mahyra Relaksia', prefix: 'MR', plan: 'pro', plan_until: null, trial_mulai: null, aktif: 'pro', owner_email: 'akhmad.janni13@gmail.com', anggota: 4, nomor_wa: 2, wa_terhubung: 2, klik_30: 612, chat_30: 388, dibayar: 0, created_at: hari(-60) },
      { id: 'b2', nama: 'KlinKlin', prefix: 'KK', plan: 'pro', plan_until: hari(48), trial_mulai: hari(-30), aktif: 'pro', owner_email: 'divisioperasional@klinklin.co.id', anggota: 12, nomor_wa: 11, wa_terhubung: 6, klik_30: 0, chat_30: 1890, dibayar: 1990000, created_at: hari(-30) },
      { id: 'b3', nama: 'Cuci Sofa Malang', prefix: 'CS', plan: 'pro', plan_until: hari(9), trial_mulai: hari(-5), aktif: 'pro', owner_email: 'budi.sofa@gmail.com', anggota: 2, nomor_wa: 1, wa_terhubung: 1, klik_30: 140, chat_30: 61, dibayar: 0, created_at: hari(-5), batas_efektif: 3 },
      { id: 'b5', nama: 'Cuci Sofa Surabaya', prefix: 'CSS', plan: 'free', plan_until: null, trial_mulai: null, aktif: 'free', owner_email: 'budi.sofa@gmail.com', anggota: 1, nomor_wa: 0, wa_terhubung: 0, klik_30: 0, chat_30: 0, dibayar: 0, created_at: hari(-1), perlu_aktivasi: true, biaya_tambahan: 100000, batas_efektif: 1 },
      { id: 'b4', nama: 'Laundry Bersih', prefix: 'LB', plan: 'pro', plan_until: hari(-3), trial_mulai: hari(-17), aktif: 'free', owner_email: 'laundry.bersih@gmail.com', anggota: 1, nomor_wa: 1, wa_terhubung: 0, klik_30: 12, chat_30: 0, dibayar: 0, created_at: hari(-17) },
    ],
    pengguna: [
      { id: 'u1', email: 'akhmad.janni13@gmail.com', dibuat: hari(-60), login_terakhir: hari(0), terkonfirmasi: true, superadmin: true, bisnis: [{ nama: 'Mahyra Relaksia', role: 'owner' }] },
      { id: 'u2', email: 'divisioperasional@klinklin.co.id', dibuat: hari(-30), login_terakhir: hari(-1), terkonfirmasi: true, superadmin: false, bisnis: [{ nama: 'KlinKlin', role: 'owner' }] },
      { id: 'u3', email: 'cs.tabanan@klinklin.co.id', dibuat: hari(-20), login_terakhir: hari(-0.2), terkonfirmasi: true, superadmin: false, bisnis: [{ nama: 'KlinKlin', role: 'cs' }] },
      { id: 'u4', email: 'budi.sofa@gmail.com', dibuat: hari(-5), login_terakhir: hari(-2), terkonfirmasi: true, superadmin: false, bisnis: [{ nama: 'Cuci Sofa Malang', role: 'owner' }] },
      { id: 'u5', email: 'calon.user@gmail.com', dibuat: hari(-0.3), login_terakhir: null, terkonfirmasi: false, superadmin: false, bisnis: [] },
    ],
    rahasia: [{ kunci: 'mayar_api_key', terisi: true, akhir: '…9f2c', updated_at: hari(-2) }, { kunci: 'mayar_webhook_token', terisi: true, akhir: '…a81d', updated_at: hari(-2) }, { kunci: 'telegram_bot_token', terisi: true, akhir: '…kQ0s', updated_at: hari(-1) }, { kunci: 'mayar_webhook_teruskan', terisi: false, akhir: null, updated_at: null }, { kunci: 'smtp_user', terisi: true, akhir: 'aventra.leads@gmail.com', updated_at: hari(-1) }, { kunci: 'smtp_pass', terisi: false, akhir: null, updated_at: null }, { kunci: 'landing_capi_token', terisi: false, akhir: null, updated_at: null }],
    paket: [{ kode: 'pro_1', nama: 'Growth 1 bulan', harga: 199000, hari: 30, catatan: 'Paket lama', urut: 1, aktif: true }, { kode: 'pro_3', nama: 'Growth 3 bulan', harga: 549000, hari: 90, catatan: 'Hemat ±8%', urut: 2, aktif: true }, { kode: 'pro_12', nama: 'Growth 1 tahun', harga: 1990000, hari: 365, catatan: 'Hemat ±17%', urut: 3, aktif: true }],
    tagihan: [{ id: 't1', bisnis: 'KlinKlin', paket: 'Growth 1 tahun', harga: 1990000, hari: 365, status: 'lunas', created_at: hari(-12), lunas_at: hari(-12), mayar_id: 'df65d192' }, { id: 't2', bisnis: 'Cuci Sofa Malang', paket: 'Growth 1 bulan', harga: 199000, hari: 30, status: 'menunggu', created_at: hari(-1), lunas_at: null, mayar_id: 'a8c1e0b2' }],
    admin: ['akhmad.janni13@gmail.com'],
    tg: [{ chat_id: '7781', nama: 'Akhmad Janni', aktif: true, created_at: hari(-1) }],
    tgKode: 'SA4F19C0B2E7',
  };
  const mn = (m) => new Date(now - m * 60e3).toISOString();
  const notifSA = [
    { id: 9, jenis: 'bayar', judul: 'Pembayaran masuk Rp199.000', isi: 'Cuci Sofa Malang · Growth 1 bulan', link: '#/sa/tagihan', created_at: mn(4) },
    { id: 8, jenis: 'order', judul: 'Order baru · Growth 1 bulan Rp199.000', isi: 'Cuci Sofa Malang · menunggu pembayaran', link: '#/sa/tagihan', created_at: mn(9) },
    { id: 7, jenis: 'putus', judul: 'KlinKlin · TBN terputus', isi: 'Perangkat dikeluarkan dari WhatsApp', link: '#/sa/bisnis', created_at: mn(50) },
    { id: 6, jenis: 'gateway', judul: 'Gateway WhatsApp menyala lagi', isi: 'Mati sekitar 6 menit. Versi 1.7.0.', link: '#/sa/ringkasan', created_at: mn(190) },
    { id: 5, jenis: 'daftar', judul: 'Bisnis baru: Laundry Bersih', isi: 'laundry.bersih@gmail.com · belum berlangganan', link: '#/sa/bisnis', created_at: mn(60 * 26) },
  ];
  const notifBisnis = [
    { id: 4, jenis: 'lambat', judul: '3 chat belum dibalas > 15 menit', isi: 'SBY · Mario, Nina, Erwin', link: '#/inbox', created_at: mn(6) },
    { id: 3, jenis: 'pantau', judul: 'Pantau: Transfer ke rekening pribadi', isi: 'Rina (CS) · "transfer ke saya aja kak 0812…"', link: '#/pantau', created_at: mn(35) },
    { id: 2, jenis: 'putus', judul: 'MLG terputus', isi: 'Perangkat dikeluarkan dari WhatsApp. Klik Scan ulang.', link: '#/pengaturan?tab=wa', created_at: mn(140) },
    { id: 1, jenis: 'bayar', judul: 'Pembayaran berhasil', isi: 'Growth 1 bulan aktif · langganan bertambah 30 hari', link: '#/pengaturan?tab=langganan', created_at: mn(60 * 30) },
  ];
  const dibaca = { sa: mn(20), [tid]: mn(60) };
  const masukan = [
    { id: 'mk3', tenant_id: tid, bisnis: 'KlinKlin', email: 'divisioperasional@klinklin.co.id', nama: 'Tim Operasional', jenis: 'fitur', isi: 'Mohon ditambah ekspor Data Chat ke Excel per cabang, untuk laporan mingguan ke owner.', halaman: '#/datachat', versi: '1.34.1', perangkat: '1366x768 · Chrome Windows', status: 'baru', balasan: null, created_at: mn(25) },
    { id: 'mk2', tenant_id: tid, bisnis: 'Cuci Sofa Malang', email: 'budi.sofa@gmail.com', nama: 'Budi', jenis: 'bug', isi: 'Di HP, setelah scan QR nomor kedua, status masih "menunggu" padahal WA sudah tersambung. Harus refresh dulu.', halaman: '#/pengaturan?tab=wa', versi: '1.34.0', perangkat: '412x915 · Chrome Android', status: 'diproses', balasan: 'Terima kasih Pak Budi, sedang kami perbaiki. Sementara bisa tarik layar ke bawah untuk memuat ulang.', dibalas_at: mn(60 * 20), created_at: mn(60 * 26) },
    { id: 'mk1', tenant_id: tid, bisnis: 'Mahyra Relaksia', email: 'akhmad@contoh.id', nama: 'Akhmad Janni', jenis: 'fitur', isi: 'Notifikasi Telegram kalau ada chat belum dibalas lebih dari 15 menit.', halaman: '#/pengaturan?tab=notif', versi: '1.22.0', perangkat: '412x915 · Chrome Android', status: 'selesai', balasan: 'Sudah tersedia di Pengaturan › Notifikasi (v1.23). Silakan dicoba ya 🙏', dibalas_at: mn(60 * 24 * 9), created_at: mn(60 * 24 * 12) },
  ];
  const tingkat = [
    { kode: 'starter', nama: 'Starter', slogan: 'Untuk usaha dengan 1 CS', batas_wa: 1, batas_bisnis: 1, api: false, zoom_iklan: false, grup: true, urut: 1, aktif: true },
    { kode: 'growth', nama: 'Growth', slogan: 'Untuk tim CS sampai 5 orang', batas_wa: 5, batas_bisnis: 1, api: false, zoom_iklan: true, grup: true, urut: 2, aktif: true },
    { kode: 'scale', nama: 'Scale', slogan: 'Untuk banyak bisnis / cabang besar', batas_wa: 20, batas_bisnis: 10, api: true, zoom_iklan: true, grup: true, urut: 3, aktif: true }];
  const tg = [{ id: 'tg1', chat_id: '-100123', nama: 'Grup Owner Mahyra', aktif: true, created_at: new Date(now - 2 * 864e5).toISOString() }];
  const tagihan = [{ id: 'g1', paket: 'pro_1', nama_paket: 'Growth 1 bulan', harga: 199000, hari: 30, status: 'lunas', created_at: new Date(now - 20 * 864e5).toISOString(), lunas_at: new Date(now - 20 * 864e5).toISOString() }];
  return { tenant, wa, clicks, leads, events, keys, insights, team, wa_sessions, tg, tagihan, setting, sa, tingkat, notifSA, notifBisnis, dibaca, masukan, adsToken: new Date(now - 3 * 864e5).toISOString(), token: new Date(now - 5 * 864e5).toISOString(), session: { user: { email: 'akhmad@contoh.id' } } };
})();
const inRange = (iso, f, t) => iso >= f && iso < t;
const sortDesc = (a) => a.slice().sort((x, y) => (x.created_at < y.created_at ? 1 : -1));
const wait = (v) => new Promise((r) => setTimeout(() => r(v), 60));

// QR contoh untuk mode demo (bukan QR WhatsApp asli)
const DEMO_QR = 'data:image/svg+xml,' + encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 29 29" shape-rendering="crispEdges"><rect width="29" height="29" fill="#fff"/>' +
  Array.from({ length: 29 * 29 }, (_, i) => { const x = i % 29, y = (i / 29) | 0; const f = (a, b) => x >= a && x < a + 7 && y >= b && y < b + 7; const fin = f(1, 1) || f(21, 1) || f(1, 21);
    const on = fin ? !(x % 6 === 0 || y % 6 === 0) || (x - 1) % 6 === 0 || (y - 1) % 6 === 0 : ((x * 7 + y * 13 + x * y) % 5 < 2);
    return on && x > 0 && y > 0 && x < 28 && y < 28 ? `<rect x="${x}" y="${y}" width="1" height="1"/>` : ''; }).join('') + '</svg>');

// ---- data contoh Inbox (dibuat dari leads contoh + beberapa chat biasa) ----
let _chats = null;
const _msgs = {};
function demoChats() {
  if (_chats) return _chats;
  const now = Date.now();
  const byClick = Object.fromEntries(D.clicks.map((c) => [c.id, c]));
  _chats = D.leads.filter((l) => l.phone).sort((a, b) => b.created_at.localeCompare(a.created_at)).slice(0, 45).map((l, i) => {
    const c = byClick[l.click_id];
    const at = new Date(Math.min(now - i * 37 * 60e3, Date.parse(l.created_at) + 3600e3 * (i % 5))).toISOString();
    const ik = l.sumber === 'ctwa' ? { iklan_id: l.ad_id || '120219999', iklan_nama: l.ad_name || 'CTWA Reels Pijat', campaign_nama: 'CTWA Mahyra SBY', iklan_sumber: 'ctwa' }
      : c?.ad_id || c?.ad_name ? { iklan_id: c.ad_id || null, iklan_nama: c.ad_name || c.utm_content, campaign_nama: c.campaign_name || c.utm_campaign, iklan_sumber: 'lp' } : { iklan_sumber: c ? 'organik' : null };
    const jn = i % 7 === 3 ? { jenis: 'lama', jenis_alasan: 'pernah chat' } : ik.iklan_sumber === 'ctwa' ? { jenis: 'iklan', jenis_alasan: 'ctwa' }
      : ik.iklan_sumber === 'lp' ? { jenis: 'iklan', jenis_alasan: 'kode promo' } : { jenis: 'organik', jenis_alasan: null };
    return { ...ik, ...jn, id: 'ch' + l.id, wa_number_id: l.wa_number_id || D.wa[0]?.id, jid: l.phone + '@s.whatsapp.net', phone: l.phone, nama: l.nama, lead_id: l.id,
      kode: c?.kode || null, ad_id: l.sumber === 'ctwa' ? l.ad_id || '1201' : null, ad_name: l.sumber === 'ctwa' ? l.ad_name || 'CTWA Reels Pijat' : null,
      last_text: l.paid_at ? 'Terima kasih kak, sudah transfer ya 🙏' : i % 3 ? 'Baik kak, ditunggu ya' : 'Kak masih ada slot jam 7 malam?', last_tipe: 'teks', last_from_me: !!(i % 3), last_at: at, jumlah: 6 };
  });
  ['Rudi', 'Lina', 'Pak Harto', 'Mbak Ayu', 'Doni', 'Sinta'].forEach((n, i) => _chats.push({ id: 'cx' + i, wa_number_id: D.wa[i % D.wa.length]?.id, jid: '62813000' + i + '@s.whatsapp.net',
    phone: '62813000111' + i, nama: n, lead_id: null, jenis: i === 3 ? 'iklan' : i % 3 === 1 ? 'lama' : 'organik', jenis_alasan: i === 3 ? 'teks iklan' : i % 3 === 1 ? 'nama kontak bertanggal' : null, kode: null, ad_id: null, ad_name: null, last_text: i % 2 ? 'Oke makasih' : 'Halo, alamatnya di mana ya?', last_tipe: 'teks',
    last_from_me: !!(i % 2), last_at: new Date(now - (i * 95 + 20) * 60e3).toISOString(), jumlah: 3 }));
  // contoh saran: klik tombol WA 4 menit sebelum chat pertama "Rudi" (pelanggan menghapus kodenya)
  const cx = _chats.find((x) => x.id === 'cx0'); const ad = D.clicks.find((k) => k.ad_id) || {};
  D.clicks.push({ ...ad, id: 'kdemo', kode: 'MR-SARAN1', wa_number_id: cx.wa_number_id, fbc: 'fb.1.x', created_at: new Date(Date.parse(cx.last_at) - 99 * 60e3).toISOString() });
  return _chats;
}
// kunjungan chat contoh: pesan pertama pelanggan = pemicu golongan, pesan FORMAT ORDER = pemicu closing
function demoKj(id) {
  const c = demoChats().find((x) => x.id === id); if (!c || !c.jenis) return [];
  const ms = demoMsgs(id), awal = ms.find((m) => !m.from_me), tutup = ms.find((m) => m.from_me && /FORMAT ORDER/.test(m.teks || ''));
  return [{ id: 'kj' + id, jenis: c.jenis, alasan: c.jenis_alasan, pemicu: c.jenis_alasan === 'kode promo' ? c.kode : c.jenis_alasan === 'teks iklan' ? D.tenant.closing_cfg.teks[0] : null,
    mulai_at: awal?.at, mulai_msg: awal?.id, closing_at: tutup?.at || null, closing_msg: tutup?.id || null, orderan: tutup ? 1 : 0 }];
}
function demoMsgs(id) {
  if (_msgs[id]) return _msgs[id];
  const c = demoChats().find((x) => x.id === id); if (!c) return [];
  const t = Date.parse(c.last_at); const m = [];
  const add = (menit, from_me, teks, extra = {}) => m.push({ id: id + m.length, chat_id: id, msg_id: 'm' + m.length, from_me, tipe: 'teks', teks, at: new Date(t - menit * 60e3).toISOString(), ...extra });
  if (c.kode) add(95, false, `Halo ${D.tenant.nama}, saya mau pesan. Kode promo: ${c.kode} (${D.tenant.teks_promo || 'promo'})`, { kode: c.kode });
  else if (c.ad_name) add(95, false, 'Halo, saya mau tanya soal pijat panggilan', { ctwa: true });
  else if (c.jenis_alasan === 'teks iklan') add(95, false, `Halo kak, ${D.tenant.closing_cfg.teks[0]} untuk besok bisa?`);
  else add(95, false, 'Halo kak, mau tanya');
  add(90, true, 'Halo kak, terima kasih sudah menghubungi 🙏 Untuk area mana ya kak?');
  add(70, false, 'Daerah Rungkut kak. Harganya berapa?');
  add(65, true, 'Untuk 90 menit Rp135.000 kak, sudah termasuk transport.');
  if (c.kode || c.ad_name) add(40, false, '', { tipe: 'foto' });
  if (D.leads.find((l) => l.id === c.lead_id)?.paid_at || c.id === 'cx3') add(35, true, `FORMAT ORDER\nNama: ${c.nama}\nAlamat: (diisi pelanggan)\nJadwal: besok 10.00`);
  demoPantau().temuan.filter((x) => x.chat_id === id).forEach((x) => add(30, x.from_me, x.teks, { dihapus_at: x.dihapus_at }));
  add(0, c.last_from_me, c.last_text);
  return (_msgs[id] = m);
}

// ---- data contoh Pantau & Closing rate ----
let _pantau = null;
function demoPantau() {
  if (_pantau) return _pantau;
  const chats = demoChats();
  const aturan = [
    { id: 'pa1', nama: 'Transfer ke rekening pribadi', mode: 'kata', kata: ['transfer ke saya', 'tf ke saya', 'rekening saya', 'rek pribadi'], siapa: 'cs', aktif: true },
    { id: 'pa2', nama: 'Nomor rekening di luar rekening resmi', mode: 'rekening', kata: [], siapa: 'semua', aktif: true },
    { id: 'pa3', nama: 'Pesan yang dihapus CS', mode: 'hapus', kata: [], siapa: 'cs', aktif: true },
    { id: 'pa4', nama: 'Ajak pindah nomor', mode: 'kata', kata: ['chat ke nomor ini', 'wa pribadi', 'nomor saya yang lain'], siapa: 'cs', aktif: true },
  ];
  const contoh = [
    ['pa1', true, 'Kak transfer ke saya aja ya biar cepat diproses, nanti saya teruskan', 'transfer ke saya', true],
    ['pa2', true, 'Silakan transfer ke BCA 7350 4412 98 a.n. Rina', '7350441298', true],
    ['pa3', true, 'Rekening saya 1239-8812-77 ya kak', 'pesan dihapus', true],
    ['pa4', true, 'Untuk promo khusus chat ke nomor ini aja kak 0813xxxx', 'chat ke nomor ini', false],
    ['pa2', false, 'Sudah saya transfer ke 0987 6543 2100 ya', '098765432100', false],
    ['pa1', true, 'tf ke saya dulu DP-nya kak', 'tf ke saya', false],
  ];
  const temuan = contoh.map(([a, cs, teks, cocok, hapus], i) => {
    const c = chats[(i * 5 + 2) % chats.length];
    const at = new Date(Date.now() - (i * 7 + 2) * 3600e3).toISOString();
    return { id: 'pt' + i, message_id: 'ptm' + i, chat_id: c.id, aturan_id: a, aturan_nama: aturan.find((x) => x.id === a).nama, wa_number_id: c.wa_number_id, phone: c.phone, nama: c.nama,
      from_me: cs, teks, cocok, at, dihapus_at: hapus ? new Date(Date.parse(at) + 4 * 60e3).toISOString() : null, diedit_at: null, ditinjau_at: i > 3 ? at : null };
  });
  const sumber = ['teks', 'teks', 'semua', 'nama'];
  const konversi = chats.map((c, i) => {
    const masuk = new Date(Date.now() - ((i * 13) % 160 + 1) * 3600e3).toISOString();
    const closing = i % 3 === 0 || (c.lead && c.lead.paid_at) ? new Date(Date.parse(masuk) + ((i % 5) + 1) * 47 * 60e3).toISOString() : null;
    return { id: 'kv' + i, chat_id: c.id, wa_number_id: c.wa_number_id, phone: c.phone, nama: c.nama, masuk_at: i % 11 === 10 ? null : masuk, masuk_sumber: i % 11 === 10 ? null : sumber[i % 4], closing_at: i % 11 === 10 ? masuk : closing };
  });
  return (_pantau = { aturan, temuan, konversi });
}

const demo = {
  async session() { return D.session; },
  async signIn() { D.session = { user: { email: 'akhmad@contoh.id' } }; },
  async signUp() {},
  async signOut() { D.session = null; },
  async resetPassword() { await wait(); },
  async updatePassword() { await wait(); },
  async tenants() { return [D.tenant]; },
  async createTenant() { return D.tenant.id; },
  async updateTenant(id, p) { Object.assign(D.tenant, p); },
  async myRole() { return 'owner'; },
  async bootData() { return null; },
  async myMember() {
    // ?demo=1&cs=1 → coba tampilan sebagai CS
    if (new URLSearchParams(location.search).has('cs')) { const m = D.team[1]; return { role: 'cs', nama: m.nama, jabatan: m.jabatan, menus: ['leads', 'inbox', 'datachat'], wa_ids: null }; }
    const m = D.team[0]; return { role: 'owner', nama: m.nama, jabatan: m.jabatan, menus: null, wa_ids: null };
  },
  async aturCabang(t, uid, ids) { D.team.find((m) => m.user_id === uid).wa_ids = ids.length ? ids : null; },
  async aturCabangUndangan(t, id, ids) { D.team.find((m) => m.undangan_id === id).wa_ids = ids.length ? ids : null; },
  async buatKodeTelegram() { D.tenant.tg_kode = 'AV' + Math.random().toString(16).slice(2, 10).toUpperCase(); return D.tenant.tg_kode; },
  async tgTujuan() { return wait(D.tg.slice()); },
  async tgAktif(id, aktif) { D.tg.find((x) => x.id === id).aktif = aktif; },
  async tgHapus(id) { D.tg = D.tg.filter((x) => x.id !== id); },
  async kecepatanBalas() {
    return wait(D.wa.map((w, i) => ({ wa_number_id: w.id, kunjungan: [86, 41][i] ?? 20, dibalas: [81, 37][i] ?? 18, median_detik: [214, 655][i] ?? 300, rata_detik: [402, 1210][i] ?? 500, cepat_5mnt: [55, 12][i] ?? 8, menunggu: [3, 5][i] ?? 1 })));
  },
  async hargaPaket() {
    const H = { starter: [149000, 425000, 805000, 1430000], growth: [349000, 995000, 1885000, 3350000], scale: [999000, 2845000, 5395000, 9590000] };
    return wait(Object.entries(H).flatMap(([k, v]) => [1, 3, 6, 12].map((b, i) => ({ kode: `${k}_${b}`, nama: `${k} ${b} bulan`, harga: v[i], hari: [30, 90, 180, 365][i], bulan: b, tingkat: k,
      catatan: i ? `Hemat ${Math.round(100 - v[i] * 100 / (v[0] * b))}%` : null }))));
  },
  async tingkatPaket() { return wait(D.tingkat.map((x) => ({ ...x }))); },
  async fitur() { const t = D.tingkat.find((x) => x.kode === D.tenant.tingkat); return { aktif: true, tingkat: D.tenant.tingkat, nama: t?.nama, api: !!t?.api, zoom_iklan: !!t?.zoom_iklan, grup: true, multi: (t?.batas_bisnis || 1) > 1, batas_bisnis: t?.batas_bisnis || 1 }; },
  async mintaGabungGrup() { return wait({ url: 'https://t.me/AventraBot?start=G0123456789' }); },
  async bonus() { return { grup: { jenis: 'telegram', tg: true, ket: 'Grup Telegram konsultasi tools & iklan' }, pasang: { url: 'https://wa.me/6281234567890', ket: 'Jadwalkan bantuan pasang via Zoom' }, zoom: { url: 'https://zoom.us/j/123', ket: 'Kelas teknik iklan Meta · Kamis pekan ke-2, 19.30 WIB' } }; },
  async tagihan() { return wait(D.tagihan.slice()); },
  async langganan(b) {
    await wait();
    if (b.aksi === 'buat') { const g = { id: 'g' + Date.now(), paket: b.paket, nama_paket: b.paket, harga: 199000, hari: 30, status: 'menunggu', link: '#', created_at: new Date().toISOString() }; D.tagihan.unshift(g); return { ok: true, link: null, tagihan_id: g.id }; }
    return { ok: true, status: 'menunggu' };
  },
  async isSuperadmin() { return true; },
  async batasWa() { return 5; },
  async notif(lingkup) { return wait({ rows: (lingkup === 'sa' ? D.notifSA : D.notifBisnis).slice(), dibaca_at: D.dibaca[lingkup] || null }); },
  async notifBaca(lingkup) { D.dibaca[lingkup] = new Date().toISOString(); },
  async kirimMasukan(t, jenis, isi, x = {}) { await wait(); const r = { id: 'mk' + Date.now(), tenant_id: t, bisnis: D.tenant.nama, email: D.session.user.email, nama: 'Akhmad Janni', jenis, isi, ...x, status: 'baru', balasan: null, created_at: new Date().toISOString() }; D.masukan.unshift(r); return r.id; },
  async masukanSaya() { return wait(D.masukan.filter((m) => m.email === D.session.user.email).map((m) => ({ ...m }))); },
  async appSetting() { return { ...D.setting }; },
  async sa(fn, a = {}) {
    await wait();
    const S = D.sa;
    switch (fn) {
      case 'sa_ringkasan': return { bisnis: S.bisnis.length, pengguna: S.pengguna.length, pro: 2, uji_coba: 2, gratis: 1, nomor_wa: 9, pendapatan_bulan: 747000, pendapatan_total: 2390000, chat_7hari: 412, gateway: { versi: '1.5.1', bot: D.setting.bot_ok ? 'aventra_notif_bot' : null, last_seen: new Date(Date.now() - 9e3).toISOString() } };
      case 'sa_bisnis': return S.bisnis.map((b) => ({ ...b }));
      case 'sa_pengguna': return S.pengguna.map((u) => ({ ...u }));
      case 'sa_atur_bisnis': Object.assign(S.bisnis.find((b) => b.id === a.p_tenant), { batas_wa: a.p_batas_wa, perlu_aktivasi: a.p_perlu_aktivasi, biaya_tambahan: a.p_biaya, batas_efektif: a.p_batas_wa ?? 3 }); return null;
      case 'sa_atur_paket': Object.assign(S.bisnis.find((b) => b.id === a.p_tenant), { plan: a.p_plan, plan_until: a.p_plan === 'pro' ? a.p_sampai : null, aktif: a.p_plan }); return null;
      case 'sa_konfirmasi_email': S.pengguna.find((u) => u.id === a.p_user).terkonfirmasi = true; return null;
      case 'sa_simpan_setting': D.setting[a.p_kunci] = a.p_nilai; return null;
      case 'sa_simpan_rahasia': { const r = S.rahasia.find((x) => x.kunci === a.p_kunci); Object.assign(r, a.p_nilai ? { terisi: true, akhir: '…' + a.p_nilai.slice(-4), updated_at: new Date().toISOString() } : { terisi: false, akhir: null }); if (a.p_kunci === 'telegram_bot_token') D.setting.bot_ok = !!a.p_nilai; return null; }
      case 'sa_status_rahasia': return S.rahasia.map((r) => ({ ...r }));
      case 'sa_buat_token_webhook': { const t = 'demo' + Math.random().toString(16).slice(2) + Math.random().toString(16).slice(2); Object.assign(S.rahasia[1], { terisi: true, akhir: '…' + t.slice(-4), updated_at: new Date().toISOString() }); return t; }
      case 'sa_paket': return (await demo.hargaPaket()).map((p) => ({ ...p, aktif: true }));
      case 'sa_tingkat': return D.tingkat.map((x) => ({ ...x }));
      case 'sa_bonus': return S.bonusCfg || { grup_jenis: 'telegram', grup_tg_id: '-1001234567890', grup_ket: 'Grup konsultasi Aventra Leads' };
      case 'sa_grup_anggota': return [{ id: 'g1', bisnis: 'Kilau Clean', email: 'budi@kilauclean.id', status: 'bergabung', tg_nama: 'Budi S', aktif: true },
        { id: 'g2', bisnis: 'Cuci Sofa Malang', email: 'sofa@gmail.com', status: 'dikeluarkan', tg_nama: 'Sofa MLG', aktif: false, catatan: 'langganan habis' }];
      case 'sa_simpan_bonus': S.bonusCfg = a.p; return null;
      case 'sa_simpan_tingkat': Object.assign(D.tingkat.find((x) => x.kode === a.p_kode), { nama: a.p_nama, slogan: a.p_slogan, batas_wa: a.p_batas_wa, batas_bisnis: a.p_batas_bisnis, api: a.p_api, zoom_iklan: a.p_zoom, grup: a.p_grup, aktif: a.p_aktif }); return null;
      case 'sa_atur_tingkat': S.bisnis.find((b) => b.id === a.p_tenant).tingkat = a.p_tingkat || null; return null;
      case 'sa_simpan_paket': { const p = { kode: a.p_kode, nama: a.p_nama, harga: a.p_harga, hari: a.p_hari, catatan: a.p_catatan, urut: a.p_urut, aktif: a.p_aktif }; const i = S.paket.findIndex((x) => x.kode === a.p_kode); if (i >= 0) S.paket[i] = p; else S.paket.push(p); return null; }
      case 'sa_tagihan': return S.tagihan.slice();
      case 'sa_promo': return (S.promo ||= [{ kode: 'HEMAT20', judul: 'Diskon 20% paket tahunan', keterangan: 'Khusus pendaftar Desember', jenis: 'persen', nilai: 20, tingkat: null, min_bulan: 12, mulai: null, sampai: new Date(Date.now() + 15 * 864e5).toISOString(), kuota: 50, dipakai: 7, aktif: true, tampil_landing: true }]).map((x) => ({ ...x }));
      case 'sa_simpan_promo': { S.promo ||= []; const i = S.promo.findIndex((x) => x.kode === a.p.kode.toUpperCase()); const v = { dipakai: 0, ...(S.promo[i] || {}), ...a.p, kode: a.p.kode.toUpperCase() }; if (i >= 0) S.promo[i] = v; else S.promo.unshift(v); return null; }
      case 'sa_hapus_promo': S.promo = (S.promo || []).filter((x) => x.kode !== a.p_kode); return null;
      case 'sa_masukan': return D.masukan.filter((m) => !a.p_status || m.status === a.p_status).map((m) => ({ ...m }));
      case 'sa_balas_masukan': { const m = D.masukan.find((x) => x.id === a.p_id); m.status = a.p_status; if (a.p_balasan?.trim()) { m.balasan = a.p_balasan.trim(); m.dibalas_at = new Date().toISOString(); } return null; }
      case 'sa_daftar_superadmin': return S.admin.slice();
      case 'sa_minta_update_gateway': return null;
      case 'sa_kode_telegram': if (!S.tgKode || a.p_baru) S.tgKode = 'SA' + Math.random().toString(16).slice(2, 12).toUpperCase(); return S.tgKode;
      case 'sa_telegram_daftar': return S.tg.map((x) => ({ ...x }));
      case 'sa_telegram_atur': if (a.p_hapus) S.tg = S.tg.filter((x) => x.chat_id !== a.p_chat); else S.tg.find((x) => x.chat_id === a.p_chat).aktif = a.p_aktif; return null;
      case 'sa_atur_superadmin': if (a.p_tambah) S.admin.push(a.p_email); else S.admin = S.admin.filter((e) => e !== a.p_email); return null;
      default: throw new Error('demo: ' + fn);
    }
  },
  async klaimUndangan() { return 0; },
  async waSessions() { return D.wa_sessions.map((s) => { if (s.status === 'qr' && Date.now() - s._t > 7000) Object.assign(s, { status: 'terhubung', qr: null, phone: D.wa.find((w) => w.id === s.wa_number_id)?.phone || '6285778082138' }); return { ...s }; }); },
  async addWaSession(t, label, waNumberId = null) { const s = { id: 's' + Date.now(), label, wa_number_id: waNumberId, status: 'qr', qr: DEMO_QR, chat_tercatat: 0, _t: Date.now(), last_seen: new Date().toISOString() }; D.wa_sessions.push(s); return s; },
  async inboxChats(t, { wa = '', filter = '', q = '', offset = 0, iklan = null, mode = 'pantau', dari = null, sampai = null, basis = 'mulai' } = {}) {
    const kjTgl = basis === 'mulai' && !!(dari || sampai);
    const lead = (c) => D.leads.find((l) => l.id === c.lead_id) || null;
    const kjClose = filter === 'closing' && mode === 'pantau';
    const dalam = (x) => !!x && (!dari || x >= dari) && (!sampai || x < sampai);
    const s = q.trim().toLowerCase(), d = s.replace(/\D/g, '').replace(/^0/, '');
    const list = demoChats().map((c) => ({ ...c, lead: lead(c) })).filter((c) => (!wa || c.wa_number_id === wa)
      && (filter !== 'kode' || c.kode) && (filter !== 'ctwa' || c.ad_name) && (filter !== 'tanpa' || (!c.kode && !c.ad_name && !c.lead_id))
      && (filter !== 'closing' || (kjClose ? demoKj(c.id)[0]?.closing_at : c.lead?.paid_at)) && (filter !== 'belum' || (!c.last_from_me && !c.selesai))
      && (kjTgl ? dalam(demoKj(c.id)[0]?.mulai_at) : filter === 'closing' ? dalam(kjClose ? demoKj(c.id)[0]?.closing_at : c.lead?.paid_at) : (!dari && !sampai) || dalam(c.last_at)) && (!iklan || iklan.includes(c.iklan_id))
      && (mode !== 'leads' || c.lead_id || c.kode || c.ad_name || ['ctwa', 'lp'].includes(c.iklan_sumber) || c.jenis === 'iklan')
      && (!['organik', 'iklan', 'lama'].includes(filter) || c.jenis === filter)
      && (!s || (c.nama || '').toLowerCase().includes(s) || (c.kode || '').toLowerCase().includes(s) || (d.length >= 3 && (c.phone || '').includes(d))));
    return wait(list.map((c) => ({ ...c, kj: demoKj(c.id) })).sort((a, b) => b.last_at.localeCompare(a.last_at)).slice(offset, offset + 20));
  },
  async teleponChat(id) { return wait(id === 'cx3' ? [{ at: new Date(Date.now() - 3 * 3600e3).toISOString(), status: 'terminate', diangkat: false, video: false }, { at: new Date(Date.now() - 26 * 3600e3).toISOString(), status: 'terminate', diangkat: true, video: false }] : []); },
  async tandaiSelesai(id, s = true) { return wait(); },
  async leadDariChat(id) { const c = demoChats().find((x) => x.id === id); if (c?.lead) return c.lead;
    const l = { id: 'l' + Date.now(), tenant_id: D.tenant.id, stage: 'A', sumber: 'manual', phone: c?.phone, nama: c?.nama, created_at: new Date().toISOString() }; D.leads.push(l); if (c) c.lead = l; return wait(l); },
  async abaikanChat(id, label) { const c = demoChats().find((x) => x.id === id); const cfg = D.tenant.closing_cfg = { ...(D.tenant.closing_cfg || {}) };
    if (c?.phone) cfg.abaikan_nomor = [...(cfg.abaikan_nomor || []), c.phone + (label ? '|' + label : '')]; return wait(cfg); },
  async alasanChat(id) { const kj = demoKj(id); const ms = demoMsgs(id); return wait({ kj, msg: Object.fromEntries(ms.map((m) => [m.id, m])) }); },
  async lengkapiLeads() { return wait(0); },
  async hitungUlangClosing() { return wait({ order: 2, closing_rate: 1 }); },
  async pantauAturan() { return wait(demoPantau().aturan.map((a) => ({ ...a }))); },
  async simpanAturan(row) { const P = demoPantau(); if (row.id) return Object.assign(P.aturan.find((a) => a.id === row.id), row); const a = { ...row, id: 'pa' + Date.now(), created_at: new Date().toISOString() }; P.aturan.push(a); return a; },
  async hapusAturan(id) { const P = demoPantau(); P.aturan = P.aturan.filter((a) => a.id !== id); },
  async temuan(t, { from, to, aturan = '', wa = '', siapa = '', status = '', offset = 0 } = {}) {
    const list = demoPantau().temuan.filter((x) => x.at >= from && x.at < to && (!aturan || x.aturan_id === aturan) && (!wa || x.wa_number_id === wa)
      && (!siapa || x.from_me === (siapa === 'cs')) && (status !== 'baru' || !x.ditinjau_at) && (status !== 'dihapus' || x.dihapus_at));
    return wait({ rows: list.slice(offset, offset + 20), total: list.length });
  },
  async dataChat(t, dari, sampai, wa = null, mode = 'masuk') {
    const out = []; const [y, m] = dari.split('-').map(Number); const n = Number(sampai.slice(8));
    const rnd = (i, k, a, b) => a + (((i + 3) * 2654435761 + k * 97 + m * 131 + (wa ? wa.length * 17 : 0)) % (b - a + 1));
    const skala = wa ? 1 : 2;
    for (let d = 1; d <= n; d++) {
      const i = d;
      const org = rnd(i, 1, 1, 14) * skala, ikl = rnd(i, 2, 1, 14) * skala, lama = rnd(i, 3, 1, 11) * skala;
      const co = Math.min(org, rnd(i, 4, 0, 6) * skala), ci = Math.min(ikl, rnd(i, 5, 0, 5) * skala), cl = Math.min(lama, rnd(i, 6, 1, 9) * skala);
      out.push({ tanggal: `${dari.slice(0, 8)}${String(d).padStart(2, '0')}`, baru_organik: org, baru_iklan: ikl, lama,
        closing_organik: co, closing_iklan: ci, closing_lama: cl, orderan: co + ci + cl + rnd(i, 7, 0, 3), telepon: rnd(i, 8, 0, 3) === 3 ? 2 : 0, telepon_tak: rnd(i, 8, 0, 3) === 3 ? 1 : 0, telepon_chat: rnd(i, 8, 0, 3) === 3 ? 1 : 0 });
    }
    return wait(out);
  },
  async tinjauTemuan(id) { demoPantau().temuan.find((x) => x.id === id).ditinjau_at = new Date().toISOString(); },
  async konversi(t, from, to) { return wait(demoPantau().konversi.filter((k) => (k.masuk_at && k.masuk_at >= from && k.masuk_at < to) || (k.closing_at && k.closing_at >= from && k.closing_at < to))); },
  async hubungkanChatKlik(chatId, clickId) {
    const ch = demoChats().find((x) => x.id === chatId); const k = D.clicks.find((x) => x.id === clickId);
    if (D.leads.some((l) => l.click_id === clickId)) throw new Error(`Klik ${k.kode} sudah terhubung ke chat lain`);
    const l = { id: 'l' + Date.now(), tenant_id: D.tenant.id, click_id: k.id, wa_number_id: ch.wa_number_id, phone: ch.phone, nama: ch.nama, nama_sumber: 'profil', stage: 'A', sumber: 'lp', created_at: new Date().toISOString() };
    D.leads.push(l); Object.assign(ch, { lead_id: l.id, kode: k.kode, iklan_id: k.ad_id, iklan_nama: k.ad_name, campaign_nama: k.campaign_name, iklan_sumber: 'lp' }); return l.id;
  },
  async inboxChat(id) { const c = demoChats().find((x) => x.id === id); return c ? { ...c, lead: D.leads.find((l) => l.id === c.lead_id) || null } : null; },
  async inboxMessages(id, before = null) {
    const tm = demoPantau().temuan.filter((x) => x.chat_id === id).map((x) => ({ id: x.message_id, chat_id: id, from_me: x.from_me, teks: x.teks, tipe: 'teks', at: x.at, dihapus_at: x.dihapus_at }));
    const m = demoMsgs(id).concat(tm).sort((a, b) => (a.at < b.at ? -1 : 1)).filter((x) => !before || x.at < before); return wait(m.slice(-30));
  },
  async cmdWaSession(id, p) { const s = D.wa_sessions.find((x) => x.id === id); if (p === 'logout') Object.assign(s, { status: 'keluar', phone: null }); else Object.assign(s, { status: 'qr', qr: DEMO_QR, _t: Date.now() }); },
  async delWaSession(id) { D.wa_sessions = D.wa_sessions.filter((x) => x.id !== id); },
  async gatewayStatus() { return { versi: '1.5.0', bot: 'aventra_notif_bot', last_seen: new Date(Date.now() - 12e3).toISOString() }; },
  async extStatus() { return { plan: 'free', plan_until: null, kuota: 100, terpakai: 37, prefix: 'MR' }; },
  async members() { return wait(D.team.slice()); },
  async beliPaket(b) { await wait(); return b.aksi === 'beli' ? { ok: true, link: '#', kode: 'DEMO1234567890' } : { ok: true, status: 'lunas', email: 'pembeli@contoh.id', bisnis: 'Kilau Clean', paket: 'Growth 1 tahun' }; },
  async klaimPembayaran() { return null; },
  async promoLanding() { return [{ kode: 'HEMAT20', judul: 'Diskon 20% paket tahunan', keterangan: 'Khusus pendaftar Desember', jenis: 'persen', nilai: 20, tingkat: null, min_bulan: 12, sampai: new Date(Date.now() + 15 * 864e5).toISOString() }]; },
  async cekPromo(kode, paket) {
    await wait(); const k = String(kode || '').trim().toUpperCase(); const p = (await this.hargaPaket()).find((x) => x.kode === paket);
    if (k !== 'HEMAT20') return { ok: false, alasan: 'Kode promo tidak ditemukan' };
    if (!p || p.bulan < 12) return { ok: false, alasan: 'Kode promo berlaku untuk durasi minimal 12 bulan' };
    const v = Math.round(p.harga * 0.2); return { ok: true, kode: k, judul: 'Diskon 20% paket tahunan', harga: p.harga, potongan: v, total: p.harga - v };
  },
  async timAkun(b) { await wait(); return { ok: true, status: b.aksi === 'buat' ? 'dibuat' : 'diubah' }; },
  async addMember(t, email, nama, role, jabatan, menus) { D.team.push({ user_id: null, undangan_id: 'u' + Date.now(), email, nama, role, jabatan, menus, status: 'diundang' }); return 'diundang'; },
  async updateMember(t, uid, nama, role, jabatan, menus) { const m = D.team.find((x) => x.user_id === uid); Object.assign(m, m.role === 'owner' ? { nama, jabatan } : { nama, role, jabatan, menus }); },
  async updateInvite(id, nama, role, jabatan, menus) { Object.assign(D.team.find((m) => m.undangan_id === id), { nama, role, jabatan, menus }); },
  async renameMe(t, nama) { D.team[0].nama = nama; },
  async removeMember(t, uid) { D.team = D.team.filter((m) => m.user_id !== uid); },
  async removeInvite(id) { D.team = D.team.filter((m) => m.undangan_id !== id); },
  async waNumbers() { return wait(D.wa.slice()); },
  async saveWa(row) { if (row.id) return Object.assign(D.wa.find((w) => w.id === row.id), row); const w = { ...row, id: 'w' + Date.now() }; D.wa.push(w); return w; },
  async linkWaSession(id, waNumberId, label) { Object.assign(D.wa_sessions.find((s) => s.id === id), { wa_number_id: waNumberId }, label ? { label } : {}); },
  async deleteWa(id) { D.wa.splice(D.wa.findIndex((w) => w.id === id), 1); },
  async clicks(t, f, to) { return wait(sortDesc(D.clicks.filter((c) => inRange(c.created_at, f, to)).map(rapi))); },
  async clickByKode(t, k) { return D.clicks.find((c) => c.kode === k.trim().toUpperCase()) ?? null; },
  async leads(t, f, to) { return wait(sortDesc(D.leads.filter((l) => inRange(l.created_at, f, to)))); },
  async leadByClick(cid) { return D.leads.find((l) => l.click_id === cid) ?? null; },
  async createLead(row) { const l = { id: 'l' + Date.now(), stage: 'A', sumber: 'manual', created_at: new Date().toISOString(), ...row }; D.leads.push(l); return l; },
  async updateLead(id, p) { Object.assign(D.leads.find((l) => l.id === id), p); },
  async pendingLeads() { return D.leads.filter((l) => l.click_id && !l.lead_sent_at && Date.now() - Date.parse(l.created_at) < 6.9 * 864e5).map((l) => ({ id: l.id, created_at: l.created_at })); },
  async cekLp(t, url) {
    await new Promise((r) => setTimeout(r, 900));
    const u = /^https?:/.test(url) ? url : 'https://' + url;
    return { ok: true, url: u, dicek: new Date().toISOString(), skor: 'warn', ringkas: { pixel_ids: ['1234567890123456'], script: 1, tombol: 3 }, hasil: [
      { k: 'contact_manual', status: 'warn', judul: "Ada fbq('track','Contact') manual di halaman", detail: 'Contact sudah dikirim script Aventra (browser + server, tanpa dobel). Hapus yang manual supaya tidak terhitung 2 kali.' },
      { k: 'nomor_asing', status: 'info', judul: 'Nomor di tombol belum terdaftar: +6281299998888', detail: 'Klik tetap tercatat, tapi chat diarahkan ke nomor aktif di Aventra (SBY, MLG).' },
      { k: 'halaman', status: 'ok', judul: 'Halaman bisa dibuka', detail: u },
      { k: 'script', status: 'ok', judul: 'Script Aventra terpasang dengan kunci bisnis ini' },
      { k: 'pixel', status: 'ok', judul: 'Kode Pixel 1234567890123456 terpasang manual di halaman', detail: 'Script Aventra tidak memasang ulang kode dasar Pixel, jadi PageView tidak dobel.' },
      { k: 'tombol', status: 'ok', judul: '3 tombol WhatsApp ditemukan', detail: 'Klik di tombol ini otomatis tercatat dan diberi kode promo.' },
    ] };
  },
  async sendLead(id) { const l = D.leads.find((x) => x.id === id); if (l?.click_id) { l.lead_sent_at = new Date().toISOString(); return { ok: true, terkirim: true }; } return { ok: true, lewati: 'tanpa klik' }; },
  async markPaid(id, nilai) {
    const l = D.leads.find((x) => x.id === id);
    Object.assign(l, { stage: 'E', alasan: null, nilai, paid_at: new Date().toISOString(), purchase_sent_at: new Date().toISOString() });
    D.events.push({ id: D.events.length + 1, lead_id: id, event_name: 'Purchase', ok: true, response: { events_received: 1 }, created_at: new Date().toISOString() });
    return { ok: true, terkirim: true };
  },
  async events(t, f, to) { return wait(sortDesc(D.events.filter((e) => (!f || e.created_at >= f) && (!to || e.created_at < to)))); },
  async tokenStatus() { return D.token; },
  async testClicks() { return sortDesc(D.clicks.filter((c) => (c.fbclid || '').startsWith('TES'))); },
  async leadsForClicks(ids) { return D.leads.filter((l) => ids.includes(l.click_id)); },
  async insights(t, f, to) { return D.insights.filter((r) => r.tanggal >= f && r.tanggal <= to); },
  async adsTokenStatus() { return D.adsToken; },
  async saveAdsToken(t, v) { D.adsToken = v ? new Date().toISOString() : null; },
  async syncMeta() { await wait(); return { ok: true, baris: D.insights.length, spend: D.insights.reduce((s, r) => s + r.spend, 0) }; },
  async deleteTestData() {
    const ids = D.clicks.filter((c) => (c.fbclid || '').startsWith('TES')).map((c) => c.id);
    D.leads = D.leads.filter((l) => !ids.includes(l.click_id)); D.clicks = D.clicks.filter((c) => !ids.includes(c.id)); return ids.length;
  },
  async saveToken(t, v) { D.token = v ? new Date().toISOString() : null; },
  async keys() { return D.keys.slice(); },
  async createKey(t, nama) { const k = 'ak_' + 'd'.repeat(48); D.keys.unshift({ id: 'k' + Date.now(), nama, prefix: k.slice(0, 10), revoked: false, last_used: null, created_at: new Date().toISOString() }); return k; },
  async revokeKey(id) { D.keys.find((k) => k.id === id).revoked = true; },
};

export const api = DEMO ? demo : real;
