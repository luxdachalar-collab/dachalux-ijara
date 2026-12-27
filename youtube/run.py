"""DachaLux -> YouTube Shorts: navbatdagi dachalar uchun video yasab, kanalga yuklaydi.

GitHub Actions (youtube-shorts.yml) ishga tushiradi. Kerakli maxfiy kalitlar (GitHub Secrets):
  YT_CLIENT_SECRET, YT_REFRESH_TOKEN - Google OAuth (YouTube kanaliga yuklash ruxsati)
Bot bilan aloqa GitHub OIDC token orqali (maxfiy kalit kerak emas). YT_CLIENT_ID ochiq, workflow faylida.
Kalitlar hech qachon logga chiqarilmaydi.
"""
import json
import os
import re
import sys
import tempfile
import time
import traceback
import urllib.parse
import urllib.request
import uuid

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from video import make_video, prep_music  # noqa: E402
import tiktok  # noqa: E402

BOT = "https://xmuatfimdtuhpaitnwnt.supabase.co/functions/v1/dachalux-bot"
# Har kuy qaysi soniyadan boshlansin (admin tanlagan). Ro'yxatda yo'q kuy — eng jonli joyidan.
KUY_BOSHI = {
    "Aggressive Cyberpunk (No Vocal).mp3": 19,
    "Arabic - Arabic Music.mp3": 32,
    "Christmas Carols.mp3": 32,
    "Cinematic - Cinematic Music.mp3": 0,
    "Football - Football Music.mp3": 38,
    "The Luxury - Real Estate.mp3": 23,
    "Upbeat - Upbeat Music.mp3": 89,
}


def kuy_nomi(url):
    return urllib.parse.unquote(urllib.parse.urlparse(url).path.rsplit("/", 1)[-1])


def kuy_boshi(url):
    return KUY_BOSHI.get(kuy_nomi(url))
UA = {"User-Agent": "dachalux-shorts/1.0"}


def env(k):
    v = (os.environ.get(k) or "").strip()
    if not v:
        sys.exit(f"{k} sozlanmagan (GitHub Secrets)")
    return v


def http(url, data=None, headers=None, method=None, timeout=120):
    req = urllib.request.Request(url, data=data, headers={**UA, **(headers or {})}, method=method)
    try:
        with urllib.request.urlopen(req, timeout=timeout) as r:
            return r.status, r.read()
    except urllib.error.HTTPError as e:
        return e.code, e.read()


def oidc():
    """GitHub Actions imzolagan qisqa muddatli token (bot faqat shu repozitoriyni tan oladi)."""
    url = env("ACTIONS_ID_TOKEN_REQUEST_URL") + "&audience=dachalux-bot"
    st, b = http(url, headers={"Authorization": "bearer " + env("ACTIONS_ID_TOKEN_REQUEST_TOKEN")})
    if st != 200:
        raise RuntimeError(f"OIDC token olinmadi: HTTP {st}")
    return json.loads(b)["value"]


def bot(path, body=None):
    data = json.dumps(body).encode() if body is not None else None
    h = {"x-gh-oidc": oidc()}
    if data:
        h["content-type"] = "application/json"
    st, b = http(f"{BOT}?{path}", data, h, "POST" if data else "GET")
    if st != 200:
        raise RuntimeError(f"bot {path}: HTTP {st}")
    return json.loads(b or b"{}")


def access_token():
    form = urllib.parse.urlencode({
        "client_id": env("YT_CLIENT_ID"), "client_secret": env("YT_CLIENT_SECRET"),
        "refresh_token": env("YT_REFRESH_TOKEN"), "grant_type": "refresh_token",
    }).encode()
    st, b = http("https://oauth2.googleapis.com/token", form, {"content-type": "application/x-www-form-urlencoded"})
    d = json.loads(b or b"{}")
    if st != 200 or "access_token" not in d:
        raise RuntimeError(f"Google kirish xatosi: {d.get('error', st)} {d.get('error_description', '')}")
    return d["access_token"]


