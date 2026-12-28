"""DachaLux: tayyor videolarni Mac papkasidan to'g'ridan-to'g'ri Instagram, Facebook, YouTube va TikTok'ka yuklaydi.

launchd har 15 daqiqada ishga tushiradi (o'rnatish: mac/ornatish.command). Bot nima qilishni aytadi (?tvish), video
papkadan to'g'ridan-to'g'ri tarmoqlarga yuklanadi, faqat probniy Reels vaqtinchalik havola orqali (tayyorlash qoidasi: youtube/tayyor.py). Asl videolar faqat o'qiladi, vaqtinchalik nusxa o'chadi.
Kalitlar jurnalga yozilmaydi.
"""
import base64
import contextlib
import fcntl
import hashlib
import http.client
import http.server
import json
import os
import re
import secrets
import ssl
import subprocess
import sys
import tempfile
import threading
import time
import traceback
import unicodedata
import urllib.parse
import uuid

UY = os.environ.get("DACHALUX_UY") or os.path.expanduser("~/Library/Application Support/DachaLux")
BOT = os.environ.get("DACHALUX_BOT") or "https://xmuatfimdtuhpaitnwnt.supabase.co/functions/v1/dachalux-bot"
os.environ["PATH"] = ":".join([os.path.join(UY, "bin"), "/opt/homebrew/bin", "/usr/local/bin", os.environ.get("PATH", "/usr/bin:/bin")])
sys.path.insert(0, os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), "youtube"))
import tayyor  # noqa: E402
import tiktok  # noqa: E402

try:
    import certifi
    SSL = ssl.create_default_context(cafile=certifi.where())
except ImportError:
    SSL = ssl.create_default_context()

TURLAR = (".mp4", ".mov", ".m4v")
MIN_DAVOM, MAX_DAVOM = 5, tayyor.MAX_DAVOM
BIR_YOQISHDA = 8  # bir ishga tushganda ko'pi bilan shuncha video


def log(*a):
    print(time.strftime("%F %T"), *a, flush=True)


def oqi(nom, yoq=""):
    try:
        with open(os.path.join(UY, nom), encoding="utf-8") as f:
            return f.read().strip()
    except FileNotFoundError:
        return yoq


def http_(url, data=None, headers=None, method=None, timeout=120):
    """data: bytes yoki o'qiladigan fayl (katta video xotiraga to'liq olinmaydi, content-length sarlavhada beriladi)."""
    u = urllib.parse.urlsplit(url)
    cls = http.client.HTTPSConnection if u.scheme == "https" else http.client.HTTPConnection
    c = cls(u.netloc, timeout=timeout, **({"context": SSL} if u.scheme == "https" else {}))
    try:
        c.request(method or ("POST" if data is not None else "GET"), u.path + ("?" + u.query if u.query else ""), data,
                  {"user-agent": "dachalux", **(headers or {})})
        r = c.getresponse()
        http_.sarlavha = {k.lower(): v for k, v in r.getheaders()}
        return r.status, r.read()
    finally:
        c.close()


def bot(yol, body=None, turi="application/json", urinish=3):
    data = body if isinstance(body, bytes) else json.dumps(body or {}).encode()
    for i in range(urinish):
        try:
            st, b = http_(f"{BOT}?{yol}", data, {"x-mac-key": oqi("kalit"), "content-type": turi}, "POST", timeout=150)
            if st == 403:
                raise SystemExit("Mac hali botga ulanmagan (Telegram'da tasdiqlang)")
            if st == 200:
                return json.loads(b or b"{}")
            xato = f"HTTP {st}"
        except (OSError, http.client.HTTPException) as e:
            xato = type(e).__name__
        if i + 1 < urinish:
            time.sleep(5 * (i + 1))
    raise RuntimeError(f"bot javob bermadi ({yol}): {xato}")


def tekshir(j):
    if j.get("xato"):
        raise RuntimeError(j["xato"])
    return j


def izi(path):
    """Fayl izi: hajmi + boshi va oxiridan 4 MB (katta faylni to'liq o'qimaydi)."""
    n = os.path.getsize(path)
    h = hashlib.sha256(f"{n}\n".encode())
    with open(path, "rb") as f:
        h.update(f.read(4 << 20))
        f.seek(max(0, n - (4 << 20)))
        h.update(f.read())
    return h.hexdigest()


