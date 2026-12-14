"""DachaLux: dacha rasmlaridan tik YouTube Shorts video (1080x1920) yasaydi.

Foydalanish (run.py chaqiradi): make_video(dacha, rasm_fayllari, chiqish.mp4)
Tuzilishi: 1-rasm + dacha nomi va sig'imi -> qolgan rasmlar (sekin yaqinlashadi, yumshoq almashadi)
-> "Sharoitlar" ro'yxati (bitta sahifada) -> oxirida logo va oltin tugmada telefon raqami.
Fon musiqasi: Supabase Storage'dagi yopiq "musiqa" papkasidan (Pixabay kuylari), har dachaga navbat bilan bittasi,
eng jonli 62 soniyasi olinadi (prep_music). Papka bo'sh bo'lsa — musiqa.py dagi o'zimiz yasagan kuy.
Rasm ustiga sharoit yozilmaydi: qaysi rasmda nima borligini bilmaymiz.
"""
import math
import os
import subprocess
import tempfile

from PIL import Image, ImageDraw, ImageEnhance, ImageFilter, ImageFont, ImageOps

from musiqa import make_music

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
FONT = os.path.join(ROOT, "dachalux-yordamchi", "Montserrat.ttf")
LOGO = os.path.join(ROOT, "logo-mark.png")
W, H, FPS = 1080, 1920, 30
GOLD = (226, 184, 92)
INTRO, END, XF, SH = 3.0, 4.5, 0.2, 4.0  # XF: rasmdan rasmga o'tish (bilinar-bilinmas)


def font(sz, w="ExtraBold"):
    f = ImageFont.truetype(FONT, sz)
    f.set_variation_by_name(w)
    return f


