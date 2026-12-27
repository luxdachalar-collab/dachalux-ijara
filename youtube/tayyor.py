"""DachaLux: egasining tayyor videolarini (Mac'dagi REKLAMA papkasi) qayta montaj qilib joylaydi.

GitHub Actions (tayyor-video.yml) ishga tushiradi, navbat botda (?tvnavbat).
Montaj: boshiga videoning o'zidan eng chiroyli 2 soniya + dacha nomi, keyin videoning o'zi to'liq (ovozi va
subtitrlari joyida: ko'p videoda odam gapiradi, shuning uchun kadrlar tartibi almashtirilmaydi), oxirida aloqa kadri.
Bitta video ikki Instagram'ga har xil montaj bilan tushadi: variant 1 da bosh kadr va yozuvlar boshqacha.
Qaysi tarmoqqa va probniymi — bot hal qiladi. TikTok: qoralama.

Kompyuterda sinash: python3 youtube/tayyor.py --sinov video.mp4 chiqish.mp4 "Climber" [variant]
"""
import json
import os
import re
import subprocess
import sys
import tempfile
import time
import traceback

import numpy as np
from PIL import Image, ImageDraw, ImageFilter, ImageOps

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from video import FPS, GOLD, H, LOGO, W, font  # noqa: E402

TIZER, OXIR = 2.0, 2.5  # bosh kadr va aloqa kadri, soniya
MAX_MB = 62  # TikTok bitta bo'lakda 64 MB gacha oladi
ZAXIRA_MB = 44  # zaxira yo'l: Supabase bitta faylga 50 MB gacha ruxsat beradi
MAX_DAVOM = 215  # undan uzuni sifatli sig'maydi
SHORTS = 179.8  # YouTube Shorts 3 daqiqagacha
SW, SH = 90, 160  # tahlil uchun kichik kadr


def ff(*a):
    r = subprocess.run(["ffmpeg", "-v", "error", "-y", *map(str, a)], capture_output=True)
    if r.returncode:
        raise RuntimeError("ffmpeg: " + r.stderr.decode(errors="replace")[-300:])
    return r.stdout


def malumot(path):
    r = subprocess.run(["ffprobe", "-v", "error", "-show_streams", "-show_format", "-of", "json", path], capture_output=True)
    d = json.loads(r.stdout or b"{}")
    v = next((s for s in d.get("streams", []) if s["codec_type"] == "video"), None)
    if not v:
        raise RuntimeError("faylda video yo'q")
    burilish = next((abs(int(x["rotation"])) for x in v.get("side_data_list", []) if "rotation" in x), 0)
    w, h = v["width"], v["height"]
    if burilish in (90, 270):
        w, h = h, w
    return {"w": w, "h": h, "davom": float(d["format"]["duration"]),
            "ovoz": any(s["codec_type"] == "audio" for s in d["streams"]),
            "hdr": v.get("color_transfer") in ("arib-std-b67", "smpte2084") and "10" in v.get("pix_fmt", "")}


def hoshiya(path, m):
    """Yotiq videoga qo'shib yozilgan qora hoshiyani topadi: crop=... (bo'lmasa bo'sh)."""
    r = subprocess.run(["ffmpeg", "-hide_banner", "-ss", str(m["davom"] * 0.3), "-t", "15", "-i", path, "-vf",
                        "fps=2,cropdetect=limit=20:round=2:reset=0", "-f", "null", "-"], capture_output=True)
    topildi = re.findall(r"crop=(\d+):(\d+):(\d+):(\d+)", r.stderr.decode(errors="replace"))
    if not topildi:
        return ""
    w, h, x, y = map(int, topildi[-1])
    if w < m["w"] * 0.5 or h < m["h"] * 0.5 or (w > m["w"] * 0.97 and h > m["h"] * 0.97):
        return ""
    return f"crop={w}:{h}:{x}:{y},"