def sof(nom):
    return unicodedata.normalize("NFC", nom).replace("\u00a0", " ")  # Finder "— копия" oldiga maxsus bo'shliq qo'yadi


def royxat():
    papka = oqi("papka.txt")
    if not os.path.isdir(papka):
        raise SystemExit(f"Papka topilmadi: {papka}")
    otkaz = {sof(x.strip()) for x in oqi("otkaz.txt").splitlines()}
    try:
        kesh = json.loads(oqi("izlar.json") or "{}")
    except ValueError:
        kesh = {}
    yangi, out, yollar = {}, [], {}
    for nom in sorted(os.listdir(papka)):
        p = os.path.join(papka, nom)
        if nom.startswith(".") or not nom.lower().endswith(TURLAR) or sof(nom) in otkaz or not os.path.isfile(p):
            continue
        s = os.stat(p)
        if time.time() - max(s.st_mtime, s.st_ctime) < 120:  # hali nusxalanayotgan bo'lishi mumkin
            continue
        k = f"{nom}|{s.st_size}|{int(s.st_mtime)}"
        try:
            e = kesh.get(k) or {"izi": izi(p), "davom": tayyor.malumot(p)["davom"]}
        except Exception as ex:
            log(f"{nom}: o'qib bo'lmadi ({ex})")
            continue
        if k not in kesh and not MIN_DAVOM <= e["davom"] <= MAX_DAVOM:
            log(f"{nom}: juda uzun yoki juda qisqa, olinmaydi")
        yangi[k] = e
        if MIN_DAVOM <= e["davom"] <= MAX_DAVOM:
            out.append({"fayl": sof(nom), "izi": e["izi"]})
            yollar[e["izi"]] = p
    vaqtincha = os.path.join(UY, "izlar.json.tmp")
    with open(vaqtincha, "w", encoding="utf-8") as f:
        json.dump(yangi, f)
    os.replace(vaqtincha, os.path.join(UY, "izlar.json"))
    return out, yollar


# ----- Tarmoqlar -----
class Noaniq(Exception):
    """Fayl to'liq ketdi, javob kelmadi: chiqqan bo'lishi mumkin, shuning uchun qayta yuklanmaydi."""


def javob(st, b, tok, nima):
    try:
        d = json.loads(b or b"{}")
    except ValueError:
        d = {}
    if st not in (200, 201):
        e = d.get("debug_info") or d.get("error") or {}
        log(f"  javob {st}: " + (b or b"").decode("utf-8", "replace").replace(tok, "***")[:600])
        raise RuntimeError(f"{nima}: HTTP {st} " + str(e.get("message", "") if isinstance(e, dict) else e).replace(tok, "***")[:200])
    return d


class Qoshma:
    """multipart so'rov: boshi + fayl + oxiri, fayl xotiraga olinmaydi."""
    def __init__(self, bosh, f, oxir):
        self.q = [bosh, f, oxir]

    def read(self, n=1 << 20):
        while self.q:
            x = self.q[0]
            if isinstance(x, bytes):
                self.q.pop(0)
                if x:
                    return x
            else:
                b = x.read(n)
                if b:
                    return b
                self.q.pop(0)
        return b""


def meta(c, fayl):
    n = os.path.getsize(fayl)
    with open(fayl, "rb") as f:
        if "maydon" not in c:
            d = javob(*http_(c["manzil"], f, {"Authorization": "OAuth " + c["tok"], "offset": "0", "file_size": str(n), "content-length": str(n),
                                              "content-type": "application/octet-stream"}, "POST", 1800), c["tok"], "video yuklanmadi")
            if not d.get("success"):
                raise RuntimeError("video yuklanmadi: " + str(d.get("debug_info") or "javob tushunarsiz").replace(c["tok"], "***")[:200])
            return c["kod"]
        ch = "----dachalux" + uuid.uuid4().hex  # Facebook oddiy video
        bosh = "".join(f'--{ch}\r\nContent-Disposition: form-data; name="{k}"\r\n\r\n{x}\r\n' for k, x in {"access_token": c["tok"], **c["maydon"]}.items())
        bosh = (bosh + f'--{ch}\r\nContent-Disposition: form-data; name="source"; filename="video.mp4"\r\nContent-Type: video/mp4\r\n\r\n').encode()
        oxir = f"\r\n--{ch}--\r\n".encode()
        try:
            j = http_(c["manzil"], Qoshma(bosh, f, oxir), {"content-type": f"multipart/form-data; boundary={ch}",
                                                           "content-length": str(len(bosh) + n + len(oxir))}, "POST", 1800)
        except (OSError, http.client.HTTPException) as e:
            raise (Noaniq if f.tell() == n else RuntimeError)(f"aloqa uzildi ({type(e).__name__})")
        d = javob(*j, c["tok"], "video yuklanmadi")
    if not d.get("id"):
        raise RuntimeError("Facebook video kodi kelmadi")
    return str(d["id"])


