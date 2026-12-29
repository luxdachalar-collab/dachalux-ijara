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
[ "$("$B" --ruxsat)" = "ruxsat yo'q" ] || { echo "XATO: o'rnatilmasdan ruxsat bor deyapti"; exit 1; }
"$B" --ornatish-skripti > "$RUNNER_TEMP/ornat.sh"
sudo sh "$RUNNER_TEMP/ornat.sh"
sudo visudo -c >/dev/null
[ "$("$B" --ruxsat)" = "ruxsat bor" ] || { echo "XATO: o'rnatilgan ruxsat ko'rinmadi"; sudo -n -l; exit 1; }
sudo sed -i '' 's/ Ruxsat 2-versiya//' "/Library/Application Support/DachaLux-Uygoq/qorovul.sh"
[ "$("$B" --ruxsat)" = "ruxsat yo'q" ] || { echo "XATO: eski ruxsat yangi deb olindi"; exit 1; }
sudo sh "$RUNNER_TEMP/ornat.sh"
echo "OK: ruxsat to'g'ri aniqlanadi"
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

pmset -g sched | grep -i "wakepoweron at 8:00PM" || { echo "XATO: 20:00 da uyg'onish o'rnatilmadi"; pmset -g sched; exit 1; }
# Soxta bot: birinchi so'rovga "odatiy" buyrug'ini beradi, keyin hamma so'rovni faylga yozadi
mkdir -p "$HOME/Library/Application Support/DachaLux"
echo sinov-kaliti-sinov-kaliti-sinov-kaliti > "$HOME/Library/Application Support/DachaLux/kalit"
cat > "$RUNNER_TEMP/bot.py" <<'P'
import http.server, json, sys
n = 0
class S(http.server.BaseHTTPRequestHandler):
    def do_POST(self):
        global n; n += 1
        q = json.loads(self.rfile.read(int(self.headers["content-length"])))
        assert self.headers["x-mac-key"].startswith("sinov")
        print(json.dumps(q), flush=True)
        b = json.dumps({"videoTayyor": False, **({"buyruq": {"id": "b1", "amal": "odatiy"}} if n == 1 else {})}).encode()
        self.send_response(200); self.send_header("content-length", str(len(b))); self.end_headers(); self.wfile.write(b)
    def log_message(self, *a): pass
http.server.HTTPServer(("127.0.0.1", 8799), S).serve_forever()
P
python3 "$RUNNER_TEMP/bot.py" > "$RUNNER_TEMP/bot.txt" & S=$!
UYGOQ_BOT="http://127.0.0.1:8799/?machol" "$B" & P=$!
kut 1 20 "qayta ochildi"
kut 0 45 "botdan kelgan buyruq bajarildi"
sleep 2; cat "$RUNNER_TEMP/bot.txt"
grep -q '"bajarildi": "b1"' "$RUNNER_TEMP/bot.txt" || { echo "XATO: javob botga qaytmadi"; exit 1; }
kill "$S"; kill -TERM "$P"; wait "$P" || true
defaults write uz.dachalux.uygoq rejim cheksiz

"$B" & P=$!
kut 1 20 "qayta ochilganda tanlangan rejim davom etdi"
kill -9 "$P"; wait "$P" 2>/dev/null || true
[ "$(flag)" = 1 ] || { echo "XATO: sinov sharti buzildi"; exit 1; }
touch -t 202601010000 "$HOME/Library/Application Support/DachaLux-Uygoq/yurak" # 3 daqiqa kutmaslik uchun
kut 0 80 "dastur o'ldirilganda qorovul odatiy holatni qaytardi"
