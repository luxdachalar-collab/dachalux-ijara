#!/bin/bash
# DachaLux: tayyor videolar dasturini shu Mac'ga o'rnatadi. Ishlatish: ornatish.command "/Users/.../Pictures/REKLAMA"
set -eu
cd "$(dirname "$0")"
PAPKA="${1:-$HOME/Pictures/REKLAMA}"
UY="$HOME/Library/Application Support/DachaLux"
NOM="uz.dachalux.tayyor-video"
PLIST="$HOME/Library/LaunchAgents/$NOM.plist"
[ -d "$PAPKA" ] || { echo "Papka topilmadi: $PAPKA"; exit 1; }
if ! PATH="/opt/homebrew/bin:/usr/local/bin:$PATH" command -v ffmpeg >/dev/null && [ ! -x "$UY/ffmpeg" ]; then
  echo "ffmpeg kerak. Avval: brew install ffmpeg"; exit 1
fi
mkdir -p "$UY" "$HOME/Library/LaunchAgents"
cp tayyor-video.sh "$UY/tayyor-video.sh"; chmod 755 "$UY/tayyor-video.sh"
[ -f otkaz.txt ] && [ ! -f "$UY/otkaz.txt" ] && cp otkaz.txt "$UY/otkaz.txt"
echo "$PAPKA" > "$UY/papka.txt"
if [ ! -s "$UY/kalit" ]; then
  (umask 077; openssl rand -hex 32 > "$UY/kalit")
fi
cat > "$PLIST" <<P
<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0"><dict>
  <key>Label</key><string>$NOM</string>
  <key>ProgramArguments</key><array><string>/bin/bash</string><string>$UY/tayyor-video.sh</string></array>
  <key>StartInterval</key><integer>1800</integer>
  <key>RunAtLoad</key><true/>
  <key>ProcessType</key><string>Background</string>
  <key>LowPriorityIO</key><true/>
  <key>StandardOutPath</key><string>$UY/jurnal.txt</string>
  <key>StandardErrorPath</key><string>$UY/jurnal.txt</string>
</dict></plist>
P
launchctl bootout "gui/$(id -u)/$NOM" 2>/dev/null || true
launchctl bootstrap "gui/$(id -u)" "$PLIST"
# Botga ulash: havolada kalitning o'zi emas, faqat izi (sha256). Telegram'da "Boshlash", keyin "Ha, bu mening Mac'im".
IZ="$(printf %s "$(cat "$UY/kalit")" | openssl dgst -sha256 -binary | openssl base64 -A | tr '+/' '-_' | tr -d '=')"
open "https://t.me/dachalux_uz_bot?start=mac_$IZ"
echo "O'rnatildi. Telegram ochildi: Boshlash, keyin «Ha, bu mening Mac'im» ni bosing."