def bir_fayl(fayl, yol):
    """Faqat bitta maxfiy manzildagi bitta faylni beradigan server (Range bilan). Boshqa hamma manzil: 404."""
    n = os.path.getsize(fayl)

    class Server(http.server.BaseHTTPRequestHandler):
        protocol_version = "HTTP/1.1"
        timeout = 120

        def do_GET(self):
            if self.path != yol:
                self.send_response(404)
                self.send_header("content-length", "0")
                return self.end_headers()
            a, b = 0, n - 1
            m = re.fullmatch(r"bytes=(\d*)-(\d*)", self.headers.get("range", ""))
            m = m if m and (m[1] or m[2]) else None
            if m:
                a, b = (int(m[1]), min(int(m[2] or b), b)) if m[1] else (max(0, n - int(m[2])), b)
                if a > b:
                    self.send_response(416)
                    self.send_header("content-range", f"bytes */{n}")
                    self.send_header("content-length", "0")
                    return self.end_headers()
                self.send_response(206)
                self.send_header("content-range", f"bytes {a}-{b}/{n}")
            else:
                self.send_response(200)
            for k, x in {"content-type": "video/mp4", "content-length": str(b - a + 1), "accept-ranges": "bytes",
                         "cache-control": "private, no-store"}.items():  # Cloudflare nusxa saqlab qolmasin
                self.send_header(k, x)
            self.end_headers()
            if self.command == "HEAD":
                return
            with open(fayl, "rb") as f:
                f.seek(a)
                qoldi = b - a + 1
                while qoldi:
                    x = f.read(min(1 << 20, qoldi))
                    if not x:
                        break
                    self.wfile.write(x)
                    qoldi -= len(x)

        do_HEAD = do_GET

        def handle(self):
            try:
                super().handle()
            except OSError:  # oluvchi ulanishni o'zi uzdi
                pass

        def log_message(self, *a):  # maxfiy manzil jurnalga yozilmasin
            pass

    return http.server.ThreadingHTTPServer(("127.0.0.1", 0), Server)


def tunnel(port, yol):
    """cloudflared'ni ochadi va havola internetda ishlashini tekshiradi. Qaytaradi: (jarayon, havola)."""
    p = subprocess.Popen(["cloudflared", "tunnel", "--config", os.devnull, "--no-autoupdate", "--url", f"http://127.0.0.1:{port}"],
                         stdout=subprocess.DEVNULL, stderr=subprocess.PIPE, text=True, errors="replace")
    manzil, xatolar, ulandi = [], [], threading.Event()

    def oqi_():  # oxirigacha o'qiladi, aks holda cloudflared yozolmay to'xtab qoladi
        for q in p.stderr:
            m = re.search(r"https://[a-z0-9-]+\.trycloudflare\.com", q)
            if m and not manzil and "api.trycloudflare" not in m[0]:
                manzil.append(m[0])
            if "Registered tunnel connection" in q:
                ulandi.set()
            if re.search(r"\bERR\b|failed|error", q):
                xatolar.append(re.sub(r"[a-z0-9-]+\.trycloudflare\.com", "***", q.strip())[-200:])
        ulandi.set()  # dastur yopilib qoldi: bekorga kutilmasin
    threading.Thread(target=oqi_, daemon=True).start()
    try:
        if not ulandi.wait(90) or not manzil:
            raise RuntimeError("vaqtinchalik havola ochilmadi " + (xatolar[-1] if xatolar else ""))
        url, xato = manzil[0] + yol, ""
        for i in range(12):
            time.sleep(5 if i else 12)  # nom juda erta so'ralsa, Mac "yo'q" degan javobni eslab qoladi
            try:
                st, b = http_(url, headers={"range": "bytes=0-99"}, timeout=20)
                if st == 206 and len(b) == 100:
                    return p, url
                xato = f"HTTP {st}"
            except (OSError, http.client.HTTPException) as e:
                xato = type(e).__name__
        raise RuntimeError(f"vaqtinchalik havola ishlamadi ({xato})")
    except BaseException:
        yop(p)
        raise


