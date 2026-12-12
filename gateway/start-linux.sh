#!/usr/bin/env bash
# Aventra WA Gateway - VPS Linux. Pakai PM2 agar menyala otomatis setelah reboot.
cd "$(dirname "$0")"
[ -d node_modules ] || npm install --omit=dev
npx pm2 start index.js --name aventra-wa --time
npx pm2 save
echo "Lihat log: npx pm2 logs aventra-wa"
