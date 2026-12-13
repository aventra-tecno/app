// Aventra Leads · Pixel Meta milik Aventra (diatur di Super Admin › Pixel Landing)
// Dipakai di halaman daftar & langganan: CompleteRegistration, InitiateCheckout, Purchase.
// Purchase juga dikirim dari server (Conversions API) dengan event_id sama → Meta menghapus duplikat.
import { SUPABASE_URL, SUPABASE_ANON_KEY, DEMO } from './config.js';

let siap = null;
function muat() {
  if (siap) return siap;
  siap = (DEMO ? Promise.resolve(null) : fetch(`${SUPABASE_URL}/rest/v1/app_setting?select=nilai&kunci=eq.landing_cfg`, {
    headers: { apikey: SUPABASE_ANON_KEY, Authorization: `Bearer ${SUPABASE_ANON_KEY}` },
  }).then((r) => (r.ok ? r.json() : null)).then((r) => r?.[0]?.nilai || null).catch(() => null)).then((c) => {
    if (!c?.pixel_id) return null;
    /* eslint-disable */
    !function(f,b,e,v,n,t,s){if(f.fbq)return;n=f.fbq=function(){n.callMethod?n.callMethod.apply(n,arguments):n.queue.push(arguments)};if(!f._fbq)f._fbq=n;n.push=n;n.loaded=!0;n.version='2.0';n.queue=[];t=b.createElement(e);t.async=!0;t.src=v;s=b.getElementsByTagName(e)[0];s.parentNode.insertBefore(t,s)}(window,document,'script','https://connect.facebook.net/en_US/fbevents.js');
    /* eslint-enable */
    window.fbq('init', c.pixel_id);
    return c;
  });
  return siap;
}
// kunci: nama sakelar di Super Admin (daftar, checkout, purchase)
export async function lacak(kunci, event, data = {}, eventID) {
  try {
    const c = await muat();
    if (!c || c[kunci] === false) return;
    window.fbq('track', event, data, eventID ? { eventID } : undefined);
  } catch { /* abaikan */ }
}
// cookie _fbp/_fbc untuk dicocokkan Conversions API
export function cookieMeta() {
  const ambil = (n) => (document.cookie.match(new RegExp('(?:^|; )' + n + '=([^;]*)')) || [])[1];
  let fbc = ambil('_fbc');
  const klik = new URLSearchParams(location.search).get('fbclid') || sessionStorage.getItem('ld_fbclid');
  if (!fbc && klik) fbc = `fb.1.${Date.now()}.${klik}`;
  return { fbp: ambil('_fbp') || null, fbc: fbc || null };
}
// simpan fbclid & paket pilihan dari landing page (dibawa lewat URL)
try {
  const q = new URLSearchParams(location.search);
  if (q.get('fbclid')) sessionStorage.setItem('ld_fbclid', q.get('fbclid'));
  if (q.get('paket')) localStorage.setItem('ld_paket_pilihan', q.get('paket'));
} catch { /* abaikan */ }
if (!DEMO) muat();