def yop(p):
    p.terminate()
    try:
        p.wait(10)
    except subprocess.TimeoutExpired:
        p.kill()
        p.wait()


@contextlib.contextmanager
def havola(fayl):
    """Faylga vaqtinchalik maxfiy havola (Cloudflare tunnel): video Mac'ning o'zidan o'qiladi, blokdan chiqilganda havola yopiladi."""
    yol = f"/{secrets.token_urlsafe(32)}.mp4"
    server = bir_fayl(fayl, yol)
    threading.Thread(target=server.serve_forever, daemon=True).start()
    p = None
    try:
        for i in range(4):  # bepul havola har doim ham birinchi urinishda ochilavermaydi
            try:
                p, url = tunnel(server.server_port, yol)
                break
            except RuntimeError as e:
                log(f"  {e}")
                if i == 3:
                    raise
                time.sleep(30 * (i + 1))
        yield url
    finally:
        if p:
            yop(p)
        server.shutdown()
        server.server_close()


def probniy(asos, fayl):
    """Meta probniy (trial) Reels'ni faqat havola orqali oladi: to'g'ridan-to'g'ri yuklansa, indamay oddiy Reels qilib chiqaradi."""
    with havola(fayl) as url:
        kod = tekshir(bot("tvpost", {**asos, "havola": url}, urinish=1))["kod"]
        for _ in range(120):  # Instagram videoni olib bo'lguncha havola ochiq turadi (20 daqiqagacha)
            time.sleep(10)
            h = tekshir(bot("tvholat", {**asos, "kod": kod}))
            if h.get("holat") == "FINISHED":
                return kod
            if h.get("holat") != "IN_PROGRESS":
                raise RuntimeError("Instagram videoni qabul qilmadi: " + str(h.get("izoh") or h.get("holat"))[:200])
    raise RuntimeError("Instagram videoni 20 daqiqada olib bo'lmadi")


def youtube(tok, fayl, v, olcham, vaqt):
    davom, w, h = olcham
    qisqa = davom <= 180 and w <= h  # 3 daqiqadan uzuni va yotiq video Shorts emas, oddiy video bo'ladi
    meta_ = {
        "snippet": {"title": v["title"] if qisqa else v["title"].replace(" #shorts", ""), "description": v["matn"], "categoryId": "19",
                    "tags": ["dacha", "dacha ijarasi", "dachalux", "дача", "аренда дачи"] + (["shorts"] if qisqa else []), "defaultLanguage": "uz"},
        # publishAt faqat yopiq videoda ishlaydi: vaqti kelganda YouTube o'zi hammaga ochadi
        "status": {"privacyStatus": "private", "publishAt": time.strftime("%Y-%m-%dT%H:%M:%SZ", time.gmtime(vaqt / 1000)),
                   "selfDeclaredMadeForKids": False, "embeddable": True},
    }
    n = str(os.path.getsize(fayl))
    h = {"Authorization": "Bearer " + tok}
    st, b = http_("https://www.googleapis.com/upload/youtube/v3/videos?uploadType=resumable&part=snippet,status", json.dumps(meta_).encode(),
                  {**h, "content-type": "application/json; charset=UTF-8", "x-upload-content-type": "video/mp4", "x-upload-content-length": n}, "POST")
    javob(st, b, tok, "YouTube")
    manzil = http_.sarlavha.get("location")
    if not manzil:
        raise RuntimeError("YouTube yuklash manzilini bermadi")
    return yt_havola(yt_davomli(manzil, h, fayl, int(n), tok), qisqa)


