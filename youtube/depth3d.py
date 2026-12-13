"""Rasmga "3D zoom" (parallax) effekti.

Depth Anything V2 Small (ONNX) har rasm uchun chuqurlik xaritasini topadi:
yaqin narsalar (old plan) uzoqdagilardan tezroq kattalashadi va siljiydi,
shuning uchun rasm xuddi kamera bilan olingan videodek "jonli" ko'rinadi.

Model fayli bo'lmasa yoki xato bo'lsa — None qaytadi va video.py oddiy
zoom (Ken Burns) bilan davom etadi.
"""
import os

import numpy as np

MODEL = os.environ.get("DEPTH_MODEL", os.path.join(os.path.dirname(os.path.abspath(__file__)), "models", "depth_anything_v2_vits.onnx"))
_sess = {}


def _session():
    if "s" not in _sess:
        _sess["s"] = None
        try:
            import onnxruntime as ort
            if os.path.exists(MODEL):
                _sess["s"] = ort.InferenceSession(MODEL, providers=["CPUExecutionProvider"])
        except Exception as ex:  # noqa: BLE001
            print("3D effekt o'chiq:", ex)
    return _sess["s"]


def depth_map(img):
    """PIL RGB rasm -> 0..1 chuqurlik (1 = eng yaqin), rasm o'lchamida, float32."""
    s = _session()
    if s is None:
        return None
    import cv2
    a = np.asarray(img.convert("RGB"))
    x = cv2.resize(a, (518, 518), interpolation=cv2.INTER_AREA).astype(np.float32) / 255.0
    x = (x - np.array([0.485, 0.456, 0.406], np.float32)) / np.array([0.229, 0.224, 0.225], np.float32)
    x = x.transpose(2, 0, 1)[None]
    d = s.run(None, {s.get_inputs()[0].name: x})[0][0]
    lo, hi = np.percentile(d, 2), np.percentile(d, 98)
    d = np.clip((d - lo) / max(1e-6, hi - lo), 0, 1).astype(np.float32)
    d = cv2.resize(d, (a.shape[1], a.shape[0]), interpolation=cv2.INTER_CUBIC)
    d = cv2.GaussianBlur(d, (0, 0), 9)
    return d


class Parallax:
    """Bitta rasm uchun 3D harakat. frame(t) t=0..1.

    Rasm chuqurlik bo'yicha bir nechta qatlamga bo'linadi (uzoq -> yaqin).
    Har qatlam o'zicha "qattiq" kattalashadi va siljiydi, shuning uchun
    stol, devor kabi to'g'ri chiziqlar egilmaydi; yaqin qatlamlar ko'proq
    harakat qiladi — haqiqiy kameradagidek chuqurlik hissi.
    """

    LAYERS = 6

    def __init__(self, img, depth, zin=True, pan=0.0, mode="side"):
        import cv2
        self.cv2 = cv2
        self.src = np.asarray(img.convert("RGB"))
        self.h, self.w = self.src.shape[:2]
        self.zin, self.pan, self.mode = zin, pan, mode
        n = self.LAYERS
        self.layers = []
        for i in range(n):
            c = (i + 0.5) / n
            m = None
            if i:
                m = np.clip((depth - (c - 0.5 / n)) * n * 2, 0, 1).astype(np.float32)
                m = cv2.GaussianBlur(m, (0, 0), 4)
            self.layers.append((c, m))

    def frame(self, t):
        """Harakat turlari (mode):
        side - oldinga/orqaga + chapdan o'ngga yoki o'ngdan chapga
        in   - faqat oldinga (yaqinlashish)
        out  - faqat orqaga (uzoqlashish)
        rise - pastdan tepaga ko'tarilib, oldinga yurish
        """
        cv2 = self.cv2
        mode = self.mode
        if mode == "in":
            k = t
        elif mode == "out":
            k = 1 - t
        elif mode == "rise":
            k = t
        else:
            k = t if self.zin else 1 - t
        side = self.pan * (t - 0.5) if mode == "side" else 0.0
        cx, cy = self.w / 2.0, self.h / 2.0
        res = None
        for c, m in self.layers:
            z = 1.10 + 0.06 * k + 0.20 * k * c        # yaqin qatlam ko'proq kattalashadi
            sh = side * (30 + 130 * c)                # yaqin qatlam ko'proq siljiydi
            if mode == "rise":
                vy = -(t - 0.5) * (30 + 130 * c)      # kamera ko'tariladi: yaqin narsalar pastga ko'proq tushadi
            else:
                vy = -28 * k * (c - 0.5)
            M = np.float32([[z, 0, (1 - z) * cx - sh * z], [0, z, (1 - z) * cy - vy * z]])
            img = cv2.warpAffine(self.src, M, (self.w, self.h), flags=cv2.INTER_LINEAR, borderMode=cv2.BORDER_REFLECT)
            if res is None:
                res = img.astype(np.float32)
                continue
            mw = cv2.warpAffine(m, M, (self.w, self.h))[..., None]
            res = img * mw + res * (1 - mw)
        from PIL import Image
        return Image.fromarray(res.astype(np.uint8))
