"""DachaLux: dacha rasmlaridan tik YouTube Shorts video (1080x1920) yasaydi.

Foydalanish (run.py chaqiradi): make_video(dacha, rasm_fayllari, chiqish.mp4)
Tuzilishi: 1-rasm + dacha nomi va sig'imi -> qolgan rasmlar (sekin yaqinlashadi, yumshoq almashadi,
pastida sharoitlar) -> oxirida logo va oltin tugmada telefon raqami. Musiqa yo'q (jim audio yo'li).
"""
import math
import os
import subprocess

from PIL import Image, ImageDraw, ImageEnhance, ImageFilter, ImageFont, ImageOps

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
FONT = os.path.join(ROOT, "dachalux-yordamchi", "Montserrat.ttf")
LOGO = os.path.join(ROOT, "logo-mark.png")
W, H, FPS = 1080, 1920, 30
GOLD = (226, 184, 92)
INTRO, END, XF = 3.0, 4.5, 0.5


def font(sz, w="ExtraBold"):
    f = ImageFont.truetype(FONT, sz)
    f.set_variation_by_name(w)
    return f


def fill(path):
    """Rasmni 9:16 kadrga joylaydi. Tik rasm - to'liq kadr, keng rasm - xira fon ustida markazda."""
    im = ImageOps.exif_transpose(Image.open(path)).convert("RGB")
    s = max(W / im.width, H / im.height)
    bg = im.resize((int(im.width * s) + 1, int(im.height * s) + 1), Image.BICUBIC)
    bx, by = (bg.width - W) // 2, (bg.height - H) // 2
    bg = bg.crop((bx, by, bx + W, by + H))
    if im.width / im.height <= 0.85:
        return bg
    bg = ImageEnhance.Brightness(bg.filter(ImageFilter.GaussianBlur(30))).enhance(0.6)
    fh = 1200
    fg = im.resize((int(im.width * fh / im.height), fh), Image.BICUBIC)
    if fg.width > W:
        cx = (fg.width - W) // 2
        fg = fg.crop((cx, 0, cx + W, fh))
    bg.paste(fg, ((W - fg.width) // 2, (H - fh) // 2 - 60))
    return bg


def kb(img, t, zin=True):
    z = 1 + 0.08 * (t if zin else 1 - t)
    w, h = W / z, H / z
    x, y = (W - w) / 2, (H - h) / 2
    return img.resize((W, H), Image.BICUBIC, box=(x, y, x + w, y + h))


_ov = {}


def shade(img):
    if "o" not in _ov:
        ov = Image.new("RGBA", (W, H), (0, 0, 0, 0))
        d = ImageDraw.Draw(ov)
        for yy in range(H):
            a = 0
            if yy > H * 0.55:
                a = int(215 * ((yy - H * 0.55) / (H * 0.45)) ** 1.3)
            if yy < 360:
                a = max(a, int(150 * (1 - yy / 360)))
            d.line([(0, yy), (W, yy)], fill=(0, 0, 0, a))
        _ov["o"] = ov
    return Image.alpha_composite(img.convert("RGBA"), _ov["o"])


def stext(d, xy, text, f, fill, anchor="mm", sh=4):
    x, y = xy
    d.text((x + sh, y + sh), text, font=f, fill=(0, 0, 0, 170), anchor=anchor)
    d.text((x, y), text, font=f, fill=fill, anchor=anchor)


def fit_font(d, text, size, maxw, w="ExtraBold"):
    while size > 40 and d.textlength(text, font=font(size, w)) > maxw:
        size -= 4
    return font(size, w)


def make_video(dacha, files, out):
    logo = Image.open(LOGO).convert("RGBA")
    small = logo.resize((74, int(74 * logo.height / logo.width)))
    big = logo.resize((240, int(240 * logo.height / logo.width)))
    base = [fill(f) for f in files]
    n = len(base)
    name = dacha.get("nomi") or "DACHA"
    cap = f"{dacha['sigim']} kishilik" if dacha.get("sigim") else ""
    phone = dacha.get("telefon") or "+998 99 777 02 22"
    labels = [x for x in (dacha.get("sharoitlar") or []) if len(x) <= 26]
    intro = INTRO if n > 1 else 8.0
    seg = 2.6
    if n > 1:
        seg = min(5.0, max(2.6, (15 - intro - END + XF * n) / (n - 1)))

    def brand(im):
        d = ImageDraw.Draw(im)
        im.alpha_composite(small, (60, 110))
        stext(d, (150, 148), "DACHA LUX", font(40), GOLD, anchor="lm", sh=2)
        return d

    def intro_frame(t):
        im = shade(kb(base[0], t / (intro + 0.5)))
        d = brand(im)
        a = min(1, t / 0.6)
        yo = int(40 * (1 - a))
        stext(d, (W / 2, 1420 + yo), name, fit_font(d, name, 130, W - 100), GOLD + (int(255 * a),))
        if cap:
            stext(d, (W / 2, 1540 + yo), cap, font(52, "SemiBold"), (255, 255, 255, int(255 * a)))
        return im.convert("RGB")

    def photo_frame(i, t):
        im = shade(kb(base[i], t, zin=(i % 2 == 0)))
        d = brand(im)
        if labels:
            lab = labels[(i - 1) % len(labels)]
            f = font(54, "Bold")
            tw = d.textlength(lab, font=f)
            d.rounded_rectangle([W / 2 - tw / 2 - 40, 1560, W / 2 + tw / 2 + 40, 1660], 50, fill=(0, 0, 0, 140), outline=GOLD, width=3)
            d.text((W / 2, 1610), lab, font=f, fill=(255, 255, 255), anchor="mm")
        for k in range(n):
            x = W / 2 - (n - 1) * 18 + k * 36
            d.ellipse([x - 7, 1753, x + 7, 1767], fill=GOLD if k == i else (255, 255, 255, 120))
        return im.convert("RGB")

    endbg = ImageEnhance.Brightness(base[0].filter(ImageFilter.GaussianBlur(28))).enhance(0.35)

    def end_frame(t):
        im = endbg.copy().convert("RGBA")
        d = ImageDraw.Draw(im)
        im.alpha_composite(big, ((W - 240) // 2, 470))
        d.text((W / 2, 820), "DACHA LUX", font=font(80), fill=GOLD, anchor="mm")
        d.text((W / 2, 900), "Dacha ijarasi", font=font(40, "Medium"), fill=(235, 235, 235), anchor="mm")
        s = 1 + 0.04 * math.sin(t * 5)
        d.rounded_rectangle([110, 1040, W - 110, 1190], 75, fill=GOLD)
        d.text((W / 2, 1115), phone, font=fit_font(d, phone, int(76 * s), W - 300), fill=(20, 20, 20), anchor="mm")
        d.text((W / 2, 1290), "Telegram: @dachalux_uz_bot", font=font(46, "SemiBold"), fill=(255, 255, 255), anchor="mm")
        d.text((W / 2, 1360), "Instagram: @dacha.lux", font=font(46, "SemiBold"), fill=(255, 255, 255), anchor="mm")
        d.text((W / 2, 1520), "Barcha dachalar - bot ichida", font=font(38, "Medium"), fill=(220, 220, 220), anchor="mm")
        return im.convert("RGB")

    clips = [(intro, intro_frame)]
    for i in range(1, n):
        clips.append((seg, lambda t, i=i: photo_frame(i, t / seg)))
    clips.append((END, end_frame))
    starts, s = [], 0.0
    for dur, _ in clips:
        starts.append(s)
        s += dur - XF
    total = sum(c[0] for c in clips) - XF * (len(clips) - 1)
    ff = subprocess.Popen(
        ["ffmpeg", "-y", "-loglevel", "error", "-f", "rawvideo", "-pix_fmt", "rgb24", "-s", f"{W}x{H}", "-r", str(FPS), "-i", "-",
         "-f", "lavfi", "-t", f"{total:.2f}", "-i", "anullsrc=r=44100:cl=stereo",
         "-c:v", "libx264", "-pix_fmt", "yuv420p", "-preset", "medium", "-crf", "20", "-c:a", "aac", "-shortest",
         "-movflags", "+faststart", out],
        stdin=subprocess.PIPE)
    for fi in range(int(total * FPS)):
        T = fi / FPS
        act = [(k, T - starts[k]) for k in range(len(clips)) if 0 <= T - starts[k] < clips[k][0]]
        if len(act) == 1:
            fr = clips[act[0][0]][1](act[0][1])
        else:
            (k1, t1), (k2, t2) = act[0], act[-1]
            fr = Image.blend(clips[k1][1](t1), clips[k2][1](t2), min(1, t2 / XF))
        ff.stdin.write(fr.tobytes())
    ff.stdin.close()
    if ff.wait() != 0:
        raise RuntimeError("ffmpeg xatosi")
    return total
