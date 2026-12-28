#!/bin/bash
# Faqat GitHub'dagi vaqtinchalik Mac uchun: ruxsatni o'rnatadi, dasturni yoqib, yopib va o'ldirib ko'radi.
set -euo pipefail
[ -n "${GITHUB_ACTIONS:-}" ] || { echo "Bu sinov faqat GitHub Actions'da ishlaydi"; exit 1; }
B="$1/Contents/MacOS/Uygoq"
flag() { pmset -g | awk '/SleepDisabled/ {print $2}' | grep . || echo 0; }
kut() { # kut <qiymat> <soniya> <nima>
  for _ in $(seq "$2"); do [ "$(flag)" = "$1" ] && { echo "OK: $3"; return; }; sleep 1; done
  echo "XATO: $3 (SleepDisabled=$(flag))"; exit 1
}
"$B" --sinov
"$B" --ornatish-skripti > "$RUNNER_TEMP/ornat.sh"
sudo sh "$RUNNER_TEMP/ornat.sh"
sudo visudo -c >/dev/null
sudo launchctl print system/uz.dachalux.uygoq-qorovul | grep -E "state|last exit"
pmset -g; pmset -g batt

defaults write uz.dachalux.uygoq rejim cheksiz
"$B" & P=$!
kut 1 20 "cheksiz rejim uxlashni yopdi"
sleep 70
[ "$(flag)" = 1 ] || { echo "XATO: qorovul ishlayotgan dasturga xalaqit berdi"; exit 1; }
echo "OK: 70 soniyadan keyin ham yoqiq"
screencapture -x "$RUNNER_TEMP/ekran.png" || true
sudo pmset -a disablesleep 0
kut 1 25 "tashqaridan o'zgartirilsa, o'zi qayta yoqadi"
kill -TERM "$P"; wait "$P" || true
kut 0 5 "dastur yopilganda odatiy holat qaytdi"

"$B" & P=$!
kut 1 20 "qayta ochilganda tanlangan rejim davom etdi"
kill -9 "$P"; wait "$P" 2>/dev/null || true
[ "$(flag)" = 1 ] || { echo "XATO: sinov sharti buzildi"; exit 1; }
touch -t 202601010000 "$HOME/Library/Application Support/DachaLux-Uygoq/yurak" # 3 daqiqa kutmaslik uchun
kut 0 80 "dastur o'ldirilganda qorovul odatiy holatni qaytardi"