def upload(tok, path, title, desc, ochilish=None):
    """ochilish: ISO vaqt (UTC). Berilsa, video yopiq turadi va YouTube uni shu vaqtda o'zi ochadi."""
    meta = {
        "snippet": {"title": title, "description": desc, "categoryId": "19",
                    "tags": ["dacha", "dacha ijarasi", "dachalux", "дача", "аренда дачи", "shorts"],
                    "defaultLanguage": "uz"},
        "status": {"privacyStatus": "public", "selfDeclaredMadeForKids": False, "embeddable": True},
    }
    if ochilish:
        meta["status"].update(privacyStatus="private", publishAt=ochilish)
    bnd = uuid.uuid4().hex
    with open(path, "rb") as f:
        vid = f.read()
    body = (f"--{bnd}\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n".encode() + json.dumps(meta).encode() +
            f"\r\n--{bnd}\r\nContent-Type: video/mp4\r\n\r\n".encode() + vid + f"\r\n--{bnd}--\r\n".encode())
    st, b = http("https://www.googleapis.com/upload/youtube/v3/videos?uploadType=multipart&part=snippet,status", body,
                 {"Authorization": f"Bearer {tok}", "content-type": f"multipart/related; boundary={bnd}"}, "POST", timeout=600)
    d = json.loads(b or b"{}")
    if st not in (200, 201) or "id" not in d:
        err = d.get("error", {})
        raise RuntimeError(f"YouTube yuklash xatosi {st}: {err.get('message', '') if isinstance(err, dict) else err}"[:300])
    return d["id"]


def reels_yukla(e, path):
    """Videoni ochiq "videolar" papkasiga shorts/<id>.mp4 qilib yuklaydi (ustiga yoziladi).
    Instagram/Facebook Reels va kengaytmadagi "FB Reels" bo'limi shu havoladan oladi."""
    r = bot("rlurl", {"id": e["id"]})
    if r.get("xato"):
        raise RuntimeError(r["xato"])
    with open(path, "rb") as f:
        st, b = http(r["url"], f.read(), {"content-type": "video/mp4", "x-upsert": "true"}, "PUT", timeout=300)
    if st not in (200, 201):
        raise RuntimeError(f"video yuklanmadi: HTTP {st} {b[:200]!r}")
    return r["path"]


def fb_reels(e, vpath):
    """Facebook "Dacha Lux Ijara" sahifasi Reels: Facebook videoni havoladan oladi, qayta ishlagach joylanadi."""
    c = bot("frlpost", {"id": e["id"], "path": vpath})
    if c.get("xato"):
        raise RuntimeError(c["xato"])
    for _ in range(60):  # 10 daqiqagacha
        time.sleep(10)
        h = bot("frlholat", {"video_id": c["video_id"]})
        if h.get("xato"):
            raise RuntimeError(h["xato"])
        if h.get("done"):
            print(f"  FB Reels: {h.get('url') or h.get('video_id')}")
            bot("yttayyor", {"id": e["id"], "platforma": "frl", "video_id": h["video_id"], "url": h.get("url", "")})
            return
    raise RuntimeError("Facebook videoni 10 daqiqada qayta ishlab bo'lmadi")


def reels(e, vpath):
    """Instagram dacha_lux Reels (faqat Reels bo'limida): Instagram qayta ishlagach joylanadi."""
    r = {"path": vpath}
    c = bot("rlpost", {"id": e["id"], "path": r["path"]})
    if c.get("xato"):
        raise RuntimeError(c["xato"])
    for _ in range(60):  # Instagram videoni 10 daqiqagacha qayta ishlaydi
        time.sleep(10)
        h = bot("rlholat", {"id": e["id"], "creation": c["creation"], "path": r["path"]})
        if h.get("xato"):
            raise RuntimeError(h["xato"])
        if h.get("done"):
            print(f"  Reels: {h.get('permalink') or h.get('media_id')}")
            bot("yttayyor", {"id": e["id"], "platforma": "rl", "media_id": h["media_id"], "permalink": h.get("permalink", "")})
            return
    raise RuntimeError("Instagram videoni 10 daqiqada qayta ishlab bo'lmadi")


