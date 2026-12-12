@echo off
title Aventra WA Gateway
REM Aventra WA Gateway - jalankan di VPS Windows (biarkan jendela ini terbuka, atau pakai Task Scheduler: lihat README)
cd /d "%~dp0"
echo Folder: %CD%
where node >nul 2>nul
if errorlevel 1 (
  echo [GAGAL] Node.js tidak ditemukan. Pasang Node.js 22 lalu buka ulang file ini.
  pause
  exit /b 1
)
if not exist ".env" (
  echo [GAGAL] File .env tidak ada di folder ini. Salin .env.example menjadi .env lalu isi kuncinya.
  pause
  exit /b 1
)
if not exist "node_modules" (
  echo Memasang paket pertama kali...
  call npm install --omit=dev
)
:ulang
node index.js
echo.
echo Gateway berhenti. Menyalakan ulang dalam 5 detik... (tutup jendela ini untuk berhenti)
timeout /t 5 >nul
goto ulang
