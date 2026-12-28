#!/bin/bash
# DachaLux: tayyor videolar dasturini shu Mac'ga o'rnatadi. Ishlatish: ornatish.command "/Users/.../Pictures/REKLAMA"
set -eu
cd "$(dirname "$0")"
PAPKA="${1:-$HOME/Pictures/REKLAMA}"
UY="$HOME/Library/Application Support/DachaLux"
NOM="uz.dachalux.tayyor-video"
PLIST="$HOME/Library/LaunchAgents/$NOM.plist"
[ -d "$PAPKA" ] || { echo "Papka topilmadi: $PAPKA"; exit 1; }
export PATH="$UY/bin:/opt/homebrew/bin:/usr/local/bin:$PATH"
command -v ffprobe >/dev/null || { echo "ffprobe kerak. Avval: brew install ffmpeg"; exit 1; }
mkdir -p "$UY/dastur/mac" "$UY/dastur/youtube" "$HOME/Library/LaunchAgents"
cp joylovchi.py "$UY/dastur/mac/"
cp ../youtube/tayyor.py ../youtube/muqova.py ../youtube/tiktok.py ../dachalux-yordamchi/Montserrat.ttf "$UY/dastur/youtube/"
[ -x "$UY/venv/bin/python3" ] || python3 -m venv "$UY/venv"
"$UY/venv/bin/python3" -m pip install -q --disable-pip-version-check certifi "imageio-ffmpeg==0.6.0" "pillow==11.3.0"
# Dasturning o'z ffmpeg'i (iPhone HDR uchun zscale bilan), Mac'dagi boshqa ffmpeg'ga tegilmaydi. 0.6.0: yangisi Python 3.10+ so'raydi (pillow 11.3.0 ham shunday)
mkdir -p "$UY/bin"
ln -sf "$("$UY/venv/bin/python3" -c 'import imageio_ffmpeg; print(imageio_ffmpeg.get_ffmpeg_exe())')" "$UY/bin/ffmpeg"
FILTRLAR="$("$UY/bin/ffmpeg" -hide_banner -filters 2>/dev/null || true)"
case "$FILTRLAR" in *zscale*) ;; *) echo "ffmpeg ishlamadi (zscale yo'q)"; exit 1 ;; esac
# cloudflared: Instagram videoni olayotganda video.dachalux.uz havolasini ochadi (kaliti: tunnel.json). Versiya va nazorat yig'indisi qotirilgan
CF=2026.10.7
if [ "$("$UY/bin/cloudflared" --version 2>/dev/null | awk '{print $3}')" != "$CF" ]; then
  case "$(uname -m)" in
    arm64) A=arm64; Y=3586ccf397e98e5f437e60e7c307ca6ac463e110580503af8bb8e6f9ebf831bd ;;
    *) A=amd64; Y=02f3edfd87684dd5b705607688e4eb4b323f6e777b81e7b3a85af556aa356848 ;;
  esac
  T="$(mktemp -d)"
  curl -fsSL -o "$T/cf.tgz" "https://github.com/cloudflare/cloudflared/releases/download/$CF/cloudflared-darwin-$A.tgz"
  echo "$Y  $T/cf.tgz" | shasum -a 256 -c - >/dev/null || { echo "cloudflared fayli buzuq, o'rnatilmadi"; exit 1; }
  tar xzf "$T/cf.tgz" -C "$T" cloudflared
  mv -f "$T/cloudflared" "$UY/bin/cloudflared"
  rm -rf "$T"
fi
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
