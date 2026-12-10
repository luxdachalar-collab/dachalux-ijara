"""DachaLux -> YouTube Shorts: navbatdagi dachalar uchun video yasab, kanalga yuklaydi.

GitHub Actions (youtube-shorts.yml) ishga tushiradi. Kerakli maxfiy kalitlar (GitHub Secrets):
  YT_KEY            - bot bilan umumiy kalit (bot_sozlamalar.yt_key bilan bir xil)
  YT_CLIENT_ID, YT_CLIENT_SECRET, YT_REFRESH_TOKEN - Google OAuth (YouTube kanaliga yuklash ruxsati)
Kalitlar hech qachon logga chiqarilmaydi.
"""
import json
import os
import sys
import tempfile
import time
import traceback
import urllib.parse
import urllib.request
import uuid

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from video import make_video  # noqa: E402

BOT = "https://xmuatfimdtuhpaitnwnt.supabase.co/functions/v1/dachalux-bot"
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


def bot(path, body=None):
    key = env("YT_KEY")
    data = json.dumps(body).encode() if body is not None else None
    h = {"x-yt-key": key}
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


def upload(tok, path, title, desc):
    meta = {
        "snippet": {"title": title, "description": desc, "categoryId": "19",
                    "tags": ["dacha", "dacha ijarasi", "dachalux", "дача", "аренда дачи", "shorts"],
                    "defaultLanguage": "uz"},
        "status": {"privacyStatus": "public", "selfDeclaredMadeForKids": False, "embeddable": True},
    }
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


def privacy(tok, vid):
    time.sleep(8)
    st, b = http(f"https://www.googleapis.com/youtube/v3/videos?part=status&id={vid}", headers={"Authorization": f"Bearer {tok}"})
    try:
        return json.loads(b)["items"][0]["status"]["privacyStatus"]
    except Exception:
        return None


def main():
    items = bot("ytnavbat").get("items", [])
    print(f"Navbatda: {len(items)}")
    if not items:
        return
    tok = access_token()
    for e in items:
        print(f"Dacha #{e['id']}: {len(e['rasmlar'])} rasm")
        try:
            with tempfile.TemporaryDirectory() as td:
                files = []
                for i, u in enumerate(e["rasmlar"]):
                    st, b = http(u)
                    if st == 200 and b:
                        p = os.path.join(td, f"{i}.jpg")
                        open(p, "wb").write(b)
                        files.append(p)
                if not files:
                    raise RuntimeError("rasmlar yuklab olinmadi")
                out = os.path.join(td, "shorts.mp4")
                dur = make_video(e, files, out)
                print(f"  video {dur:.1f}s, {os.path.getsize(out) // 1024} KB")
                vid = upload(tok, out, e["title"], e["description"])
                pv = privacy(tok, vid)
                print(f"  yuklandi: {vid} ({pv})")
                bot("yttayyor", {"id": e["id"], "video_id": vid, "private": pv != "public"})
        except Exception as ex:
            traceback.print_exc()
            bot("yttayyor", {"id": e["id"], "xato": str(ex)[:300]})


if __name__ == "__main__":
    main()
