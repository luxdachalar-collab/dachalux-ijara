"""DachaLux Shorts uchun o'zimiz yasagan fon musiqasi (mualliflik huquqi muammosi yo'q).

Yumshoq "lounge" uslubi: iliq akkord fon (pad), arpeggio, yengil bas va sekin ritm.
Har video uchun bir xil kuy, uzunligi videoga moslanadi, boshida va oxirida sekin kirib-chiqadi.
make_music(sekund, "fayl.wav")
"""
import wave

import numpy as np

SR = 44100
BPM = 92
BEAT = 60 / BPM

# Akkordlar (MIDI): Fmaj7 - Em7 - Dm9 - Cmaj7 (iliq, tinch)
CHORDS = [
    [53, 57, 60, 64],
    [52, 55, 59, 62],
    [50, 53, 57, 60, 64],
    [48, 52, 55, 59],
]
BASS = [41, 40, 38, 36]


def hz(m):
    return 440.0 * 2 ** ((m - 69) / 12)


def env(n, a, r):
    e = np.ones(n)
    a, r = min(a, n // 2), min(r, n // 2)
    if a:
        e[:a] = np.linspace(0, 1, a)
    if r:
        e[-r:] = np.linspace(1, 0, r)
    return e


def pad(m, n, t0):
    t = (np.arange(n) + t0) / SR
    f = hz(m)
    s = sum(np.sin(2 * np.pi * f * d * t) for d in (0.997, 1.0, 1.003)) / 3
    s += 0.25 * np.sin(2 * np.pi * 2 * f * t)
    return s


def pluck(m, n):
    t = np.arange(n) / SR
    f = hz(m)
    s = np.sin(2 * np.pi * f * t) + 0.35 * np.sin(2 * np.pi * 2 * f * t) + 0.12 * np.sin(2 * np.pi * 3 * f * t)
    return s * np.exp(-t * 4.5)


def kick(n):
    t = np.arange(n) / SR
    f = 55 + 70 * np.exp(-t * 30)
    return np.sin(2 * np.pi * np.cumsum(f) / SR) * np.exp(-t * 9)


def hat(n, rng):
    t = np.arange(n) / SR
    x = rng.standard_normal(n)
    x = np.diff(x, prepend=0)  # yuqori chastota
    return x * np.exp(-t * 60)


def make_music(seconds, out):
    rng = np.random.default_rng(7)
    total = int((seconds + 0.5) * SR)
    L = np.zeros(total)
    R = np.zeros(total)
    bar = int(4 * BEAT * SR)
    eighth = int(BEAT / 2 * SR)
    pos, k = 0, 0
    while pos < total:
        n = min(bar, total - pos)
        ch, bs = CHORDS[k % 4], BASS[k % 4]
        p = sum(pad(m, n, pos) for m in ch) / len(ch) * env(n, int(0.35 * SR), int(0.35 * SR)) * 0.22
        L[pos:pos + n] += p
        R[pos:pos + n] += p
        b = np.sin(2 * np.pi * hz(bs) * np.arange(n) / SR) * env(n, 400, int(0.2 * SR)) * 0.20
        L[pos:pos + n] += b
        R[pos:pos + n] += b
        # arpeggio: 8 ta sakkizlik, chap-o'ng almashib
        arp = [ch[i % len(ch)] + 12 for i in (0, 1, 2, 3, 2, 1, 2, 3)]
        for i, m in enumerate(arp):
            s0 = pos + i * eighth
            if s0 >= total:
                break
            nn = min(int(0.9 * SR), total - s0)
            v = pluck(m, nn) * 0.12
            pan = 0.35 if i % 2 else 0.65
            L[s0:s0 + nn] += v * (1 - pan) * 2 * 0.5
            R[s0:s0 + nn] += v * pan * 2 * 0.5
        # yengil ritm: 1 va 3-zarbada kick, sakkizliklarda hat (2-taktdan boshlab)
        if k >= 1:
            for beat in range(4):
                s0 = pos + int(beat * BEAT * SR)
                if s0 >= total:
                    break
                if beat in (0, 2):
                    nn = min(int(0.35 * SR), total - s0)
                    kk = kick(nn) * 0.35
                    L[s0:s0 + nn] += kk
                    R[s0:s0 + nn] += kk
                for h in (0, 1):
                    s1 = s0 + h * eighth
                    if s1 >= total:
                        continue
                    nn = min(int(0.08 * SR), total - s1)
                    hh = hat(nn, rng) * (0.035 if h else 0.02)
                    L[s1:s1 + nn] += hh
                    R[s1:s1 + nn] += hh
        pos += bar
        k += 1
    # sodda reverb (kechikishlar)
    for d, g in ((0.11, 0.25), (0.19, 0.18), (0.31, 0.12)):
        dn = int(d * SR)
        L[dn:] += R[:-dn] * g
        R[dn:] += L[:-dn] * g
    st = np.stack([L, R], 1)
    fade_in, fade_out = int(1.0 * SR), int(2.0 * SR)
    st[:fade_in] *= np.linspace(0, 1, fade_in)[:, None]
    st[-fade_out:] *= np.linspace(1, 0, fade_out)[:, None]
    st = np.tanh(st / (np.abs(st).max() + 1e-9) * 1.2) * 0.8
    pcm = (st * 32767).astype("<i2")
    with wave.open(out, "wb") as w:
        w.setnchannels(2)
        w.setsampwidth(2)
        w.setframerate(SR)
        w.writeframes(pcm.tobytes())
    return out
