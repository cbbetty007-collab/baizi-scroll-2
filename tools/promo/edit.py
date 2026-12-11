"""剪辑宣传片：片头 → 录屏分段（交叉淡化、字幕）→ 片尾；配乐；输出 mp4"""
import json
import os
import subprocess
import sys

import numpy as np
from PIL import Image, ImageDraw, ImageFilter, ImageFont

FPS = 30
W, H = 1920, 1080
XF = 0.45  # 交叉淡化
HERE = os.path.dirname(os.path.abspath(__file__))
RAW = os.path.join(HERE, 'raw')
FFMPEG = 'E:/DevTools/FFmpeg/bin/ffmpeg.exe'
KAI = 'C:/Windows/Fonts/simkai.ttf'
HEI = 'C:/Windows/Fonts/msyh.ttc'
OUT = sys.argv[1] if len(sys.argv) > 1 else os.path.join(HERE, 'promo.mp4')
L4 = os.path.join(HERE, 'pan.jpg')  # 故宫原图长卷缩到 1080 高

font = lambda f, s: ImageFont.truetype(f, s)


class Seg:
    """一段录屏：from/to 为录屏内的起止秒；crop 随时间推近（可选）"""
    def __init__(self, name, a=0, b=None, cap=None, sub=None, seal=None, crop=None, speed=1.0):
        self.name, self.cap, self.sub, self.seal, self.crop, self.speed = name, cap, sub, seal, crop, speed
        fr = json.load(open(os.path.join(RAW, name, 'frames.json')))
        t0 = fr[0]['t']
        self.ts = np.array([f['t'] - t0 for f in fr]); self.files = [f['f'] for f in fr]
        self.a = a; self.b = b if b is not None else self.ts[-1]
        self.dur = (self.b - self.a) / speed
        self._cache = (None, None)

    def frame(self, t):
        st = self.a + t * self.speed
        i = int(np.clip(np.searchsorted(self.ts, st, 'right') - 1, 0, len(self.files) - 1))
        if self._cache[0] != i:
            self._cache = (i, Image.open(os.path.join(RAW, self.name, self.files[i])).convert('RGB'))
        im = self._cache[1]
        if self.crop:
            (t1, t2, box) = self.crop
            u = np.clip((t - t1) / max(1e-3, t2 - t1), 0, 1); u = u * u * (3 - 2 * u)
            x0, y0, x1, y1 = [s0 + (bb - s0) * u for s0, bb in zip((0, 0, W, H), box)]
            if u > 0: im = im.crop((int(x0), int(y0), int(x1), int(y1))).resize((W, H), Image.LANCZOS)
        return im


class Card:
    """片头 / 片尾：长卷缓缓平移 + 题字"""
    def __init__(self, dur, kind):
        self.dur, self.kind, self.cap = dur, kind, None
        big = Image.open(L4); s = H / big.height
        self.pan = big.resize((int(big.width * s), H), Image.LANCZOS)
        # 片头从卷首（右端）往左展开；片尾停在卷尾冬院
        self.x0 = self.pan.width - W - 120 if kind == 'title' else 1300
        self.x1 = self.pan.width - W - 1100 if kind == 'title' else 300
        self.x0 = min(self.x0, self.pan.width - W); self.x1 = min(self.x1, self.pan.width - W)

    def frame(self, t):
        u = t / self.dur
        x = int(self.x0 + (self.x1 - self.x0) * u)
        im = self.pan.crop((x, 0, x + W, H))
        dark = Image.new('RGB', (W, H), (24, 16, 8))
        im = Image.blend(im, dark, 0.52)
        d = ImageDraw.Draw(im, 'RGBA')
        a = min(1, max(0, (t - 0.4) / 0.9))
        gold = (255, 226, 168, int(255 * a)); pale = (243, 231, 203, int(220 * a))
        if self.kind == 'title':
            title = '长春百子图'
            f = font(KAI, 170); w = d.textlength(title, font=f)
            d.text(((W - w) / 2, 330), title, font=f, fill=gold)
            f2 = font(KAI, 50); s2 = '可交互长卷 · 七个小游戏'; w2 = d.textlength(s2, font=f2)
            d.text(((W - w2) / 2, 560), s2, font=f2, fill=pale)
            f3 = font(KAI, 34); s3 = '宋 苏汉臣（传）《长春百子图》· 台北故宫开放数据高清原图'; w3 = d.textlength(s3, font=f3)
            d.text(((W - w3) / 2, 645), s3, font=f3, fill=(243, 231, 203, int(170 * a)))
            seal(im, '百子', W / 2 + w / 2 + 70, 400, 96, a)
        else:
            f = font(KAI, 120); s1 = '百子闹中秋'; w = d.textlength(s1, font=f)
            d.text(((W - w) / 2, 300), s1, font=f, fill=gold)
            f2 = font(KAI, 48)
            for i, s2 in enumerate(['从卷首春园走到卷尾冬院，陪孩子们玩一天', '浏览器打开即玩 · 手机横屏亦可']):
                w2 = d.textlength(s2, font=f2); d.text(((W - w2) / 2, 500 + i * 80), s2, font=f2, fill=pale)
            f3 = font(HEI, 26); s3 = '底图：国立故宫博物院开放数据《宋苏汉臣长春百子图》卷'; w3 = d.textlength(s3, font=f3)
            d.text(((W - w3) / 2, 900), s3, font=f3, fill=(243, 231, 203, int(130 * a)))
            seal(im, '百子', W / 2 + w / 2 + 60, 360, 90, a)
        return im


