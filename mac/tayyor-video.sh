#!/bin/bash
# DachaLux: papkadagi tayyor videolarni siqib, bot navbatiga yuklaydi. Asl videolarga tegmaydi (faqat o'qiydi).
# launchd har 30 daqiqada ishga tushiradi (o'rnatish: mac/ornatish.command). Mac bash 3.2 bilan ishlaydi.
set -u
export PATH="/opt/homebrew/bin:/usr/local/bin:/usr/bin:/bin:/usr/sbin:/sbin" LC_ALL=en_US.UTF-8

UY="${DACHALUX_UY:-$HOME/Library/Application Support/DachaLux}"
PAPKA="$(cat "$UY/papka.txt" 2>/dev/null)"
BOT="${DACHALUX_BOT:-https://xmuatfimdtuhpaitnwnt.supabase.co/functions/v1/dachalux-bot}"
KALIT="$UY/kalit"            # maxfiy kalit, faqat shu Mac'da (chmod 600)
OTKAZ="$UY/otkaz.txt"        # joylanmaydigan fayllar nomi, har qatorda bitta
TUGAGAN="$UY/tugagan.txt"    # boshqa so'ralmaydigan fayllar izi
MAX_MB=40; MAX_SONIYA=170; MIN_SONIYA=5
FFMPEG="$(command -v ffmpeg || echo "$UY/ffmpeg")"

log() { echo "$(date '+%F %T') $*"; }
[ -d "$PAPKA" ] || { log "Papka topilmadi: $PAPKA"; exit 1; }
[ -s "$KALIT" ] || { log "Kalit yo'q, ornatish.command ni ishga tushiring"; exit 1; }
[ -x "$FFMPEG" ] || { log "ffmpeg topilmadi"; exit 1; }

# Bir vaqtda bitta nusxa ishlaydi (eskirgan qulf 3 soatdan keyin ochiladi)
QULF="$UY/qulf"
find "$QULF" -maxdepth 0 -mmin +180 -exec rmdir {} \; 2>/dev/null
mkdir "$QULF" 2>/dev/null || exit 0
TMP="$(mktemp -d)"
trap 'rm -rf "$TMP"; rmdir "$QULF" 2>/dev/null' EXIT
touch "$OTKAZ" "$TUGAGAN"

# Kalit buyruq qatorida ko'rinmasin: curl uni fayldan oladi
printf 'header = "x-mac-key: %s"\n' "$(cat "$KALIT")" > "$TMP/curl"
chmod 600 "$TMP/curl"
sorov() { curl -sS -m 60 -K "$TMP/curl" "$@"; }

# Fayl izi: hajmi + boshi va oxiridan 4 MB (katta faylni to'liq o'qimaydi)
izi() {
  { wc -c < "$1" | tr -d ' '; head -c 4194304 "$1"; tail -c 4194304 "$1"; } | shasum -a 256 | cut -d' ' -f1
}

siq() { # $1 asl, $2 chiqish
  local info son kbit
  info="$("$FFMPEG" -hide_banner -i "$1" 2>&1)"
  son="$(echo "$info" | sed -n 's/.*Duration: \([0-9]*\):\([0-9]*\):\([0-9]*\).*/\1 \2 \3/p' | awk 'NR==1{print $1*3600+$2*60+$3}')"
  [ -n "$son" ] || return 1
  if [ "$son" -gt "$MAX_SONIYA" ] || [ "$son" -lt "$MIN_SONIYA" ]; then return 2; fi
  kbit=$(( MAX_MB * 8192 / (son + 1) - 200 ))
  [ "$kbit" -gt 14000 ] && kbit=14000
  # HDR video 10 bitda qoladi, rangini keyin montaj to'g'rilaydi
  local pix=yuv420p
  echo "$info" | grep -Eq 'arib-std-b67|smpte2084' && echo "$info" | grep -q '10le' && pix=yuv420p10le
  "$FFMPEG" -nostdin -v error -y -i "$1" -map 0:v:0 -map '0:a:0?' \
    -vf "scale=w='if(gt(iw,ih),-2,min(1080,iw))':h='if(gt(iw,ih),min(1080,ih),-2)':flags=lanczos,fps=30" \
    -c:v libx264 -preset medium -crf 17 -maxrate "${kbit}k" -bufsize "${kbit}k" -pix_fmt $pix \
    -c:a aac -b:a 192k -ac 2 -movflags +faststart "$2"
}

# Tartib: aralash, lekin har safar bir xil (bitta dachaning videolari yonma-yon turmaydi)
find "$PAPKA" -maxdepth 1 -type f \( -iname '*.mp4' -o -iname '*.mov' -o -iname '*.m4v' \) ! -name '.*' -mmin +2 -print |
while IFS= read -r f; do printf '%s\t%s\n' "$(basename "$f" | shasum | cut -c1-12)" "$f"; done | sort | cut -f2- > "$TMP/royxat"

yuklandi=0
while IFS= read -r f <&3; do
  nom="$(basename "$f" | sed $'s/\xc2\xa0/ /g')" # Finder "— копия" oldiga maxsus bo'shliq qo'yadi
  grep -Fxq -- "$nom" "$OTKAZ" && continue
  iz="$(izi "$f")"
  grep -Fxq -- "$iz" "$TUGAGAN" && continue
  j="$(sorov --form-string "fayl=$nom" --form-string "izi=$iz" --form-string tekshir=1 "$BOT?tvyangi")" || { log "Internet yo'q"; exit 0; }
  case "$j" in
    OK) ;;
    TUGAGAN) echo "$iz" >> "$TUGAGAN"; continue ;;
    BOR|NOM) continue ;;
    TOLA) log "Navbat to'la"; break ;;
    ULANMAGAN) log "Mac hali botga ulanmagan"; exit 1 ;;
    *) log "$nom: bot javobi tushunarsiz"; continue ;;
  esac
  log "$nom: siqilyapti"
  siq "$f" "$TMP/v.mp4"; k=$?
  if [ $k -eq 2 ]; then log "$nom: juda uzun yoki juda qisqa, olinmaydi"; echo "$nom" >> "$OTKAZ"; continue; fi
  if [ $k -ne 0 ] || [ ! -s "$TMP/v.mp4" ]; then log "$nom: siqib bo'lmadi"; continue; fi
  j="$(sorov --form-string "fayl=$nom" --form-string "izi=$iz" "$BOT?tvyangi")"
  case "$j" in OK\ *) ;; *) log "$nom: navbatga olinmadi"; continue ;; esac
  id="$(echo "$j" | cut -d' ' -f2)"; url="$(echo "$j" | cut -d' ' -f3)"
  if curl -sS -f -m 1800 --retry 2 -o /dev/null -X PUT -H 'content-type: video/mp4' -H 'x-upsert: true' -T "$TMP/v.mp4" "$url" \
     && [ "$(sorov -X POST -d '' "$BOT?tvyuklandi=$id")" = "OK" ]; then
    yuklandi=$((yuklandi + 1)); log "$nom: navbatga qo'shildi"
  else
    log "$nom: yuklanmadi, keyingi safar yana urinaman"
  fi
done 3< "$TMP/royxat"
log "Tugadi, yangi yuklangan: $yuklandi"