def fill(path, H=H):
    """Rasmni W x H kadrga joylaydi. Tik rasm - to'liq kadr, keng rasm - xira fon ustida markazda."""
    im = ImageOps.exif_transpose(Image.open(path)).convert("RGB")
    s = max(W / im.width, H / im.height)
    bg = im.resize((int(im.width * s) + 1, int(im.height * s) + 1), Image.BICUBIC)
    bx, by = (bg.width - W) // 2, (bg.height - H) // 2
    bg = bg.crop((bx, by, bx + W, by + H))
    if im.width / im.height <= 0.85:
        return bg
    bg = ImageEnhance.Brightness(bg.filter(ImageFilter.GaussianBlur(30))).enhance(0.6)
    fh = min(1200, H)
    fg = im.resize((int(im.width * fh / im.height), fh), Image.BICUBIC)
    if fg.width > W:
        cx = (fg.width - W) // 2
        fg = fg.crop((cx, 0, cx + W, fh))
    bg.paste(fg, ((W - fg.width) // 2, max(0, (H - fh) // 2 - 60)))
    return bg


def kb(img, t, zin=True):
    z = 1 + 0.08 * (t if zin else 1 - t)
    iw, ih = img.size
    w, h = iw / z, ih / z
    x, y = (iw - w) / 2, (ih - h) / 2
    return img.resize((iw, ih), Image.BICUBIC, box=(x, y, x + w, y + h))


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


def prep_music(src, td, length=62, start=None):
    """Kuyning 62 soniyalik qismini kesib oladi: start berilsa o'sha soniyadan, bo'lmasa eng jonli joyidan.
    Kuy 50 soniyadan qisqa bo'lsa None."""
    import numpy as np
    raw = subprocess.run(["ffmpeg", "-v", "error", "-i", src, "-ac", "1", "-ar", "8000", "-f", "s16le", "-"], capture_output=True).stdout
    a = np.frombuffer(raw, np.int16).astype(np.float32)
    sec = len(a) / 8000
    if sec < 50:
        return None
    best = 0
    if start is not None:
        best = max(0, min(int(start), int(sec) - 30))
    elif sec > length + 2:
        e = np.array([np.sqrt(np.mean(a[i * 8000:(i + 1) * 8000] ** 2)) for i in range(int(sec))])
        w = np.convolve(e, np.ones(length), "valid")[: max(1, int(sec - length))]
        best = int(np.argmax(w))
    out = os.path.join(td, "musiqa.mp3")
    subprocess.run(["ffmpeg", "-v", "error", "-y", "-ss", str(best), "-t", str(length), "-i", src, "-ac", "2", "-b:a", "160k", out], check=True)
    return out


YT_TOP = 130  # YouTube: rasm tepasi (tepadagi bo'sh joyda logo)
YT_PH = 1500  # YouTube: rasm balandligi (tepa-pastda ~210 px joy qoladi, rasm kengroq ko'rinadi)


def make_video(dacha, files, out, seg_sek=None, music=None, yt=False, ig=False, reels=False):
    """seg_sek: har rasm necha soniya (bo'sh bo'lsa 2 s). yt=True: YouTube uchun rasm tepa-pastdan joy tashlab, kengroq."""
    logo = Image.open(LOGO).convert("RGBA")
    small = logo.resize((74, int(74 * logo.height / logo.width)))
    big = logo.resize((240, int(240 * logo.height / logo.width)))
    # ig=True: keng variant Instagram uchun - hammasi pastroq ("Reels" sarlavhasi va ism ostida qolmasin)
    # reels=True: Instagram Reels, TikTok, Facebook - keng rasm pastroqda (pastdagi xira joy ~120 px), nuqtalar rasm ichida
    top, ph = (220, 1420) if ig else (150, 1650) if reels else (YT_TOP, YT_PH)
    yt = yt or ig or reels
    base = [fill(f, ph if yt else H) for f in files]
    n = len(base)
    # 3D (chuqurlik) zoom: model bo'lsa har rasm uchun parallax, bo'lmasa oddiy zoom
    par = [None] * n
    try:
        from depth3d import depth_map, Parallax
        import random
        rnd = random.Random(dacha.get("id") or 0)
        modes, prev = [], None
        for i in range(n):  # effektlar aralash, ketma-ket bir xil bo'lmaydi
            m = rnd.choice([x for x in ("side", "in", "out", "rise") if x != prev])
            modes.append(m)
            prev = m
        for i, b in enumerate(base):
            dm = depth_map(b)
            if dm is None:
                break
            par[i] = Parallax(b, dm, zin=(i % 2 == 0), pan=rnd.choice((1, -1)), mode=modes[i])
    except Exception as ex:  # noqa: BLE001
        print("3D effekt ishlamadi, oddiy zoom:", ex)
        par = [None] * n

    ytbg = {}

    def move(i, t):
        im = par[i].frame(t) if par[i] else kb(base[i], t, zin=(i % 2 == 0))
        if not yt:
            return im
        if not isinstance(im, Image.Image):
            im = Image.fromarray(im)
        if i not in ytbg:  # tepa-past: shu rasmning xira, qoraytirilgan cho'zilgan nusxasi
            ytbg[i] = ImageEnhance.Brightness(base[i].resize((W, H), Image.BICUBIC).filter(ImageFilter.GaussianBlur(40))).enhance(0.8)
        fr = ytbg[i].copy().convert(im.mode)
        if "m" not in ytbg:  # rasm cheti fonga silliq o'tadi (chegarasi bilinmaydi)
            m = Image.new("L", (W, ph), 255)
            md = ImageDraw.Draw(m)
            for yy in range(120):
                v = int(255 * (yy / 120) ** 1.5)
                md.line([(0, yy), (W, yy)], fill=v)
                if top + ph < H:
                    md.line([(0, ph - 1 - yy), (W, ph - 1 - yy)], fill=v)
            ytbg["m"] = m
        fr.paste(im, (0, top), ytbg["m"])
        return fr
    name = dacha.get("nomi") or "DACHA"
    cap = f"{dacha['sigim']} kishilik" if dacha.get("sigim") else ""
    phone = dacha.get("telefon") or "+998 99 777 02 22"
    sharoit = [x for x in (dacha.get("sharoitlar") or []) if len(x) <= 24][:14]
    intro = INTRO if n > 1 else 8.0
    seg = seg_sek or 2.0  # har rasm 2 soniya (video uzunligi rasm soniga bog'liq)

    def brand(im):
        d = ImageDraw.Draw(im)
        # telefon xavfsiz zonasi: Shorts sarlavhasi (tepada ~210 px) va yon kesilishi (~100 px) ostida qolmasin
        lx = (W - 74 - 14 - int(d.textlength("DACHA LUX", font=font(40)))) // 2
        ly = 330 if reels else top + 110 if yt else 340  # Instagram/TikTok: "Reels" sarlavhasi ostida qolmasin
        im.alpha_composite(small, (lx, ly))
        stext(d, (lx + 88, ly + 38), "DACHA LUX", font(40), GOLD, anchor="lm", sh=2)
        return d

    def intro_frame(t):
        im = shade(move(0, t / (intro + 0.5)))
        d = brand(im)
        a = min(1, t / 0.6)
        yo = int(40 * (1 - a))
        stext(d, (W / 2, 1300 + yo), name, fit_font(d, name, 120, 640), GOLD + (int(255 * a),))
        if cap:
            stext(d, (W / 2, 1420 + yo), cap, font(52, "SemiBold"), (255, 255, 255, int(255 * a)))
        return im.convert("RGB")

    def photo_frame(i, t):
        im = shade(move(i, t))
        d = brand(im)
        for k in range(n):
            x = W / 2 - (n - 1) * 18 + k * 36
            dy = 1690 if reels else top + ph + 50 if yt else 1760
            d.ellipse([x - 7, dy - 7, x + 7, dy + 7], fill=GOLD if k == i else (255, 255, 255, 120))
        return im.convert("RGB")

    shbg = ImageEnhance.Brightness(base[min(1, n - 1)].resize((W, H)).filter(ImageFilter.GaussianBlur(24))).enhance(0.3)

    def sharoit_frame(t):
        im = shbg.copy().convert("RGBA")
        d = brand(im)
        so = (90 if reels else top - YT_TOP) if yt else 100  # logo pastroq bo'lgani uchun sarlavha ham pastroq
        d.text((W / 2, 420 + so), "SHAROITLAR", font=font(76), fill=GOLD, anchor="mm")
        d.line([(W / 2 - 120, 480 + so), (W / 2 + 120, 480 + so)], fill=GOLD, width=4)
        f = font(44, "SemiBold")
        rows = len(sharoit)
        two = rows > 6
        per = (rows + 1) // 2 if two else rows
        y0 = (620 if rows <= 8 else 580) + so
        gap = 100 if per <= 6 else 86
        for idx, txt in enumerate(sharoit):
            col, row = (idx // per, idx % per) if two else (0, idx)
            # har bir qator ketma-ket paydo bo'ladi
            a = max(0.0, min(1.0, (t - 0.15 * idx) / 0.35))
            if a <= 0:
                continue
            x = (120 if col == 0 else 530) if two else 200
            y = y0 + row * gap
            ff = fit_font(d, txt, 44 if two else 52, (390 if two else 620) - 70, "SemiBold") if two else font(52, "SemiBold")
            r = 22
            d.ellipse([x, y - r, x + 2 * r, y + r], fill=GOLD + (int(255 * a),))
            d.line([(x + 11, y + 1), (x + 19, y + 9), (x + 33, y - 9)], fill=(20, 20, 20, int(255 * a)), width=6)
            d.text((x + 2 * r + 24, y), txt, font=ff, fill=(255, 255, 255, int(255 * a)), anchor="lm")
        stext(d, (W / 2, 1440), name, fit_font(d, name, 64, 640), GOLD, sh=2)
        if cap:
            d.text((W / 2, 1520), cap, font=font(42, "Medium"), fill=(230, 230, 230), anchor="mm")
        return im.convert("RGB")

    endbg = ImageEnhance.Brightness(base[0].resize((W, H)).filter(ImageFilter.GaussianBlur(28))).enhance(0.35)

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

    # Tartib: 1) nom  2) sharoitlar  3) rasmlar (Mini App'dagi tartibda)  4) aloqa
    clips = [(intro, intro_frame)]
    if sharoit:
        clips.append((SH, sharoit_frame))
    for i in range(1, n):
        clips.append((seg, lambda t, i=i: photo_frame(i, t / seg)))
    clips.append((END, end_frame))
    starts, s = [], 0.0
    for dur, _ in clips:
        starts.append(s)
        s += dur - XF
    total = sum(c[0] for c in clips) - XF * (len(clips) - 1)
    wav = music
    if not wav:  # Storage'da kuy bo'lmasa — o'zimiz yasagan kuy
        wav = os.path.join(tempfile.mkdtemp(), "musiqa.wav")
        make_music(total, wav)
    ff = subprocess.Popen(
        ["ffmpeg", "-y", "-loglevel", "error", "-f", "rawvideo", "-pix_fmt", "rgb24", "-s", f"{W}x{H}", "-r", str(FPS), "-i", "-",
         "-stream_loop", "-1", "-i", wav,
         "-c:v", "libx264", "-pix_fmt", "yuv420p", "-preset", "medium", "-crf", "20", "-af", f"afade=t=in:d=0.6,afade=t=out:st={max(0.0, total - 2.0):.2f}:d=2,volume=0.85", "-t", f"{total:.2f}",
         "-c:a", "aac", "-b:a", "160k", "-shortest",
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
