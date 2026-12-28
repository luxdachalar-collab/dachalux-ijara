"""DachaLux: egasining tayyor videosini tarmoqlarga yuklashga tayyorlaydi (mac/joylovchi.py chaqiradi).

Videoga hech qanday yozuv yoki kadr qo'shilmaydi.
variant 0 — dacha.lux, Facebook, YouTube, TikTok'ka: videoning o'zi, tasviri qayta siqilmaydi. Faqat Instagram talabidan katta fayl
(4K, 25 Mbit/s yoki 300 MB dan ortiq) 1080 ga tushiriladi, kadrlari takrorlangan video esa toza 30 kadr qilinadi.
variant 1 — dacha_lux Instagram'iga: sal boshqacha nusxa (3,5% yaqin, rangi ozgina yorqin, boshidan 0,2 soniya qirqilgan).

Kompyuterda sinash: python3 youtube/tayyor.py video.mp4 chiqish.mp4 [variant]
"""
import json
import subprocess
import sys

QIRQ = 0.2  # soniya: ko'proq bo'lsa gap boshi kesilib qolishi mumkin
YAQIN = 1.035
MAX_MB, MAX_MBIT = 290, 25  # Instagram: 300 MB, 25 Mbit/s, eni 1920 gacha, 23-60 kadr
YOZ_MBIT = 20
MAX_DAVOM = 590  # TikTok 10 daqiqagacha


def ff(*a):
    r = subprocess.run(["ffmpeg", "-nostdin", "-v", "error", "-y", *map(str, a)], capture_output=True)
    if r.returncode:
        raise RuntimeError("ffmpeg: " + r.stderr.decode(errors="replace")[-300:])


def malumot(path):
    r = subprocess.run(["ffprobe", "-v", "error", "-show_streams", "-show_format", "-of", "json", path], capture_output=True)
    d = json.loads(r.stdout or b"{}")
    v = next((s for s in d.get("streams", []) if s["codec_type"] == "video"), None)
    a = next((s for s in d.get("streams", []) if s["codec_type"] == "audio"), None)
    if not v:
        raise RuntimeError("faylda video yo'q")
    burilish = next((abs(int(x["rotation"])) for x in v.get("side_data_list", []) if "rotation" in x), 0)
    w, h = v["width"], v["height"]
    if burilish in (90, 270):
        w, h = h, w
    k, m = map(int, v["avg_frame_rate"].split("/"))
    return {"w": w, "h": h, "davom": float(d["format"]["duration"]), "mb": int(d["format"]["size"]) / 1e6,
            "mbit": float(d["format"]["bit_rate"]) / 1e6, "fps": k / m if m else 0, "kodek": v["codec_name"], "ovoz": a and a["codec_name"],
            "rang420": v.get("pix_fmt") in ("yuv420p", "yuvj420p", "yuv420p10le"),
            "hdr": v.get("color_transfer") in ("arib-std-b67", "smpte2084") and "10" in v.get("pix_fmt", "")}


def mos(m):
    """Instagram faylni shu holicha qabul qiladimi."""
    return (m["w"] <= 1920 and m["mbit"] <= MAX_MBIT and m["mb"] <= MAX_MB and 23 <= m["fps"] <= 60.01
            and m["kodek"] in ("h264", "hevc") and m["rang420"])


def takror(src, fps):
    """Montajda 30 kadrli video 60 qilib saqlansa, kadrlar ikki martadan yoziladi va Instagram'da qotib-qotib ko'rinadi
    (2026-12-28, "001. OROL 2"). Qaytaradi: kadrlarni tekislaydigan ffmpeg filtri va yangi tezlik; silliq bo'lsa ("", fps)."""
    r = subprocess.run(["ffmpeg", "-nostdin", "-v", "error", "-i", src, "-an", "-vf",
                        "scale=270:-2,format=gray,tblend=all_mode=difference,signalstats,metadata=print:key=lavfi.signalstats.YAVG:file=-",
                        "-f", "null", "-"], capture_output=True)
    return ritm([float(x.split(b"=")[1]) for x in r.stdout.splitlines() if x.startswith(b"lavfi.signalstats.YAVG=")], fps)


def ritm(farq, fps):
    """farq: ketma-ket kadrlar farqi (0 ga yaqin = takror kadr)."""
    if fps >= 46:
        # Harakatdagi kadrlarning 5 foizidan ko'pi yoki biror soniyada yarmidan ko'pi takror bo'lsa, aynan ikkiga bo'linadi:
        # silliq joylari ham bir tekis qoladi
        harakat = {i: farq[i] < 0.35 * min(farq[i - 1], farq[i + 1]) for i in range(1, len(farq) - 1) if min(farq[i - 1], farq[i + 1]) > 0.5}
        n, yomon = len(harakat), sum(harakat.values())
        if (n >= 20 and yomon > 0.05 * n) or (n >= 10 and yomon > 0.5 * n):
            return "framestep=2", fps / 2
        for a in range(0, len(farq), 30):
            oyna = [harakat[i] for i in range(a, a + round(fps)) if i in harakat]
            if len(oyna) >= 10 and sum(oyna) > 0.5 * len(oyna):
                return "framestep=2", fps / 2
        return "", fps
    for n in 5, 6:  # 24 yoki 25 kadrli video 30 qilib saqlangan: har n kadrdan bittasi takror
        jami = bor = 0
        for i in range(0, len(farq) - n + 1, n):
            q = sorted(farq[i:i + n])
            if q[-1] >= 0.5:  # tasvir qimirlamasa bilib bo'lmaydi
                jami += 1
                bor += q[0] < 0.2 * q[1]
        if jami >= 12 and bor >= 0.9 * jami and fps * (n - 1) / n >= 23:
            return f"decimate=cycle={n}", fps * (n - 1) / n
    return "", fps