def yt_davomli(manzil, h, fayl, n, tok):
    """Internet uzilsa YouTube'dan qayergacha kelganini so'rab, o'sha joydan davom etadi: ikkita video bo'lib qolmaydi."""
    a, xato = 0, ""
    for i in range(6):
        try:
            if i:
                time.sleep(15 * i)
                st, b = http_(manzil, b"", {**h, "content-length": "0", "content-range": f"bytes */{n}"}, "PUT")
                if st != 308:
                    return javob(st, b, tok, "YouTube")["id"]
                m = re.search(r"-(\d+)$", http_.sarlavha.get("range", ""))
                a = int(m[1]) + 1 if m else 0
            with open(fayl, "rb") as f:
                f.seek(a)
                st, b = http_(manzil, f, {**h, "content-type": "video/mp4", "content-length": str(n - a),
                                          "content-range": f"bytes {a}-{n - 1}/{n}"}, "PUT", 1800)
            if st < 500 and st != 308:
                return javob(st, b, tok, "YouTube")["id"]
            xato = f"HTTP {st}"
        except (OSError, http.client.HTTPException) as e:
            xato = type(e).__name__
    raise Noaniq(f"YouTube: aloqa uzildi ({xato})")


def yt_havola(kod, qisqa):
    return ("https://youtube.com/shorts/" if qisqa else "https://youtu.be/") + kod


def yt_kalit():
    for _ in range(24):  # GitHub kalitni odatda 1 daqiqada yasaydi, 8 daqiqagacha kutamiz
        tok = tekshir(bot("tvyt")).get("tok")
        if tok:
            return tok
        time.sleep(20)
    raise RuntimeError("YouTube kaliti kelmadi")


def oddiy(asos, fayl, olcham, asl):
    """Oddiy Reels to'g'ridan-to'g'ri yuklanadi (egasi: Cloudflare faqat probniyga). 2026-12-28: yozuvli muqova (cover_url) bilan
    Instagram 400 qaytardi, 720x1280 videolar kadr muqovasi (thumb_offset) bilan o'tdi, 1080x1920 lisi 5 marta o'tmadi.
    Shuning uchun: to'liq sifatli nusxa, keyin asl video, oxiri 720p nusxa."""
    for nom in "nusxa", "asl", "720p":
        if nom == "asl":
            nus, nus_olcham = fayl, olcham
            fayl, olcham = asl()
            if fayl == nus:
                continue
        elif nom == "720p":
            fayl = nus + ".720.mp4"
            olcham = (nus_olcham[0], *tayyor.kichik(nus, fayl))
        c = tekshir(bot("tvpost", {"id": asos["id"], "net": "ig", "davom": round(olcham[0], 1), "eni": olcham[1], "boyi": olcham[2],
                                   "muqova": asos.get("muqova", 0)}))
        try:
            kod = meta(c, fayl)
            log(f"  ig: {nom} qabul qilindi, {olcham[1]}x{olcham[2]}, {os.path.getsize(fayl) >> 20} MB")
            return kod
        except (RuntimeError, OSError, http.client.HTTPException) as ex:
            log(f"  ig ({nom}, {olcham[1]}x{olcham[2]}, {os.path.getsize(fayl) >> 20} MB): {type(ex).__name__} {ex}")
            xato = ex
    raise xato


def joyla(v, net, fayl, olcham, asl):
    asos = {"id": v["id"], "net": net}
    tok = yt_kalit() if net == "yt" else ""
    if net == "ig":
        try:
            asos["muqova"] = tayyor.muqova(fayl)
            log(f"  muqova: {asos['muqova'] // 1000}-soniya")
            import muqova  # shu yerda: rasm kutubxonasi ishlamasa ham video chiqaveradi
            rasm = fayl + ".jpg"
            muqova.yasa(fayl, asos["muqova"], v["nom"], rasm)
            with open(rasm, "rb") as f:
                tekshir(bot("tvmuqova", {"id": v["id"], "rasm": base64.b64encode(f.read()).decode()}))
            asos["rasm"] = True
        except Exception as ex:  # muqovasiz ham chiqaveradi
            log(f"  muqova yasalmadi: {type(ex).__name__} {str(ex)[:150]}")
    c = tekshir(bot("tvpost", {**asos, "davom": round(olcham[0], 1), "eni": olcham[1], "boyi": olcham[2]}))
    if net in ("ig", "frl"):
        if c.get("havola"):  # probniy Reels
            tekshir(bot("tvyuklandi", {**asos, "kod": probniy(asos, fayl)}))
            return
        if net == "ig":
            tekshir(bot("tvyuklandi", {**asos, "kod": oddiy(asos, fayl, olcham, asl)}))
            return
        uzun = "maydon" in c
        if uzun:  # javobi yo'qolsa ikkinchi marta yuklanmasin
            tekshir(bot("tvbelgi", {**asos, "boshlandi": True}))
        tekshir(bot("tvyuklandi", {**asos, "kod": meta(c, fayl), "uzun": uzun}))
        return
    tekshir(bot("tvbelgi", {**asos, "boshlandi": True}))
    url = ""
    if net == "yt":
        url = youtube(tok, fayl, v, olcham, c["vaqt"])
    else:
        tiktok.upload(http_, c["tok"], fayl, v["matn"])
    tekshir(bot("tvyuklandi", {**asos, "url": url, "vaqt": c["vaqt"]}))


