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
    # kuchli silliqlash: chuqurlik sekin o'zgarsa, stol/devor chetlari egilmaydi
    d = cv2.GaussianBlur(d, (0, 0), 80)
    return d


class Parallax:
    """Bitta rasm uchun tayyorlangan 3D harakat. frame(t) t=0..1."""

    def __init__(self, img, depth, zin=True, pan=0.0):
        import cv2
        self.cv2 = cv2
        self.src = np.asarray(img.convert("RGB"))
        h, w = self.src.shape[:2]
        self.h, self.w = h, w
        self.zin, self.pan = zin, pan
        yy, xx = np.mgrid[0:h, 0:w].astype(np.float32)
        self.cx, self.cy = w / 2.0, h / 2.0
        self.dx, self.dy = xx - self.cx, yy - self.cy
        self.d = depth

    def frame(self, t):
        # Kamera bir tekis tezlikda sekin oldinga suriladi va biroz yon tomonga siljiydi:
        # yaqin narsalar uzoqdagilardan ko'proq siljiydi (haqiqiy kameradagidek).
        k = t if self.zin else 1 - t
        base = 1.06 + 0.05 * k            # umumiy kattalashish (chetlar ko'rinmasin)
        near = 0.06 * k                   # yaqin narsalar qo'shimcha kattalashadi
        sc = base + near * self.d
        side = self.pan * (t - 0.5)
        mx = self.cx + self.dx / sc + side * (16 + 30 * self.d)
        my = self.cy + self.dy / sc
        out = self.cv2.remap(self.src, mx, my, self.cv2.INTER_LINEAR, borderMode=self.cv2.BORDER_REFLECT)
        from PIL import Image
        return Image.fromarray(out)
