"""DachaLux -> TikTok (Content Posting API, Direct Post).

Kirish kaliti botdan olinadi (?tttoken, GitHub OIDC bilan) — GitHub'da TikTok kaliti saqlanmaydi.
TikTok tekshiruvi (audit) tugamaguncha ochiq akkauntga to'g'ridan-to'g'ri joylab bo'lmaydi, shuning uchun
video TikTok ilovasiga qoralama (inbox) bo'lib boradi, admin o'zi "Joylash"ni bosadi.
Tekshiruv tugagach repo Variables'da TT_OCHIQ=1 qo'yiladi -> to'g'ridan-to'g'ri, hammaga ochiq.
"""
import json
import os
import time

API = "https://open.tiktokapis.com/v2"


def _post(http, tok, path, body):
    st, b = http(API + path, json.dumps(body).encode(),
                 {"Authorization": f"Bearer {tok}", "content-type": "application/json; charset=UTF-8"}, "POST")
    d = json.loads(b or b"{}")
    err = d.get("error") or {}
    if st != 200 or err.get("code") not in (None, "ok"):
        raise RuntimeError(f"TikTok {path} {st}: {err.get('code')} {err.get('message', '')}"[:300])
    return d.get("data") or {}


def _put(http, up, path, src):
    size, bolak, soni = src["video_size"], src["chunk_size"], src["total_chunk_count"]
    with open(path, "rb") as f:
        for i in range(soni):
            b = f.read(bolak if i < soni - 1 else -1)  # oxirgi bo'lak qoldig'i bilan birga
            a = i * bolak
            st, j = http(up, b, {"Content-Type": "video/mp4", "Content-Range": f"bytes {a}-{a + len(b) - 1}/{size}"}, "PUT", timeout=600)
            if st not in (200, 201, 206):
                raise RuntimeError(f"TikTok fayl yuklash xatosi {st}: {j[:200]!r}")


def upload(http, tok, path, caption):
    """Videoni TikTok'ga yuklaydi. Qaytaradi: (publish_id, post_id yoki None, username, yopiqmi, qoralamami)."""
    size = os.path.getsize(path)
    bolak = size if size <= 64 * 1024 * 1024 else 32 * 1024 * 1024  # bitta bo'lak 64 MB gacha, oxirgisi 128 MB gacha
    src = {"source": "FILE_UPLOAD", "video_size": size, "chunk_size": bolak, "total_chunk_count": size // bolak}
    if os.environ.get("TT_OCHIQ") != "1":
        # Tekshiruvgacha: qoralama sifatida TikTok ilovasining "Inbox"iga
        d = _post(http, tok, "/post/publish/inbox/video/init/", {"source_info": src})
        _put(http, d["upload_url"], path, src)
        return d["publish_id"], None, "", True, True
    info = _post(http, tok, "/post/publish/creator_info/query/", {})
    opts = info.get("privacy_level_options") or ["SELF_ONLY"]
    privacy = "PUBLIC_TO_EVERYONE" if "PUBLIC_TO_EVERYONE" in opts else "SELF_ONLY"
    d = _post(http, tok, "/post/publish/video/init/", {
        "post_info": {
            "title": caption[:2200],
            "privacy_level": privacy,
            "disable_comment": bool(info.get("comment_disabled")),
            "disable_duet": bool(info.get("duet_disabled")),
            "disable_stitch": bool(info.get("stitch_disabled")),
            "video_cover_timestamp_ms": 1000,
        },
        "source_info": src,
    })
    pid = d["publish_id"]
    _put(http, d["upload_url"], path, src)
    # TikTok videoni o'zi qayta ishlaydi; 5 daqiqagacha kutamiz
    post_id = None
    for _ in range(30):
        time.sleep(10)
        s = _post(http, tok, "/post/publish/status/fetch/", {"publish_id": pid})
        holat = s.get("status")
        if holat == "FAILED":
            raise RuntimeError(f"TikTok rad etdi: {s.get('fail_reason', '')}")
        if holat == "PUBLISH_COMPLETE":
            ids = s.get("publicaly_available_post_id") or []
            post_id = str(ids[0]) if ids else None
            break
    return pid, post_id, info.get("creator_username") or "", privacy != "PUBLIC_TO_EVERYONE", False