def seal(im, text, cx, cy, s, a=1.0):
    lay = Image.new('RGBA', (int(s * 1.6), int(s * 1.6)), (0, 0, 0, 0)); d = ImageDraw.Draw(lay)
    o = s * 0.3
    d.rounded_rectangle((o, o, o + s, o + s), radius=s * 0.08, fill=(179, 38, 30, int(235 * a)))
    ch = list(text)
    if len(ch) == 1:
        f = font(KAI, int(s * 0.7)); w = d.textlength(ch[0], font=f); d.text((o + (s - w) / 2, o + s * 0.1), ch[0], font=f, fill=(246, 230, 204, int(255 * a)))
    else:
        f = font(KAI, int(s * 0.42))
        for i, c in enumerate(ch[:2]):
            w = d.textlength(c, font=f); d.text((o + (s - w) / 2, o + s * 0.04 + i * s * 0.46), c, font=f, fill=(246, 230, 204, int(255 * a)))
    lay = lay.rotate(-4, resample=Image.BICUBIC)
    im.paste(lay, (int(cx - lay.width / 2), int(cy - lay.height / 2)), lay)


def caption(im, cap, sub, sl, a):
    if a <= 0: return im
    base = im.convert('RGBA'); lay = Image.new('RGBA', (W, H), (0, 0, 0, 0)); d = ImageDraw.Draw(lay)
    f1 = font(KAI, 58); f2 = font(KAI, 32)
    w1 = d.textlength(cap, font=f1); w2 = d.textlength(sub, font=f2) if sub else 0
    bw = max(w1, w2) + (150 if sl else 90); bh = 150 if sub else 104
    x0 = (W - bw) / 2; y0 = H - 140 - bh
    d.rounded_rectangle((x0, y0, x0 + bw, y0 + bh), radius=14, fill=(22, 14, 6, int(175 * a)), outline=(232, 201, 138, int(90 * a)), width=2)
    tx = x0 + (110 if sl else 45)
    d.text((tx, y0 + 18), cap, font=f1, fill=(255, 226, 168, int(255 * a)))
    if sub: d.text((tx + 2, y0 + 96), sub, font=f2, fill=(243, 231, 203, int(225 * a)))
    out = Image.alpha_composite(base, lay)
    if sl: seal(out, sl, x0 + 62, y0 + bh / 2, 70, a)
    return out.convert('RGB')


# ---------------- 分镜
T = []
def add(clip, cap=None, sub=None, sl=None):
    clip.cap, clip.sub, clip.sl = cap, sub, sl; T.append(clip)

add(Card(5.0, 'title'))
add(Seg('01-intro', 0.2, 5.8), '展卷', '春园桃李，夏塘荷风，秋竹虫鸣，冬院梅香')
add(Seg('02-walk', 0.3, 7.8), '从卷首出发', '手卷从右往左看，跟着红衣童子一路走')
add(Seg('03-tour', 0.2, 11.2, speed=1.15), '一卷长春，四季相连', '台北故宫高清原图，十七段拼接，纤毫毕现', '卷')
for n, c, s, sl in [('point', '春园指水', '张开双臂，指着溪水', '春'), ('throw', '抛石嬉戏', '把石片远远抛出去', '石'),
                    ('fan', '团扇扑蝶', '举着团扇，踮脚扑蝶', '蝶'), ('walk', '蓝衣小童', '张着手往前走', '童'),
                    ('mask', '鬼脸起舞', '戴着面具跳起来', '戏'), ('peek', '廊下探头', '躲在柱后偷偷看', '廊'), ('zhui', '冬日追逐', '你追我跑，衣摆飞扬', '冬')]:
    add(Seg('04-' + n, 0.5, 3.15), '画中百子，都有了呼吸' if n == 'point' else c, s if n != 'point' else '春园指水 · 张开双臂，指着溪水', sl)