def tizer_joyi(path, davom, variant=0):
    """Eng chiroyli, kesilmagan bo'lak boshini va uzunligini topadi: yorug', rangli, basseynli kadrlar ustun.
    variant 1 — ikkinchi eng yaxshisi (birinchisidan kamida 3 soniya uzoqda)."""
    fps = 4
    raw = ff("-i", path, "-vf", f"fps={fps},scale={SW}:{SH}:flags=area,format=rgb24", "-f", "rawvideo", "-")
    k = np.frombuffer(raw, np.uint8).reshape(-1, SH, SW, 3).astype(np.int16)
    mx, mn = k.max(3), k.min(3)
    yorug = mx.mean((1, 2)) / 255
    rang = ((mx - mn) / np.maximum(mx, 1)).mean((1, 2))
    suv = ((k[..., 2] > 110) & (k[..., 2] - k[..., 0] > 50) & (k[..., 1] - k[..., 0] > 25))[:, SH // 2:].mean((1, 2))  # ko'k suv: pastki yarmi (tepasi osmon)
    kontrast = mx.std((1, 2)) / 128
    ball = 0.8 * np.minimum(yorug, 0.6) + 0.5 * rang + 1.6 * np.minimum(suv, 0.5) + 0.5 * kontrast - 2.0 * (yorug < 0.15)
    farq = np.abs(np.diff(k, axis=0)).mean((1, 2, 3))
    atrof = np.array([np.median(farq[max(0, i - 3):i + 4]) for i in range(len(farq))])
    kesim = (farq > 25) & (farq > 2.2 * atrof)  # atrofidan keskin katta sakrash = kadr almashgan (kamera qimirlashi emas)
    for uzun in (TIZER, 1.5, 1.0):
        n = int(uzun * fps)
        joylar = sorted(((ball[i:i + n + 1].mean(), i) for i in range(int(len(k) * 0.2), int(len(k) * 0.88) - n)
                         if not kesim[i:i + n].any()), reverse=True)
        if joylar:
            i = joylar[0][1]
            if variant:
                i = next((x for _, x in joylar if abs(x - i) >= 3 * fps), i)
            return i / fps + 0.1, uzun - 0.15  # chekkadagi kesimga tegib ketmaslik uchun ozgina ichkaridan
    return davom * 0.4, 1.0


def matn_markaz(d, y, matn, f, rang):
    d.text((W / 2, y), matn, font=f, fill=rang, anchor="mm")


def sigdir(matn, sz, kenglik, w="ExtraBold"):
    while sz > 40 and font(sz, w).getlength(matn) > kenglik:
        sz -= 4
    return font(sz, w)


def nom_qatlami(nomi, out, variant=0):
    """Bosh kadr ustidagi yozuv: DACHA + nomi (Instagram va TikTok tugmalari tegmaydigan joyda)."""
    f = sigdir(nomi.upper(), 128, W - 200)
    kichik = font(46, "Bold")
    yozuv = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    d = ImageDraw.Draw(yozuv)
    if variant:  # pastroqda, nomi oltin rangda
        matn_markaz(d, 1180, nomi.upper(), f, GOLD + (255,))
        matn_markaz(d, 1285, "dacha ijarasi", kichik, (255, 255, 255, 255))
    else:
        matn_markaz(d, 430, "D A C H A", kichik, GOLD + (255,))
        matn_markaz(d, 530, nomi.upper(), f, (255, 255, 255, 255))
        d.rounded_rectangle((W / 2 - 60, 618, W / 2 + 60, 624), 3, fill=GOLD + (255,))
    soya = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    soya.putalpha(yozuv.getchannel("A").filter(ImageFilter.GaussianBlur(14)).point(lambda a: min(230, a * 2)))
    Image.alpha_composite(soya, yozuv).save(out)


def oxirgi_kadr(fon, nom, telefon, out):
    """Yakun: xiralashgan kadr ustida logo, nom, telefon va bot."""
    im = ImageOps.fit(Image.open(fon).convert("RGB"), (W // 4, H // 4)).filter(ImageFilter.GaussianBlur(10))
    im = Image.blend(im, Image.new("RGB", im.size), 0.55).resize((W, H), Image.BICUBIC)
    logo = Image.open(LOGO).convert("RGBA")
    logo.thumbnail((300, 300))
    im.paste(logo, ((W - logo.width) // 2, 520), logo)
    d = ImageDraw.Draw(im)
    matn_markaz(d, 920, nom, sigdir(nom, 84, W - 160), (255, 255, 255))
    d.rounded_rectangle((130, 1010, W - 130, 1150), 70, fill=GOLD)
    matn_markaz(d, 1080, telefon, sigdir(telefon, 70, W - 340), (20, 20, 20))
    matn_markaz(d, 1230, "@dachalux_uz_bot", font(50, "SemiBold"), (255, 255, 255))
    im.save(out)


def montaj(src, out, nomi, telefon, td, variant=0, toliq=""):
    m = malumot(src)
    if m["davom"] + TIZER + OXIR > MAX_DAVOM:
        raise RuntimeError(f"video juda uzun: {m['davom']:.0f} soniya ({MAX_DAVOM - 5} gacha bo'lishi kerak)")
    # Faqat bosh va oxirgi kadr tufayli 3 daqiqadan oshib ketadigan video: bosh kadr qo'shilmaydi (nom videoning
    # boshiga yoziladi), aloqa kadri qisqaradi. Videoning o'zi qirqilmaydi.
    zich = m["davom"] <= SHORTS - 1 < m["davom"] + TIZER + OXIR - 1
    oxir = min(OXIR, SHORTS - m["davom"]) if zich else OXIR
    t0, tl = tizer_joyi(src, m["davom"], variant)
    nom_png, ox_jpg, ox_png = (os.path.join(td, x) for x in ("nom.png", "ox.jpg", "ox.png"))
    nom_qatlami(nomi, nom_png, variant)
    ff("-ss", f"{t0 + tl / 2:.2f}", "-i", src, "-frames:v", 1, "-q:v", 3, ox_jpg)
    oxirgi_kadr(ox_jpg, toliq or "Dacha " + nomi, telefon, ox_png)

    rang = ""
    if m["hdr"]:  # iPhone HDR -> oddiy rang (aks holda oqarib chiqadi)
        rang = "zscale=t=linear:npl=203,format=gbrpf32le,zscale=p=bt709,tonemap=mobius:desat=0,zscale=t=bt709:m=bt709:r=tv,"
    if m["w"] / m["h"] <= 0.65:
        joy = f"scale={W}:{H}:force_original_aspect_ratio=increase:flags=lanczos,crop={W}:{H}"
    else:  # yotiq yoki 3:4 video: xira fon ustida to'liq ko'rinadi
        joy = hoshiya(src, m) + (f"split[a@][b@];[a@]scale={W // 4}:{H // 4}:force_original_aspect_ratio=increase,crop={W // 4}:{H // 4},"
               f"gblur=sigma=9,eq=brightness=-0.12,scale={W}:{H}[bg@];[b@]scale={W}:-2:flags=lanczos[fg@];[bg@][fg@]overlay=0:(H-h)/2")
    vf = lambda k: f"fps={FPS},{rang}{joy.replace('@', k)},setsar=1,format=yuv420p,settb=AVTB"  # noqa: E731
    af = "aresample=48000,aformat=sample_fmts=fltp:channel_layouts=stereo"
    dav = m["davom"]
    jami = (0 if zich else tl) + dav + oxir
    kir = ["-ss", f"{t0:.3f}", "-t", f"{tl:.3f}", "-i", src, "-i", src, "-loop", 1, "-t", oxir, "-r", FPS, "-i", ox_png,
           "-loop", 1, "-t", f"{tl:.3f}", "-r", FPS, "-i", nom_png]
    nom = f"[3:v]format=rgba,fade=in:d=0.25:alpha=1[nom]"
    if zich:
        g = [nom, f"[1:v]{vf('m')}[mv]", "[mv][nom]overlay=0:0:eof_action=pass,format=yuv420p,settb=AVTB[v1]"]
    else:
        g = [f"[0:v]{vf('t')}[tv]", nom, "[tv][nom]overlay=0:0:shortest=1,format=yuv420p,settb=AVTB[v0]", f"[1:v]{vf('m')}[v1]"]
    g += [f"[2:v]fps={FPS},setsar=1,format=yuv420p,fade=in:d=0.3,settb=AVTB[v2]"]
    if m["ovoz"]:
        if not zich:
            g += [f"[0:a]{af},volume=0.6,afade=in:d=0.15,afade=out:st={tl - 0.2:.2f}:d=0.2,apad,atrim=0:{tl:.3f}[a0]"]
        g += [f"[1:a]{af},apad,atrim=0:{dav:.3f},afade=out:st={max(0, dav - 0.4):.2f}:d=0.4[a1]"]
    else:
        g += [] if zich else [f"anullsrc=r=48000:cl=stereo,atrim=0:{tl:.3f}[a0]"]
        g += [f"anullsrc=r=48000:cl=stereo,atrim=0:{dav:.3f}[a1]"]
    g += [f"anullsrc=r=48000:cl=stereo,atrim=0:{oxir:.3f}[a2]",
          "[v1][a1][v2][a2]concat=n=2:v=1:a=1[v][a]" if zich else "[v0][a0][v1][a1][v2][a2]concat=n=3:v=1:a=1[v][a]"]
    kbit = min(12000, int(MAX_MB * 8192 / jami) - 200)
    ff(*kir, "-map_metadata", -1, "-filter_complex", ";".join(g), "-map", "[v]", "-map", "[a]", "-c:v", "libx264", "-preset", "medium", "-crf", 19,
       "-maxrate", f"{kbit}k", "-bufsize", f"{kbit}k", "-profile:v", "high", "-pix_fmt", "yuv420p", "-color_primaries", "bt709",
       "-color_trc", "bt709", "-colorspace", "bt709", "-g", FPS * 2, "-c:a", "aac", "-b:a", "160k", "-movflags", "+faststart", out)
    return jami


def namuna(src, out, davom):
    """Telegram uchun yengil nusxa (bot havoladan 20 MB gacha yubora oladi)."""
    kbit = min(2500, int(17 * 8192 / davom) - 100)
    ff("-i", src, "-vf", "scale=720:1280", "-c:v", "libx264", "-preset", "fast", "-crf", 26, "-maxrate", f"{kbit}k",
       "-bufsize", f"{kbit}k", "-c:a", "aac", "-b:a", "96k", "-movflags", "+faststart", out)


def yubor(run, c, fayl, matn=""):
    """Videoni Meta'ga bevosita yuboradi (oraliq serversiz). Kalit jurnalda ko'rinmaydi."""
    print(f"::add-mask::{c['tok']}", flush=True)
    with open(fayl, "rb") as f:
        b = f.read()
    if c.get("uzun"):  # Facebook oddiy video
        ch = "----dachalux" + os.urandom(12).hex()
        qism = "".join(f'--{ch}\r\nContent-Disposition: form-data; name="{k}"\r\n\r\n{x}\r\n' for k, x in (("access_token", c["tok"]), ("description", matn)))
        b = (qism + f'--{ch}\r\nContent-Disposition: form-data; name="source"; filename="video.mp4"\r\nContent-Type: video/mp4\r\n\r\n').encode() + b + f"\r\n--{ch}--\r\n".encode()
        st, j = run.http(c["manzil"], b, {"content-type": f"multipart/form-data; boundary={ch}"}, "POST", timeout=600)
    else:
        st, j = run.http(c["manzil"], b, {"Authorization": "OAuth " + c["tok"], "offset": "0", "file_size": str(len(b)),
                                          "content-type": "application/octet-stream"}, "POST", timeout=600)
    try:
        d = json.loads(j or b"{}")
    except ValueError:
        d = {}
    if st != 200 or not (d.get("id") if c.get("uzun") else d.get("success")):
        sabab = (d.get("debug_info") or d.get("error") or {}).get("message") or f"HTTP {st}"
        raise RuntimeError("video yuborilmadi: " + str(sabab).replace(c["tok"], "***")[:200])
    return str(d.get("id") or c.get("kod"))


def zaxiraga(run, v, fayl):
    """Zaxira yo'l: video Supabase'ga qo'yiladi, Meta uni havoladan oladi."""
    if os.path.getsize(fayl) > (ZAXIRA_MB + 4) * 1048576:
        kichik = fayl + ".z.mp4"
        kbit = int(ZAXIRA_MB * 8192 / malumot(fayl)["davom"]) - 200
        ff("-i", fayl, "-c:v", "libx264", "-preset", "medium", "-crf", 19, "-maxrate", f"{kbit}k", "-bufsize", f"{kbit}k", "-c:a", "copy",
           "-movflags", "+faststart", kichik)
        fayl = kichik
    with open(fayl, "rb") as f:
        st, _ = run.http(v["yuklash"], f.read(), {"content-type": "video/mp4", "x-upsert": "true"}, "PUT", timeout=300)
    if st not in (200, 201):
        raise RuntimeError(f"video saqlanmadi: HTTP {st}")


def metaga(run, v, net, fayl, davom):
    """Video kodini qaytaradi. Bevosita yuborib bo'lmasa (hali hech narsa e'lon qilinmagan) — zaxira yo'l."""
    so = {"id": v["id"], "net": net, "davom": round(davom, 1)}
    c = run.bot("tvpost", {**so, "bevosita": True})
    try:
        if c.get("xato"):
            raise RuntimeError(c["xato"])
        if c.get("uzun"):  # yuborilishi bilan e'lon qilinadi: javob yo'qolsa ikkinchi marta yuborilmaydi
            run.bot("tvbelgi", {"id": v["id"], "net": net, "boshlandi": True})
            return yubor(run, c, fayl, c["matn"])
        yubor(run, c, fayl)
    except Exception as ex:
        if c.get("uzun"):
            raise
        print(f"  {net}: bevosita bo'lmadi ({ex}), zaxira yo'l")
        if not v.get("zaxirada"):
            zaxiraga(run, v, fayl)
            v["zaxirada"] = True
        c = run.bot("tvpost", so)
        if c.get("xato"):
            raise RuntimeError(c["xato"])
        return c["kod"]
    if net == "frl":
        y = run.bot("tvyakun", {"id": v["id"], "net": net, "kod": c["kod"]})
        if y.get("xato"):
            raise RuntimeError(y["xato"])
    return c["kod"]


def joyla(run, v, net, fayl, davom):
    """Bitta tarmoqqa joylaydi, (havola, ochilish vaqti) qaytaradi. Boshlashdan oldin belgi qo'yiladi: javob yo'qolsa, ikkinchi marta chiqib ketmaydi."""
    if net in ("ig", "frl"):
        kod = metaga(run, v, net, fayl, davom)
        for _ in range(60):  # 10 daqiqagacha
            time.sleep(10)
            h = run.bot("tvholat", {"id": v["id"], "net": net, "kod": kod})
            if h.get("xato"):
                raise RuntimeError(h["xato"])
            if h.get("done"):
                return None  # botning o'zi belgilab qo'ydi
        raise RuntimeError("10 daqiqada qayta ishlab bo'lmadi")
    j = run.bot("tvvaqt", {"id": v["id"], "net": net})  # YouTube va TikTok'ning o'z jadvali bor
    vaqt = int(j.get("vaqt") or 0)
    if j.get("xato") or not vaqt:
        raise RuntimeError(j.get("xato") or "vaqt topilmadi")
    if net == "yt":
        tok = run.access_token()
        iso = time.strftime("%Y-%m-%dT%H:%M:%SZ", time.gmtime(vaqt / 1000))
        run.bot("tvbelgi", {"id": v["id"], "net": net, "boshlandi": True})
        if davom > 180:  # 3 daqiqadan uzuni Shorts emas, oddiy video bo'ladi
            return "https://youtu.be/" + run.upload(tok, fayl, v["title"].replace(" #shorts", ""), v["matn"], iso), vaqt
        return "https://youtube.com/shorts/" + run.upload(tok, fayl, v["title"], v["matn"], iso), vaqt
    r = run.bot("tttoken")
    if not r.get("access_token"):
        raise RuntimeError(r.get("xato") or "TikTok ulanmagan (/tiktok)")
    run.bot("tvbelgi", {"id": v["id"], "net": net, "boshlandi": True})
    run.tiktok.upload(run.http, r["access_token"], fayl, v["matn"])
    return "", vaqt


def main():
    import run  # bot, YouTube va TikTok bilan aloqa — youtube-shorts bilan umumiy

    with tempfile.TemporaryDirectory() as td:
        # Avval hammasi montaj qilinadi, keyin vaqti kelganda joylanadi: ikki akkaunt bir vaqtda chiqsa ham kechikmaydi
        tayyor = []
        for i in range(3):
            r = run.bot("tvnavbat&ol=1")
            if r.get("xato"):
                print(r["xato"])
                break
            if not r.get("v"):
                break
            papka = os.path.join(td, str(i))
            os.mkdir(papka)
            t = tayyorla(run, r["v"], papka)
            if t:
                tayyor.append(t)
        for v, out, dav in sorted(tayyor, key=lambda t: t[0].get("vaqt") or 0):
            kut = min((v.get("vaqt") or 0) / 1000 - time.time(), 1800)
            if kut > 0:
                print(f"  {v['nomi']}: {kut / 60:.0f} daqiqa kutiladi")
                time.sleep(kut)
            tarqat(run, v, out, dav)


def tayyorla(run, v, td):
    """Montaj qiladi. Namuna bo'lsa yoki xato chiqsa None qaytaradi."""
    print(f"Video #{v['id']}: {v['nomi']} ({v['rejim']})")
    xato = ""
    try:
        src, out = os.path.join(td, "asl.mp4"), os.path.join(td, "tayyor.mp4")
        st, b = run.http(v["video"], timeout=300)
        if st != 200 or not b:
            raise RuntimeError(f"video yuklab olinmadi: HTTP {st}")
        with open(src, "wb") as f:
            f.write(b)
        dav = montaj(src, out, v["nomi"], v["telefon"], td, int(v.get("variant") or 0), v.get("toliq") or "")
        if v["rejim"] == "namuna":
            yengil = os.path.join(td, "namuna.mp4")
            namuna(out, yengil, dav)
            out = yengil
        print(f"  montaj: {dav:.1f}s, {os.path.getsize(out) // 1024} KB")
        if v["rejim"] != "namuna":
            return v, out, dav
        zaxiraga(run, v, out)  # namunani Telegram havoladan oladi
        n = run.bot("tvnamuna", {"id": v["id"]})
        if n.get("xato"):
            raise RuntimeError(n["xato"])
        return None
    except Exception as ex:
        traceback.print_exc()
        xato = str(ex)[:300]
    run.bot("tvtugat", {"id": v["id"], "xato": xato})
    return None


def tarqat(run, v, out, dav):
    for net in v["kerak"]:
        try:
            j = joyla(run, v, net, out, dav)
            if j is not None:
                run.bot("tvbelgi", {"id": v["id"], "net": net, "ok": True, "url": j[0], "vaqt": j[1]})
            print(f"  {net}: tayyor")
        except Exception as ex:
            traceback.print_exc()
            run.bot("tvbelgi", {"id": v["id"], "net": net, "xato": str(ex)[:300]})
    run.bot("tvtugat", {"id": v["id"], "xato": ""})


if __name__ == "__main__":
    if len(sys.argv) >= 5 and sys.argv[1] == "--sinov":
        with tempfile.TemporaryDirectory() as t:
            print(f"{montaj(sys.argv[2], sys.argv[3], sys.argv[4], '+998 99 777-02-22', t, int((sys.argv[5:] or [0])[0])):.1f} s")
    else:
        main()
