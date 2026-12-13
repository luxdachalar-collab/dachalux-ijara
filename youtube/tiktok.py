"""DachaLux -> TikTok (Content Posting API, Direct Post).

Kirish kaliti botdan olinadi (?tttoken, GitHub OIDC bilan) — GitHub'da TikTok kaliti saqlanmaydi.
TikTok tekshiruvi (audit) tugamaguncha video faqat egasiga ko'rinadi (SELF_ONLY).
Tekshiruv tugagach repo Variables'da TT_OCHIQ=1 qo'yiladi -> hammaga ochiq.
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


def upload(http, tok, path, caption):
    """Videoni TikTok'ga yuklaydi. Qaytaradi: (publish_id, post_id yoki None, username, yopiqmi)."""
    info = _post(http, tok, "/post/publish/creator_info/query/", {})
    opts = info.get("privacy_level_options") or ["SELF_ONLY"]
    ochiq = os.environ.get("TT_OCHIQ") == "1" and "PUBLIC_TO_EVERYONE" in opts
    privacy = "PUBLIC_TO_EVERYONE" if ochiq else "SELF_ONLY"
    size = os.path.getsize(path)
    # 64 MB gacha bitta bo'lak (bizning video ~20 MB)
    if size > 64 * 1024 * 1024:
        raise RuntimeError(f"video juda katta: {size // 1048576} MB")
    d = _post(http, tok, "/post/publish/video/init/", {
        "post_info": {
            "title": caption[:2200],
            "privacy_level": privacy,
            "disable_comment": bool(info.get("comment_disabled")),
            "disable_duet": bool(info.get("duet_disabled")),
            "disable_stitch": bool(info.get("stitch_disabled")),
            "video_cover_timestamp_ms": 1000,
        },
        "source_info": {"source": "FILE_UPLOAD", "video_size": size, "chunk_size": size, "total_chunk_count": 1},
    })
    pid, up = d["publish_id"], d["upload_url"]
    with open(path, "rb") as f:
        st, b = http(up, f.read(), {"Content-Type": "video/mp4", "Content-Range": f"bytes 0-{size - 1}/{size}"}, "PUT", timeout=600)
    if st not in (200, 201):
        raise RuntimeError(f"TikTok fayl yuklash xatosi {st}: {b[:200]!r}")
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
    return pid, post_id, info.get("creator_username") or "", privacy != "PUBLIC_TO_EVERYONE"