def namuna_yubor(v, fayl):
    ch = "----dachalux" + uuid.uuid4().hex
    with open(fayl, "rb") as f:
        b = (f'--{ch}\r\nContent-Disposition: form-data; name="id"\r\n\r\n{v["id"]}\r\n--{ch}\r\nContent-Disposition: form-data; name="video"; '
             f'filename="namuna.mp4"\r\nContent-Type: video/mp4\r\n\r\n').encode() + f.read() + f"\r\n--{ch}--\r\n".encode()
    tekshir(bot("tvnamuna", b, f"multipart/form-data; boundary={ch}", urinish=1))


def ish(v, src):
    log(f"#{v['id']} {v['fayl']}: tayyorlanyapti ({v['rejim']})")
    xato = ""
    try:
        with tempfile.TemporaryDirectory() as td:
            tayyorlar = {}

            def nusxa(variant):
                if variant not in tayyorlar:
                    out = os.path.join(td, f"tayyor{variant}.mp4")
                    o = tayyor.tayyorla(src, out, variant)
                    log(f"  tayyor ({'nusxa' if variant else 'asl'}): {o[0]:.0f} s, {o[1]}x{o[2]}, {os.path.getsize(out) >> 20} MB")
                    tayyorlar[variant] = out, o
                return tayyorlar[variant]

            variant = int(v.get("variant") or 0)
            if v["rejim"] == "namuna":
                out, olcham = nusxa(variant)
                yengil = os.path.join(td, "namuna.mp4")
                tayyor.namuna(out, yengil, olcham[0])
                namuna_yubor(v, yengil)
                return
            for net in v["kerak"]:
                try:
                    joyla(v, net, *nusxa(variant if net == "ig" else 0), lambda: nusxa(0))  # o'zgartirilgan nusxa faqat Instagram'ga
                    log(f"  {net}: yuklandi")
                except Noaniq as ex:
                    log(f"  {net}: {ex}")  # botda "boshlandi" belgisi qoladi
                except Exception as ex:
                    log(f"  {net}: {ex}")
                    bot("tvbelgi", {"id": v["id"], "net": net, "xato": str(ex)[:300]})
    except Exception as ex:
        traceback.print_exc()
        xato = str(ex)[:300]
    bot("tvtugat", {"id": v["id"], "xato": xato})


def main():
    qulf = open(os.path.join(UY, "qulf.lock"), "w")
    try:
        fcntl.flock(qulf, fcntl.LOCK_EX | fcntl.LOCK_NB)  # bir vaqtda bitta nusxa; dastur yopilsa o'zi ochiladi
    except OSError:
        return
    if sys.platform == "darwin":  # ish tugaguncha Mac o'zi uxlab qolmasin
        subprocess.Popen(["caffeinate", "-i", "-w", str(os.getpid())])
    fayllar, yollar = royxat()
    for _ in range(BIR_YOQISHDA):
        v = tekshir(bot("tvish", {"fayllar": fayllar}, urinish=1)).get("v")
        if not v:
            break
        ish(v, yollar[v["izi"]])


if __name__ == "__main__":
    try:
        main()
    except (SystemExit, RuntimeError) as e:
        if re.search(r"\S", str(e)):
            log(e)
