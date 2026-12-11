"""合成配乐：五声音阶古筝（Karplus-Strong 拨弦）+ 低音持续 + 堂鼓 + 锣。输出 music.wav"""
import sys
import wave

import numpy as np

SR = 44100
DUR = float(sys.argv[1]) if len(sys.argv) > 1 else 110
rng = np.random.default_rng(7)
out = np.zeros(int(SR * (DUR + 3)), np.float32)


def pluck(freq, dur=2.2, amp=0.3, bright=0.5):
    n = int(SR * dur); p = max(2, int(SR / freq))
    buf = (rng.random(p) * 2 - 1).astype(np.float32)
    # 拨弦位置的梳状滤波，音色更像丝弦
    buf = buf - bright * np.roll(buf, p // 5)
    decay = 0.996 - 0.0000025 * freq
    blocks = []
    for _ in range(n // p + 1):
        blocks.append(buf.copy())
        buf = (decay * 0.5 * (buf + np.roll(buf, -1))).astype(np.float32)
    y = np.concatenate(blocks)[:n]
    env = np.minimum(1, np.arange(n) / (SR * 0.004))
    return y * env * amp


def add(sig, t):
    i = int(t * SR); j = min(len(out), i + len(sig))
    if i < len(out): out[i:j] += sig[:j - i]


# D 宫五声：D E F# A B
base = 293.66
scale = [0, 2, 4, 7, 9]
def note(deg):  # deg 可跨八度
    o, k = divmod(deg, 5)
    return base * 2 ** ((scale[k] + 12 * o) / 12)

BPM = 84; beat = 60 / BPM
# 旋律：分句随机游走，句尾落在宫/徵
t = 0.6; deg = 5
phrase_cache = {}
while t < DUR - 4:
    plen = rng.integers(6, 10)
    for k in range(plen):
        step = rng.choice([-2, -1, -1, 0, 1, 1, 2], p=[.08, .22, .14, .06, .22, .18, .10])
        deg = int(np.clip(deg + step, 2, 11))
        if k == plen - 1: deg = rng.choice([5, 8, 10])
        dur = beat * rng.choice([0.5, 0.5, 1, 1, 1.5, 2], p=[.25, .15, .25, .15, .1, .1]) if k < plen - 1 else beat * 2
        add(pluck(note(deg), 2.6, 0.26), t)
        if rng.random() < 0.18:  # 装饰：上方小三度的「打音」
            add(pluck(note(deg + 1), 0.8, 0.10), t + dur * 0.5)
        if k == plen - 1 and rng.random() < 0.6:  # 句尾刮奏
            for g in range(6): add(pluck(note(deg + 5 - g), 1.4, 0.07), t + 0.04 * g)
        t += dur
    t += beat * rng.choice([1, 1.5])

# 低音：每两小节一个五度和音
for i, tt in enumerate(np.arange(0, DUR, beat * 8)):
    root = [0, 3, 4, 0][i % 4]
    add(pluck(note(root - 5), 5.0, 0.20, 0.2), tt)
    add(pluck(note(root - 5 + 3 if root != 3 else root - 2), 4.0, 0.10, 0.2), tt + beat * 0.02)


def drum(amp=0.5):
    n = int(SR * 0.5); tt = np.arange(n) / SR
    f = 90 * np.exp(-tt * 6) + 55
    return (np.sin(2 * np.pi * np.cumsum(f) / SR) * np.exp(-tt * 9) * amp + (rng.random(n) - 0.5) * np.exp(-tt * 60) * amp * 0.3).astype(np.float32)


def gong(amp=0.35):
    n = int(SR * 4); tt = np.arange(n) / SR
    s = sum(np.sin(2 * np.pi * f * tt * (1 + 0.004 * np.exp(-tt))) * a for f, a in ((180, 1), (279, .6), (413, .4), (611, .25)))
    return (s * np.exp(-tt * 1.1) * amp / 2).astype(np.float32)


# 鼓点：从小游戏段（DRUM_FROM 秒）开始，锣在片头和收卷
DRUM_FROM, DRUM_TO = float(sys.argv[2]) if len(sys.argv) > 2 else 48, float(sys.argv[3]) if len(sys.argv) > 3 else 86
for tt in np.arange(DRUM_FROM, DRUM_TO, beat):
    k = int(round((tt - DRUM_FROM) / beat)) % 4
    add(drum(0.45 if k == 0 else 0.22), tt)
    if k == 3: add(drum(0.16), tt + beat / 2)
for tt in [0.3] + [float(x) for x in sys.argv[4:]]:
    add(gong(0.4), tt)

# 简单混响 + 淡入淡出
rev = out.copy()
for d, a in ((0.031, .25), (0.053, .2), (0.089, .15), (0.137, .1)):
    k = int(d * SR); rev[k:] += out[:-k] * a
out = rev[:int(SR * DUR)]
fade = int(SR * 2.5); out[:int(SR * 0.3)] *= np.linspace(0, 1, int(SR * 0.3)); out[-fade:] *= np.linspace(1, 0, fade)
out = out / np.max(np.abs(out)) * 0.8
pcm = (out * 32767).astype(np.int16)
with wave.open('music.wav', 'wb') as w:
    w.setnchannels(1); w.setsampwidth(2); w.setframerate(SR); w.writeframes(pcm.tobytes())
print('music.wav', DUR, 's')