def tayyorla(src, out, variant=0):
    """Qaytaradi: tayyor faylning davomi, eni, bo'yi."""
    m = malumot(src)
    tekis, m["fps"] = takror(src, m["fps"])
    # Joylashuv kabi yashirin ma'lumotlar olib tashlanadi, boshi oldinga olinadi (Instagram talabi)
    umumiy = ["-map", "0:v:0", "-map", "0:a:0?", "-map_metadata", -1, "-movflags", "+faststart"]
    if not variant and not tekis and mos(m):
        ff("-i", src, *umumiy, "-c:v", "copy", *(["-tag:v", "hvc1"] if m["kodek"] == "hevc" else []),
           *(["-c:a", "copy"] if m["ovoz"] in (None, "aac") else ["-c:a", "aac", "-b:a", "256k"]), out)
        return m["davom"], m["w"], m["h"]
    k = min(1, 1080 / min(m["w"], m["h"]), 1920 / max(m["w"], m["h"]))
    w, h = round(m["w"] * k / 2) * 2, round(m["h"] * k / 2) * 2
    f = [tekis] if tekis else []
    if not 23 <= m["fps"] <= 60.01:
        f.append(f"fps={30 if m['fps'] < 23 else 60}")
    if m["hdr"]:  # iPhone HDR -> oddiy rang (aks holda oqarib chiqadi)
        f.append("zscale=t=linear:npl=203,format=gbrpf32le,zscale=p=bt709,tonemap=mobius:desat=0,zscale=t=bt709:m=bt709:r=tv")
    z = YAQIN if variant else 1
    f.append(f"scale={round(w * z / 2) * 2}:{round(h * z / 2) * 2}:flags=lanczos")
    if variant:
        f.append(f"crop={w}:{h},eq=brightness=0.015:saturation=1.05:contrast=1.02")
    f.append("setsar=1,format=yuv420p")
    kes = QIRQ if variant else 0
    davom = m["davom"] - kes
    kbit = min(YOZ_MBIT * 1000, int((MAX_MB - 10) * 8000 / davom) - 260)
    ff(*(["-ss", kes] if kes else []), "-i", src, *umumiy, "-vf", ",".join(f), "-c:v", "libx264", "-preset", "slow", "-crf", 17,
       "-maxrate", f"{kbit}k", "-bufsize", f"{kbit}k", "-profile:v", "high", "-flags", "+cgop", "-c:a", "aac", "-b:a", "256k", "-ac", 2, out)
    return davom, w, h


def muqova(video):
    """Muqova uchun eng chiroyli kadr vaqti (millisoniya): rangdor, yorug', tiniq, pastida basseyn suvi bor kadr."""
    w, h = 54, 96
    r = subprocess.run(["ffmpeg", "-nostdin", "-v", "error", "-i", video, "-an", "-vf",
                        f"fps=1,scale={w}:{h}:force_original_aspect_ratio=increase,crop={w}:{h}", "-f", "rawvideo", "-pix_fmt", "rgb24", "-"],
                       capture_output=True)
    n = w * h * 3
    kadrlar = [r.stdout[i:i + n] for i in range(0, len(r.stdout) - n + 1, n)]
    # Oxirgi kadr ko'pincha qorayib ketadi; kadr i soniyaning o'rtasidan emas, boshidan olinadi
    ballar = [kadr_bali(k, w, h) for k in kadrlar[:-1] or kadrlar]
    return ballar.index(max(ballar)) * 1000 if ballar else 0


def kadr_bali(k, w, h):
    R, G, B = k[0::3], k[1::3], k[2::3]
    n = w * h
    yor = [(a + b + c) / 3 for a, b, c in zip(R, G, B)]
    orta = sum(yor) / n
    rang = sum(max(a, b, c) - min(a, b, c) for a, b, c in zip(R, G, B)) / n
    tiniq = sum(abs(yor[i] - yor[i - 1]) for i in range(1, n) if i % w) / n
    suv = [b > a + 30 and g > a + 10 and b > 70 for a, g, b in zip(R, G, B)]
    past, tepa = sum(suv[n // 2:]) / (n / 2), sum(suv[:n // 2]) / (n / 2)
    qora = sum(y < 18 for y in yor) / n
    ball = min(rang, 90) / 90 + min(tiniq, 14) / 14 + 2.5 * min(past, 0.5) * (1 if tepa < 0.6 else 0.3)
    return ball * (1 if 60 < orta < 200 else 0.6) * (1 - 0.7 * min(qora, 0.6))


def namuna(src, out, davom):
    """Telegram uchun yengil nusxa (17 MB gacha)."""
    kbit = min(2500, int(17 * 8192 / davom) - 100)
    ff("-i", src, "-vf", "scale='if(gt(iw,ih),1280,720)':-2,format=yuv420p", "-c:v", "libx264", "-preset", "fast", "-crf", 26, "-maxrate", f"{kbit}k",
       "-bufsize", f"{kbit}k", "-c:a", "aac", "-b:a", "96k", "-movflags", "+faststart", out)


if __name__ == "__main__":
    print(tayyorla(sys.argv[1], sys.argv[2], int((sys.argv[3:] or [0])[0])))
