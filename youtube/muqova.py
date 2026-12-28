"""DachaLux: Instagram Reels muqovasi. Videodan tanlangan kadr ustiga dacha nomi yoziladi (videoning o'ziga hech narsa yozilmaydi).

Kompyuterda sinash: python3 youtube/muqova.py video.mp4 muqova.jpg "Dacha Climber"
"""
import os
import subprocess
import sys

from PIL import Image, ImageDraw, ImageFilter, ImageFont

BU = os.path.dirname(os.path.abspath(__file__))
SHRIFT = next((p for p in (os.path.join(BU, "Montserrat.ttf"), os.path.join(BU, "..", "dachalux-yordamchi", "Montserrat.ttf")) if os.path.exists(p)), "")
W, H = 1080, 1920
OLTIN, OQ = (244, 205, 120), (255, 255, 255)


def shrift(olcham, qalin="ExtraBold"):
    f = ImageFont.truetype(SHRIFT, olcham)
    f.set_variation_by_name(qalin)
    return f


def sigdir(d, matn, olcham, eni):
    while olcham > 50 and d.textlength(matn, font=shrift(olcham)) > eni:
        olcham -= 4
    return shrift(olcham)


def yasa(video, ms, nom, out):
    """Yozuvlar 240-1680 oralig'ida: profildagi 3:4 ko'rinishda kesilmaydi."""
    kadr = out + ".png"
    r = subprocess.run(["ffmpeg", "-nostdin", "-v", "error", "-y", "-ss", str(ms / 1000), "-i", video, "-frames:v", "1", "-vf",
                        f"scale={W}:{H}:force_original_aspect_ratio=increase:flags=lanczos,crop={W}:{H}", kadr], capture_output=True)
    if r.returncode or not os.path.exists(kadr):
        raise RuntimeError("muqova kadri olinmadi")
    with Image.open(kadr) as k:
        im = k.convert("RGB")
    os.remove(kadr)
    parda = Image.new("L", (1, H))
    parda.putdata([int(190 * min(1, max(0, (y - 850) / 650))) for y in range(H)])
    im.paste((8, 12, 18), (0, 0), parda.resize((W, H)))
    d = ImageDraw.Draw(im)
    tepa, asosiy = ("DACHA", nom[6:]) if nom.lower().startswith("dacha ") else ("", nom)
    asosiy = asosiy.upper()
    f = sigdir(d, asosiy, 190, 940)
    yozuv = [(1365, asosiy, f, OLTIN), (1530, "KUNLIK IJARAGA", shrift(62, "Bold"), OQ)]
    if tepa:
        yozuv.append((int(1303 - f.size * 0.36), tepa, shrift(70, "Bold"), OQ))
    soya = Image.new("L", (W, H))
    sd = ImageDraw.Draw(soya)
    for y, t, sh, _ in yozuv:
        sd.text((W / 2, y + 5), t, font=sh, fill=210, anchor="mm")
    im.paste((0, 0, 0), (0, 0), soya.resize((W // 4, H // 4)).filter(ImageFilter.GaussianBlur(4)).resize((W, H)))
    for y, t, sh, rang in yozuv:
        d.text((W / 2, y), t, font=sh, fill=rang, anchor="mm")
    d.rounded_rectangle((W / 2 - 90, 1455, W / 2 + 90, 1461), 3, fill=OLTIN)
    im.save(out, quality=88)


if __name__ == "__main__":
    import tayyor
    yasa(sys.argv[1], tayyor.muqova(sys.argv[1]), sys.argv[3], sys.argv[2])
