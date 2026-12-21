#!/usr/bin/env bash
# Aventra WA Gateway — pasang di VPS Linux (Ubuntu/Debian) dalam satu perintah:
#   curl -fsSL https://app.aventra.id/app/gateway/pasang-linux.sh | sudo bash
# Aman diulang. Tidak pernah menimpa .env dan folder sesi/.
set -euo pipefail
DIR=/opt/aventra-wa
BASE=https://app.aventra.id/app/gateway

echo "== Aventra WA Gateway · pasang di $DIR"

# 1) Node.js 20+
if ! command -v node >/dev/null || [ "$(node -p 'process.versions.node.split(".")[0]')" -lt 20 ]; then
  echo "-- memasang Node.js 20…"
  apt-get update -y && apt-get install -y curl ca-certificates
  curl -fsSL https://deb.nodesource.com/setup_20.x | bash -
  apt-get install -y nodejs
fi
echo "-- Node $(node -v)"

# 2) PM2 (menjaga gateway tetap jalan & menyala lagi setelah reboot / update)
command -v pm2 >/dev/null || npm install -g pm2

# 3) unduh file gateway terbaru (daftar dari versi.json, dicek sidik SHA-256)
mkdir -p "$DIR" && cd "$DIR"
curl -fsSL "$BASE/versi.json?t=$(date +%s)" -o versi.json
node -e '
const fs = require("fs"), crypto = require("crypto");
const m = JSON.parse(fs.readFileSync("versi.json", "utf8"));
(async () => {
  for (const [f, h] of Object.entries(m.files)) {
    const r = await fetch(process.argv[1] + "/" + f + "?t=" + Date.now());
    if (!r.ok) throw new Error(f + " HTTP " + r.status);
    const b = Buffer.from(await r.arrayBuffer());
    if (crypto.createHash("sha256").update(b).digest("hex") !== h) throw new Error("sidik " + f + " tidak cocok");
    fs.writeFileSync(f, b); console.log("   ✓ " + f);
  }
  console.log("-- versi " + m.versi);
})().catch((e) => { console.error("GAGAL:", e.message); process.exit(1); });
' "$BASE"
chmod +x start-linux.sh

# 4) .env (kunci rahasia) — dibuat sekali, diisi di server ini, tidak pernah dikirim ke mana pun
if [ ! -f .env ]; then
  echo
  echo "-- .env belum ada. Kalau kamu menyalin .env dari VPS lama, tekan Ctrl+C sekarang, salin ke $DIR, lalu jalankan perintah ini lagi."
  read -r -s -p "   Tempel SUPABASE_SECRET_KEY (sb_secret_…, tidak tampil di layar): " SK < /dev/tty; echo
  read -r -s -p "   Tempel GATEWAY_SECRET (sama dengan di Supabase › Edge Functions › Secrets): " GS < /dev/tty; echo
  umask 077
  cat > .env <<EOF
SUPABASE_URL=https://ydpyiwrznodxskpcwfcr.supabase.co
SUPABASE_SECRET_KEY=$SK
GATEWAY_SECRET=$GS
SESSION_DIR=./sesi
EOF
  echo "   ✓ .env dibuat"
fi
chmod 600 .env
mkdir -p sesi

# 5) dependensi + jalankan
npm install --omit=dev --no-audit --no-fund
pm2 delete aventra-wa >/dev/null 2>&1 || true
pm2 start index.js --name aventra-wa --time --max-memory-restart 900M
pm2 save
pm2 startup systemd -u root --hp /root >/dev/null 2>&1 || true
echo
echo "== Selesai. Gateway berjalan di PM2 (nama: aventra-wa) dan menyala sendiri setelah reboot."
echo "   Lihat log : pm2 logs aventra-wa"
echo "   Restart   : pm2 restart aventra-wa"
echo "   Status    : pm2 status"