def main():
    q = bot("ytnavbat&ol=1")
    items = q.get("items", [])
    musiqa = q.get("musiqa", [])
    print(f"Musiqa: {len(musiqa)} ta kuy")
    print(f"Navbatda: {len(items)}")
    if not items:
        return
    tok = access_token() if any(e.get("yt", True) for e in items) else None
    tt_tok = None
    if any(e.get("tt") for e in items):
        r = bot("tttoken")
        tt_tok = r.get("access_token")
        if not tt_tok:
            print(f"TikTok kaliti yo'q: {r.get('xato') or 'botga /tiktok deb yozib ulang'}")
    for e in items:
        print(f"Dacha #{e['id']}: {len(e['rasmlar'])} rasm")
        try:
            with tempfile.TemporaryDirectory() as td:
                files = []
                katta = 0
                for i, u in enumerate(e["rasmlar"]):
                    # avval video uchun katta (2560 px) nusxa, bo'lmasa oddiy rasm
                    st, b = http(re.sub(r"\.jpg$", "-k.jpg", u)) if u.endswith(".jpg") else (0, b"")
                    if st == 200 and b:
                        katta += 1
                    else:
                        st, b = http(u)
                    if st == 200 and b:
                        p = os.path.join(td, f"{i}.jpg")
                        open(p, "wb").write(b)
                        files.append(p)
                if not files:
                    raise RuntimeError("rasmlar yuklab olinmadi")
                print(f"  katta nusxa: {katta} ta / {len(files)}")
                out = os.path.join(td, "shorts.mp4")
                mus = None
                # har dachaga navbat bilan bitta kuy; qisqa (50 s dan kam) kuy bo'lsa keyingisi
                tartib = [musiqa[(int(e["id"]) + k) % len(musiqa)] for k in range(len(musiqa))]
                if e.get("kuy"):  # admin aniq kuy tanlagan bo'lsa — o'sha birinchi
                    tartib.sort(key=lambda u: kuy_nomi(u) != e["kuy"])
                for mu in tartib:
                    st, b = http(mu)
                    if st == 200 and b:
                        mp = os.path.join(td, "musiqa_asl")
                        open(mp, "wb").write(b)
                        mus = prep_music(mp, td, start=kuy_boshi(mu))
                        if mus:
                            break
                # 2 xil video: YouTube uchun keng (yt), Reels/TikTok/Facebook uchun o'z shabloni (reels)
                out_rl = os.path.join(td, "reels.mp4")
                if e.get("yt", True):
                    dur = make_video(e, files, out, music=mus, yt=True)
                    print(f"  YouTube video {dur:.1f}s, {os.path.getsize(out) // 1024} KB")
                # Reels varianti doim yasaladi: kengaytmadagi "FB Reels" bo'limi ham shu videoni oladi (videolar/shorts/<id>.mp4)
                dur = make_video(e, files, out_rl, music=mus, reels=True)
                print(f"  Reels video {dur:.1f}s, {os.path.getsize(out_rl) // 1024} KB")
                if e.get("yt", True):
                    try:
                        vid = upload(tok, out, e["title"], e["description"])
                        print(f"  YouTube: {vid}")
                        # Google tekshiruvi (audit) tugamaguncha API videolari yopiq turadi; tugagach YT_OCHIQ=1 (repo Variables)
                        bot("yttayyor", {"id": e["id"], "video_id": vid, "private": os.environ.get("YT_OCHIQ") != "1"})
                    except Exception as ex:
                        traceback.print_exc()
                        bot("yttayyor", {"id": e["id"], "xato": str(ex)[:300]})
                vpath = None
                try:
                    vpath = reels_yukla(e, out_rl)
                    print(f"  video saqlandi: {vpath}")
                except Exception as ex:
                    traceback.print_exc()
                    for pl in ("rl", "frl"):
                        if e.get(pl):
                            bot("yttayyor", {"id": e["id"], "platforma": pl, "xato": str(ex)[:300]})
                if vpath:
                    if e.get("rl"):
                        try:
                            reels(e, vpath)
                        except Exception as ex:
                            traceback.print_exc()
                            bot("yttayyor", {"id": e["id"], "platforma": "rl", "xato": str(ex)[:300]})
                    if e.get("frl"):
                        try:
                            fb_reels(e, vpath)
                        except Exception as ex:
                            traceback.print_exc()
                            bot("yttayyor", {"id": e["id"], "platforma": "frl", "xato": str(ex)[:300]})
                if e.get("tt") and tt_tok:
                    try:
                        pid, post_id, user, yopiq, qoralama = tiktok.upload(http, tt_tok, out_rl, e["description"])
                        print(f"  TikTok: {pid} {post_id or ''}{' (qoralama)' if qoralama else ''}")
                        bot("yttayyor", {"id": e["id"], "platforma": "tt", "publish_id": pid, "post_id": post_id,
                                         "username": user, "private": yopiq, "qoralama": qoralama,
                                         "matn": e["description"]})
                    except Exception as ex:
                        traceback.print_exc()
                        bot("yttayyor", {"id": e["id"], "platforma": "tt", "xato": str(ex)[:300]})
        except Exception as ex:
            traceback.print_exc()
            if e.get("yt", True):
                bot("yttayyor", {"id": e["id"], "xato": str(ex)[:300]})
            if e.get("tt"):
                bot("yttayyor", {"id": e["id"], "platforma": "tt", "xato": str(ex)[:300]})
            if e.get("rl"):
                bot("yttayyor", {"id": e["id"], "platforma": "rl", "xato": str(ex)[:300]})
            if e.get("frl"):
                bot("yttayyor", {"id": e["id"], "platforma": "frl", "xato": str(ex)[:300]})


if __name__ == "__main__":
    main()
