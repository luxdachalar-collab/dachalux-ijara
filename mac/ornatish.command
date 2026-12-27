#!/bin/bash
# DachaLux: tayyor videolar dasturini shu Mac'ga o'rnatadi. Ishlatish: ornatish.command "/Users/.../Pictures/REKLAMA"
set -eu
cd "$(dirname "$0")"
PAPKA="${1:-$HOME/Pictures/REKLAMA}"
UY="$HOME/Library/Application Support/DachaLux"
NOM="uz.dachalux.tayyor-video"
PLIST="$HOME/Library/LaunchAgents/$NOM.plist"
[ -d "$PAPKA" ] || { echo "Papka topilmadi: $PAPKA"; exit 1; }
export PATH="/opt/homebrew/opt/ffmpeg-full/bin:/usr/local/opt/ffmpeg-full/bin:/opt/homebrew/bin:/usr/local/bin:$UY:$PATH"
FILTRLAR="$(ffmpeg -hide_banner -filters 2>/dev/null || true)"
case "$FILTRLAR" in
  *zscale*) ;;
  "") echo "ffmpeg kerak. Avval: brew install ffmpeg-full"; exit 1 ;;
  *) echo "Bu ffmpeg'da zscale yo'q (iPhone HDR videolari uchun kerak). Avval: brew install ffmpeg-full"; exit 1 ;;
esac
command -v ffprobe >/dev/null || { echo "ffprobe topilmadi"; exit 1; }
mkdir -p "$UY/dastur/mac" "$UY/dastur/youtube" "$UY/dastur/dachalux-yordamchi" "$HOME/Library/LaunchAgents"
cp joylovchi.py "$UY/dastur/mac/"
cp ../youtube/tayyor.py ../youtube/video.py ../youtube/musiqa.py ../youtube/tiktok.py "$UY/dastur/youtube/"
cp ../dachalux-yordamchi/Montserrat.ttf "$UY/dastur/dachalux-yordamchi/"; cp ../logo-mark.png "$UY/dastur/"
[ -x "$UY/venv/bin/python3" ] || python3 -m venv "$UY/venv"
"$UY/venv/bin/python3" -m pip install -q --disable-pip-version-check "pillow>=10" numpy certifi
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
  <key>ProgramArguments</key><array><string>$UY/venv/bin/python3</string><string>$UY/dastur/mac/joylovchi.py</string></array>
  <key>StartInterval</key><integer>900</integer>
  <key>RunAtLoad</key><true/>
  <key>Nice</key><integer>10</integer>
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