add(Seg('05-find', 0.4, 3.5), '寻遍一百一十一个孩子', '点到谁，谁就收进图鉴', '寻')
for n, c, s, sl in [('spring', '春 · 晨', '蹴鞠屡过飞鸟上，秋千竞出垂杨里', '春'), ('summer', '夏 · 暮', '江南可采莲，莲叶何田田', '夏'),
                    ('autumn', '秋 · 午', '促织甚微细，哀音何动人', '秋'), ('winter', '冬 · 夜', '梅边灯火，雪落无声', '冬')]:
    add(Seg('06-' + n, 0.2, 3.15), c, s, sl)
for n, c, s, sl, a, b in [('swing', '小游戏 · 荡秋千', '荡到最低点蹬一下，越荡越高', '秋', 0.3, 7.0),
                          ('fish', '小游戏 · 隔岸垂钓', '蓄力抛竿，浮漂一沉就提', '钓', 0.4, 8.6),
                          ('lotus', '小游戏 · 泛舟采莲', '换水道采莲蓬，凑成「连生贵子」', '莲', 0.3, 5.6),
                          ('cricket', '小游戏 · 斗促织', '看准节奏环，芡草一撩就开牙', '促', 0.3, 6.0),
                          ('lion', '小游戏 · 鼓乐杂戏', '跟着锣鼓经，鬼脸孩子腾跃起舞', '戏', 0.3, 5.6),
                          ('hide', '小游戏 · 蒙眼捉人', '在整卷画里找出藏起来的孩子', '藏', 0.2, 9.4),
                          ('jianzi', '小游戏 · 梅下蹴鞠', '看准时机起脚，鞠不离足', '鞠', 0.6, 5.8)]:
    add(Seg('07-' + n, a, b), c, s, sl)
add(Seg('08-finale', 0.2, 9.4, crop=(6.2, 8.4, (330, 190, 1590, 899))), '一日行程，收成一卷中秋', '辰时荡秋千 … 亥时赏月，满园灯火', '月')
add(Seg('09-image', 0.3, 4.5, crop=(0.0, 1.2, (300, 170, 1620, 912))), '一键保存长卷', '分享给朋友', '印')
add(Card(5.5, 'end'))

starts = []; t = 0
for i, c in enumerate(T):
    starts.append(t); t += c.dur - (XF if i < len(T) - 1 else 0)
TOTAL = t
print('总长', round(TOTAL, 1), '秒，片段', len(T))
games_from = starts[[i for i, c in enumerate(T) if getattr(c, 'name', '') == '07-swing'][0]]
games_to = starts[[i for i, c in enumerate(T) if getattr(c, 'name', '') == '07-jianzi'][0]]
finale_t = starts[[i for i, c in enumerate(T) if getattr(c, 'name', '') == '08-finale'][0]]
subprocess.run([sys.executable, os.path.join(HERE, 'music.py'), str(TOTAL + 0.5), str(games_from), str(games_to), str(finale_t + 0.4), str(TOTAL - 5.0)], cwd=HERE, check=True)

# 字幕：同一行字幕跨段时不重复淡入（如「小游戏」系列各自不同，照常淡入淡出）
def render(tt):
    act = [(i, c) for i, c in enumerate(T) if starts[i] <= tt < starts[i] + c.dur]
    frames = []
    for i, c in act:
        lt = tt - starts[i]
        im = c.frame(lt)
        if c.cap:
            a = min(1, max(0, (lt - 0.35) / 0.35), max(0, (c.dur - lt - 0.2) / 0.3))
            im = caption(im, c.cap, c.sub, c.sl, a)
        fa = 1.0
        if i > 0 and lt < XF: fa = lt / XF
        frames.append((im, fa))
    if not frames: return Image.new('RGB', (W, H))
    im = frames[0][0]
    for f, a in frames[1:]: im = Image.blend(im, f, a)
    # 片头淡入、片尾淡出
    k = min(1, tt / 0.6, (TOTAL - tt) / 1.2)
    if k < 1: im = Image.blend(Image.new('RGB', (W, H)), im, max(0, k))
    return im

cmd = [FFMPEG, '-y', '-f', 'rawvideo', '-pix_fmt', 'rgb24', '-s', f'{W}x{H}', '-r', str(FPS), '-i', '-',
       '-i', os.path.join(HERE, 'music.wav'), '-c:v', 'libx264', '-preset', 'medium', '-crf', '19', '-pix_fmt', 'yuv420p',
       '-c:a', 'aac', '-b:a', '192k', '-shortest', '-movflags', '+faststart', OUT]
p = subprocess.Popen(cmd, stdin=subprocess.PIPE, stderr=subprocess.DEVNULL)
N = int(TOTAL * FPS)
for n in range(N):
    p.stdin.write(render(n / FPS).tobytes())
    if n % 300 == 0: print('frame', n, '/', N, flush=True)
p.stdin.close(); p.wait()
print('done', OUT, p.returncode)
