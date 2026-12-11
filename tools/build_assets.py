#!/usr/bin/env python3
"""
百子图 · 素材构建脚本

用法（在 baizi-scroll 目录下）：
    python tools/build_assets.py                 # 用 source/ 里的免费预览图构建
    python tools/build_assets.py --hd 高清图.tif  # 用购买的高清原图构建（自动对齐）
    python tools/build_assets.py --hd 高清图.jpg --scale 2   # 高清输出倍率，默认 4
    python tools/build_assets.py --upscaled      # 用 assets/lovart/hd/ 里两张 AI 放大的预览图构建 4 倍高清
    python tools/build_assets.py --npm           # 现行底本：台北故宫开放数据《宋苏汉臣长春百子图》原图
                                                 # （先用 tools/stitch_npm.py 拼成 source/npm_stitched.jpg）

依赖：numpy、opencv-python-headless、pillow

旧底本（冷枚）以免费版拼接图（3446×689）为「世界坐标」。
--npm 模式：世界坐标取原图缩到高 345（约 5939×345），孩子大小与旧底本相当；
瓦片输出 1x、2x 和原图分辨率（约 4.89x）三级，前端按缩放自动选用最清晰的一级。
"""
import argparse
import json
import os
import sys

import cv2
import numpy as np
from PIL import Image

Image.MAX_IMAGE_PIXELS = None

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
WORLD_W, WORLD_H = 3446, 689
HALF = 1723
STRIP_W = 1024

# 主角（红衣童子）的手绘轮廓，世界坐标
HERO_POLY = [[1676, 230], [1683, 227], [1689, 227], [1693, 232], [1693, 242], [1689, 249], [1699, 251],
             [1705, 254], [1710, 261], [1714, 267], [1716, 274], [1718, 281], [1714, 286], [1710, 281],
             [1710, 290], [1713, 297], [1710, 302], [1710, 307], [1714, 313], [1720, 318], [1717, 322],
             [1707, 319], [1702, 313], [1698, 306], [1695, 301], [1689, 304], [1685, 310], [1681, 313],
             [1676, 311], [1680, 305], [1682, 298], [1676, 294], [1672, 286], [1674, 277], [1676, 269],
             [1672, 262], [1666, 264], [1661, 265], [1660, 261], [1666, 257], [1672, 252], [1676, 249],
             [1675, 245], [1675, 235]]
HERO_BOX = (1652, 220, 74, 108)

# 用 GrabCut 抠出的小游戏精灵（世界坐标矩形）
GRAB_SPRITES = {
    'lion': (95, 140, 215, 170),
    'boat': (2935, 285, 312, 190),
}



def imread(path):
    """支持中文路径的读取"""
    return cv2.imdecode(np.fromfile(path, dtype=np.uint8), cv2.IMREAD_UNCHANGED)


def imwrite(path, img, params=None):
    """支持中文路径的写入"""
    ext = os.path.splitext(path)[1]
    ok, buf = cv2.imencode(ext, img, params or [])
    if not ok:
        raise IOError('无法编码 ' + path)
    buf.tofile(path)


def log(*a):
    print('[build]', *a, flush=True)


# ---------------------------------------------------------------- 底图来源

def load_free(raw=False):
    p0 = os.path.join(ROOT, 'source', 'yfshuhua_preview_0.jpg')
    p1 = os.path.join(ROOT, 'source', 'yfshuhua_preview_1.jpg')
    a = cv2.rotate(imread(p0), cv2.ROTATE_90_COUNTERCLOCKWISE)
    b = cv2.rotate(imread(p1), cv2.ROTATE_90_COUNTERCLOCKWISE)
    full = np.hstack([a, b])
    assert full.shape[:2] == (WORLD_H, WORLD_W), full.shape
    clean = remove_watermark(full)
    return (clean, full) if raw else clean


def load_upscaled(paths, scale):
    """两张 AI 放大的预览图（与免费版同构图、带同样水印）：缩放到世界×scale 并拼接，
    在高清分辨率上提取水印笔画蒙版并修补。"""
    parts = [cv2.rotate(imread(p), cv2.ROTATE_90_COUNTERCLOCKWISE) for p in paths]
    W, H = WORLD_W * scale, WORLD_H * scale
    half = HALF * scale
    parts = [cv2.resize(pt, (half, H), interpolation=cv2.INTER_AREA if pt.shape[0] > H else cv2.INTER_CUBIC) for pt in parts]
    # 两半的水印位置、字形完全相同：取两半「相对局部中值都变暗」的像素，得到清晰的笔画蒙版
    x0, x1, y0, y1 = [v * scale for v in (130, 232, 60, 632)]

    def ratio(img):
        g = cv2.cvtColor(img, cv2.COLOR_BGR2GRAY)
        med = cv2.medianBlur(g, 8 * scale - 1).astype(np.float32) + 1
        return g.astype(np.float32) / med
    crops = [pt[y0:y1, x0:x1] for pt in parts]
    r = np.maximum(ratio(crops[0]), ratio(crops[1]))
    m = ((1 - r) > 0.3).astype(np.uint8)
    m = cv2.morphologyEx(m, cv2.MORPH_OPEN, np.ones((2, 2), np.uint8))
    m = cv2.dilate(m, cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (scale + 1 | 1, scale + 1 | 1)))
    soft = np.clip(cv2.GaussianBlur(m.astype(np.float32), (0, 0), scale * 0.35) * 1.3, 0, 1)[..., None]
    for pt in parts:
        c = pt[y0:y1, x0:x1]
        inp = cv2.inpaint(c, m * 255, 2 * scale, cv2.INPAINT_TELEA).astype(np.float32)
        src = c.astype(np.float32)
        # 给修补处补一点绢纹（取 4 世界像素外的细节，避免平涂感）
        hp = src - cv2.GaussianBlur(src, (0, 0), scale * 0.8)
        hpn = np.roll(hp, 4 * scale, axis=0) * (1 - np.roll(m, 4 * scale, axis=0)[..., None])
        res = inp + hpn * 0.6
        pt[y0:y1, x0:x1] = np.clip(src * (1 - soft) + res * soft, 0, 255).astype(np.uint8)
    out = np.hstack(parts)
    log('放大图已拼接并去水印，输出尺寸', W, 'x', H)
    return np.clip(out, 0, 255).astype(np.uint8)


def remove_watermark(full):
    """两半预览的水印位置相同：在两半中都「变暗」的细笔画就是水印。"""
    g = cv2.cvtColor(full, cv2.COLOR_BGR2GRAY).astype(np.float32)
    med = cv2.medianBlur(g.astype(np.uint8), 9).astype(np.float32)
    dk, br = med - g, g - med
    dkb = np.minimum(dk[:, :HALF], dk[:, HALF:])
    brb = np.minimum(br[:, :HALF], br[:, HALF:])
    x0, x1, y0, y1 = 148, 214, 78, 614
    core = np.zeros(dkb.shape, np.uint8)
    core[y0:y1, x0:x1] = dkb[y0:y1, x0:x1] > 6
    near = cv2.dilate(core, np.ones((5, 5), np.uint8))
    halo = np.zeros_like(core)
    halo[y0:y1, x0:x1] = brb[y0:y1, x0:x1] > 7
    m = np.maximum(cv2.dilate(core, np.ones((3, 3), np.uint8)), halo & near)
    out = full.astype(np.float32).copy()
    mm = cv2.GaussianBlur(m.astype(np.float32), (0, 0), 0.8)[..., None]
    for off in (0, HALF):
        part = full[:, off:off + HALF].copy()
        inp = cv2.inpaint(part, m * 255, 3, cv2.INPAINT_TELEA).astype(np.float32)
        src = part.astype(np.float32)
        hp = src - cv2.GaussianBlur(src, (0, 0), 2)
        res = inp + np.roll(hp, 30, axis=1) * 0.8 * (m[..., None] > 0)
        out[:, off:off + HALF] = src * (1 - mm) + res * mm
    log('水印已去除')
    return out


def load_hd(path, scale, reference):
    log('读取高清图', path)
    im = Image.open(path)
    if im.mode not in ('RGB', 'L'):
        im = im.convert('RGB')
    hd = cv2.cvtColor(np.asarray(im), cv2.COLOR_RGB2BGR)
    del im
    # 选方向：与免费版比较，取误差最小的
    cands = {'0': hd}
    if hd.shape[0] > hd.shape[1]:
        cands = {'cw': cv2.rotate(hd, cv2.ROTATE_90_CLOCKWISE), 'ccw': cv2.rotate(hd, cv2.ROTATE_90_COUNTERCLOCKWISE)}
    else:
        cands['180'] = None
    ref_g = cv2.cvtColor(reference, cv2.COLOR_BGR2GRAY).astype(np.float32)
    best = None
    for k, v in cands.items():
        img = cv2.rotate(hd, cv2.ROTATE_180) if v is None else v
        small = cv2.resize(img, (WORLD_W, WORLD_H), interpolation=cv2.INTER_AREA)
        err = float(np.mean(np.abs(cv2.cvtColor(small, cv2.COLOR_BGR2GRAY).astype(np.float32) - ref_g)))
        log('  方向', k, '误差', round(err, 2))
        if best is None or err < best[0]:
            best = (err, img, small)
    _, hd, small = best
    # 仿射对齐（ECC），把高清图映射到世界坐标
    warp = np.eye(2, 3, dtype=np.float32)
    try:
        crit = (cv2.TERM_CRITERIA_EPS | cv2.TERM_CRITERIA_COUNT, 200, 1e-6)
        a = cv2.GaussianBlur(ref_g, (0, 0), 1.5)
        b = cv2.GaussianBlur(cv2.cvtColor(small, cv2.COLOR_BGR2GRAY).astype(np.float32), (0, 0), 1.5)
        _, warp = cv2.findTransformECC(a, b, warp, cv2.MOTION_AFFINE, crit, None, 5)
        log('  对齐矩阵', np.round(warp, 4).tolist())
    except cv2.error as e:
        log('  对齐失败，按整体缩放处理：', e)
    sx = hd.shape[1] / WORLD_W
    sy = hd.shape[0] / WORLD_H
    # warp 把世界坐标 (x,y) 映射到 small 坐标；换算到高清像素坐标，再映射到输出像素
    M = warp.astype(np.float64).copy()
    M[0] *= sx
    M[1] *= sy
    S = np.array([[1 / scale, 0, 0], [0, 1 / scale, 0], [0, 0, 1]])
    M3 = np.vstack([M, [0, 0, 1]]) @ S
    out = cv2.warpAffine(hd, M3[:2], (WORLD_W * scale, WORLD_H * scale),
                         flags=cv2.INTER_AREA | cv2.WARP_INVERSE_MAP, borderMode=cv2.BORDER_REFLECT)
    log('高清图已对齐，输出尺寸', out.shape[1], 'x', out.shape[0])
    return out


# ---------------------------------------------------------------- 抠图

def poly_mask(poly, box, s):
    x, y, w, h = box
    m = np.zeros((int(h * s * 4), int(w * s * 4)), np.uint8)
    pts = np.round((np.array(poly, np.float64) - [x, y]) * s * 4).astype(np.int32)
    cv2.fillPoly(m, [pts], 255)
    return cv2.resize(m, (int(w * s), int(h * s)), interpolation=cv2.INTER_AREA)


def grabcut(img, box, s, pad=12, init_mask=None):
    x, y, w, h = box
    X, Y = int((x - pad) * s), int((y - pad) * s)
    W, H = int((w + 2 * pad) * s), int((h + 2 * pad) * s)
    sub = img[Y:Y + H, X:X + W].copy()
    up = 3 if s < 2 else 1
    big = cv2.resize(sub, None, fx=up, fy=up, interpolation=cv2.INTER_CUBIC) if up > 1 else sub
    m = np.zeros(big.shape[:2], np.uint8)
    bgd = np.zeros((1, 65), np.float64)
    fgd = np.zeros((1, 65), np.float64)
    rect = (int(pad * s * up), int(pad * s * up), int(w * s * up), int(h * s * up))
    cv2.grabCut(big, m, rect, bgd, fgd, 6, cv2.GC_INIT_WITH_RECT)
    a = np.where((m == 1) | (m == 3), 255, 0).astype(np.uint8)
    k = max(3, int(3 * up * s) | 1)
    a = cv2.morphologyEx(a, cv2.MORPH_OPEN, np.ones((k, k), np.uint8))
    a = cv2.morphologyEx(a, cv2.MORPH_CLOSE, np.ones((k * 2 + 1, k * 2 + 1), np.uint8))
    n, lab, st, _ = cv2.connectedComponentsWithStats(a)
    if n > 1:
        keep = 1 + int(np.argmax(st[1:, 4]))
        a = np.where(lab == keep, 255, 0).astype(np.uint8)
    a = cv2.resize(a, (W, H), interpolation=cv2.INTER_AREA)
    return sub, a, (x - pad, y - pad, w + 2 * pad, h + 2 * pad)


def save_rgba(path, bgr, alpha):
    rgba = np.dstack([bgr, alpha])
    imwrite(path, rgba, [cv2.IMWRITE_PNG_COMPRESSION, 9])


def crop_world(img, box, s):
    x, y, w, h = box
    return img[int(y * s):int((y + h) * s), int(x * s):int((x + w) * s)]



def textured_fill(img, mask, radius, silk):
    """先 Telea 修补出大色块，再叠上纯绢底的纹理（高频），避免一团糊或带入别处线条。"""
    inp = cv2.inpaint(img, mask, radius, cv2.INPAINT_TELEA).astype(np.float32)
    src = img.astype(np.float32)
    sig = max(1.5, radius / 3)
    s = silk.astype(np.float32)
    shp = s - cv2.GaussianBlur(s, (0, 0), sig)
    reps = (img.shape[0] // shp.shape[0] + 1, img.shape[1] // shp.shape[1] + 1, 1)
    tex = np.tile(shp, reps)[:img.shape[0], :img.shape[1]]
    m = (mask > 0).astype(np.float32)
    low = cv2.GaussianBlur(inp, (0, 0), sig)
    res = low + tex
    mm = cv2.GaussianBlur(m, (0, 0), 1.0)[..., None]
    return np.clip(src * (1 - mm) + res * mm, 0, 255).astype(np.uint8)


SILK_RECT = (2930, 70, 320, 160)  # 画中空白绢面（世界坐标 x, y, w, h）


def silk_tile(img, s):
    """画中空白绢面，做成上下左右镜像的无缝纹理。"""
    x, y, w, h = SILK_RECT
    silk = img[int(y * s):int((y + h) * s), int(x * s):int((x + w) * s)].copy()
    m = np.hstack([silk, cv2.flip(silk, 1)])
    return np.vstack([m, cv2.flip(m, 0)])


# ---------------------------------------------------------------- 主流程

def read_kids():
    kids = []
    with open(os.path.join(ROOT, 'tools', 'kids.txt'), encoding='utf-8') as f:
        for line in f:
            line = line.strip()
            if not line or line.startswith('#'):
                continue
            x, y, g = line.split()[:3]
            kids.append({'id': len(kids), 'x': int(x), 'y': int(y), 'g': g})
    return kids


def kid_mask(kids, s, shape):
    """每个孩子一个「头圆 + 身体椭圆」的近似遮罩，用于生成『空场』底图。"""
    m = np.zeros(shape[:2], np.uint8)
    for k in kids:
        cx, cy = k['x'] * s, k['y'] * s
        cv2.circle(m, (int(cx), int(cy)), int(14 * s), 255, -1)
        cv2.ellipse(m, (int(cx), int(cy + 34 * s)), (int(24 * s), int(44 * s)), 0, 0, 360, 255, -1)
    return m


# 每个孩子的抠图精灵（透明）+「只去掉这个孩子」的底图块，供画卷中 NPC 动作、小游戏观众使用
KID_BOX = (-32, -22, 64, 112)  # 相对头部中心 (x, y, w, h)
KID_PRIOR = (36, 28, 52)        # 身体椭圆：中心在头下 dy，半轴 (ax, ay)


def cut_kids(img, kids, s, silk):
    bx, by, bw, bh = KID_BOX
    cw, ch = int(bw * s), int(bh * s)
    cols = 10
    rows = (len(kids) + cols - 1) // cols
    spr = np.zeros((rows * ch, cols * cw, 4), np.uint8)
    und = np.zeros((rows * ch, cols * cw, 3), np.uint8)
    pad = 10
    Hh, Ww = img.shape[:2]
    for k in kids:
        X0 = int((k['x'] + bx - pad) * s); Y0 = int((k['y'] + by - pad) * s)
        X1 = X0 + int((bw + 2 * pad) * s); Y1 = Y0 + int((bh + 2 * pad) * s)
        cx0, cy0, cx1, cy1 = max(0, X0), max(0, Y0), min(Ww, X1), min(Hh, Y1)
        crop = np.zeros((Y1 - Y0, X1 - X0, 3), np.uint8)
        crop[cy0 - Y0:cy1 - Y0, cx0 - X0:cx1 - X0] = img[cy0:cy1, cx0:cx1]
        up = 1 if s >= 2 else 2
        big = cv2.resize(crop, None, fx=up, fy=up, interpolation=cv2.INTER_CUBIC) if up > 1 else crop.copy()
        u = up * s
        hx, hy = (k['x'] - (k['x'] + bx - pad)) * u, (k['y'] - (k['y'] + by - pad)) * u
        m = np.full(big.shape[:2], cv2.GC_BGD, np.uint8)
        # 可能前景：头圆 + 身体椭圆（略放大）
        pdy, pax, pay = KID_PRIOR
        cv2.ellipse(m, (int(hx), int(hy + pdy * u)), (int(pax * u), int(pay * u)), 0, 0, 360, cv2.GC_PR_FGD, -1)
        cv2.circle(m, (int(hx), int(hy)), int(17 * u), cv2.GC_PR_FGD, -1)
        # 邻近孩子的头部：确定背景
        for o in kids:
            if o is k:
                continue
            ox, oy = (o['x'] - k['x']) * u + hx, (o['y'] - k['y']) * u + hy
            if abs(ox - hx) < 80 * u and abs(oy - hy) < 120 * u:
                cv2.circle(m, (int(ox), int(oy)), int(9 * u), cv2.GC_BGD, -1)
        # 确定前景：脸部中心和躯干中线
        cv2.circle(m, (int(hx), int(hy)), int(7 * u), cv2.GC_FGD, -1)
        cv2.ellipse(m, (int(hx), int(hy + 30 * u)), (int(7 * u), int(14 * u)), 0, 0, 360, cv2.GC_FGD, -1)
        bgd = np.zeros((1, 65), np.float64); fgd = np.zeros((1, 65), np.float64)
        try:
            cv2.grabCut(big, m, None, bgd, fgd, 5, cv2.GC_INIT_WITH_MASK)
        except cv2.error:
            pass
        a = np.where((m == 1) | (m == 3), 255, 0).astype(np.uint8)
        kk = max(3, int(1.5 * u) | 1)
        a = cv2.morphologyEx(a, cv2.MORPH_OPEN, np.ones((kk, kk), np.uint8))
        a = cv2.morphologyEx(a, cv2.MORPH_CLOSE, np.ones((kk * 2 + 1, kk * 2 + 1), np.uint8))
        n, lab, st, _ = cv2.connectedComponentsWithStats(a)
        if n > 1:
            core = lab[int(hy), int(hx)]
            keep = core if core > 0 else 1 + int(np.argmax(st[1:, 4]))
            a = np.where(lab == keep, 255, 0).astype(np.uint8)
            # 填洞
            ff = a.copy(); h2, w2 = ff.shape
            mask = np.zeros((h2 + 2, w2 + 2), np.uint8)
            cv2.floodFill(ff, mask, (0, 0), 255)
            a = a | cv2.bitwise_not(ff)
        a = cv2.resize(a, (crop.shape[1], crop.shape[0]), interpolation=cv2.INTER_AREA)
        a = cv2.GaussianBlur(a, (0, 0), 0.5 * s)
        # 底图：去掉这个孩子（遮罩外扩，留出动作余量）
        hole = cv2.dilate((a > 30).astype(np.uint8) * 255, cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (int(5 * s) | 1, int(5 * s) | 1)))
        filled = textured_fill(crop, hole, int(5 * s), silk)
        P = int(pad * s)
        r, c = divmod(k['id'], cols)
        spr[r * ch:(r + 1) * ch, c * cw:(c + 1) * cw] = np.dstack([crop, a])[P:P + ch, P:P + cw]
        und[r * ch:(r + 1) * ch, c * cw:(c + 1) * cw] = filled[P:P + ch, P:P + cw]
    # 每个孩子脚底在格子里的高度（世界单位，自格子顶起算）：小游戏里把抠图孩子「站」在地上
    feet = []
    for k in kids:
        r, c = divmod(k['id'], cols)
        al = spr[r * ch:(r + 1) * ch, c * cw:(c + 1) * cw, 3]
        rows_on = np.where((al > 100).sum(1) > max(2, cw * 0.02))[0]
        feet.append(round(float(rows_on.max() + 1) / s, 1) if len(rows_on) else bh)
    imwrite(os.path.join(ROOT, 'assets', 'kids-sprites.webp'), spr, [cv2.IMWRITE_WEBP_QUALITY, 90])
    imwrite(os.path.join(ROOT, 'assets', 'kids-under.jpg'), und, [cv2.IMWRITE_JPEG_QUALITY, 88])
    log('孩子抠图完成：', len(kids), '个')
    return {'sprites': 'assets/kids-sprites.webp', 'under': 'assets/kids-under.jpg', 'cols': cols,
            'cw': cw, 'ch': ch, 'box': list(KID_BOX), 'scale': s, 'foot': feet}


def write_levels(img, scale, out_dir, scales=None):
    """scales：各级倍率；缺省为 1, 2, 4 … 直到 scale。最高一级就是 img 本身（可为非整数倍率）。"""
    if scales is None:
        scales, lv = [], 1
        while lv <= scale:
            scales.append(lv); lv *= 2
    levels = []
    for lv in scales:
        if abs(lv - scale) < 1e-6:
            cur = img
        else:
            cur = cv2.resize(img, (round(WORLD_W * lv), round(WORLD_H * lv)), interpolation=cv2.INTER_AREA)
        sx = cur.shape[1] / WORLD_W  # 实际每世界单位像素
        tag = str(lv) if float(lv).is_integer() else 'N'
        strips = []
        for i, x in enumerate(range(0, cur.shape[1], STRIP_W)):
            w = min(STRIP_W, cur.shape[1] - x)
            name = f'L{tag}_{i}.jpg'
            imwrite(os.path.join(out_dir, name), cur[:, x:x + w], [cv2.IMWRITE_JPEG_QUALITY, 88])
            strips.append({'x': round(x / sx, 3), 'w': round(w / sx, 3), 'src': f'assets/painting/{name}'})
        levels.append({'scale': round(sx, 4), 'strips': strips})
        log(f'  第 {lv:g}x 级：{len(strips)} 条瓦片')
    return levels


def main():
    ap = argparse.ArgumentParser(description='构建百子图素材')
    ap.add_argument('--hd', help='高清原图路径（TIF/JPG）')
    ap.add_argument('--scale', type=int, default=4, choices=[1, 2, 4, 8], help='高清输出倍率')
    ap.add_argument('--npm', action='store_true', help='用故宫开放数据原图（source/npm_stitched.jpg）构建')
    ap.add_argument('--upscaled', nargs='*', metavar='IMG',
                    help='两张放大后的预览图（顺序同 source/），缺省为 assets/lovart/hd/preview_{0,1}_up.jpg')
    args = ap.parse_args()
    if args.npm:
        return main_npm()

    free = load_free()
    if args.upscaled is not None:
        paths = args.upscaled or [os.path.join(ROOT, 'assets', 'lovart', 'hd', f'preview_{i}_up.jpg') for i in (0, 1)]
        img = load_upscaled(paths, args.scale)
        scale = args.scale
        args.hd = 'upscaled'
    elif args.hd:
        img = load_hd(args.hd, args.scale, free)
        scale = args.scale
    else:
        img = free
        scale = 1
    s = scale
    kids = read_kids()

    pdir = os.path.join(ROOT, 'assets', 'painting')
    sdir = os.path.join(ROOT, 'assets', 'sprites')
    os.makedirs(pdir, exist_ok=True)
    os.makedirs(sdir, exist_ok=True)
    for d in (pdir,):
        for f in os.listdir(d):
            if f.startswith('L') and f.endswith('.jpg'):
                os.remove(os.path.join(d, f))

    sprites = {}

    # 主角：手绘轮廓 ∪（GrabCut ∩ 轮廓外扩）
    sub, gc, gbox = grabcut(img, HERO_BOX, s, pad=6)
    pm = poly_mask(HERO_POLY, gbox, s)
    pm = cv2.resize(pm, (gc.shape[1], gc.shape[0]))
    near = cv2.dilate(pm, np.ones((int(5 * s) | 1, int(5 * s) | 1), np.uint8))
    core = cv2.erode(pm, np.ones((int(2 * s) | 1, int(2 * s) | 1), np.uint8))
    hero_a = np.maximum(np.minimum(gc, near), core)
    hero_a = cv2.GaussianBlur(hero_a, (0, 0), 0.6 * s)
    save_rgba(os.path.join(sdir, 'hero.png'), sub, hero_a)
    sprites['hero'] = {'src': 'assets/sprites/hero.png', 'x': gbox[0], 'y': gbox[1], 'w': gbox[2], 'h': gbox[3],
                       'footX': 1696, 'footY': 318, 'hipY': 292, 'splitX': 1694}

    # 主角离开原位：把原位置修补成空地
    hx, hy, hw, hh = HERO_BOX
    region = (hx - 20, hy - 20, hw + 40, hh + 40)
    rx, ry, rw, rh = [int(v * s) for v in region]
    full_hero = np.zeros(img.shape[:2], np.uint8)
    gx, gy = int(gbox[0] * s), int(gbox[1] * s)
    full_hero[gy:gy + hero_a.shape[0], gx:gx + hero_a.shape[1]] = (hero_a > 20) * 255
    full_hero = cv2.dilate(full_hero, np.ones((int(5 * s) | 1, int(5 * s) | 1), np.uint8))
    patch = img[ry:ry + rh, rx:rx + rw].copy()
    img[ry:ry + rh, rx:rx + rw] = textured_fill(patch, full_hero[ry:ry + rh, rx:rx + rw], int(6 * s), silk_tile(img, s))
    log('主角已抠出，原位已修补')

    for name, box in GRAB_SPRITES.items():
        sub, a, gb = grabcut(img, box, s)
        a = cv2.GaussianBlur(a, (0, 0), 0.6 * s)
        save_rgba(os.path.join(sdir, f'{name}.png'), sub, a)
        sprites[name] = {'src': f'assets/sprites/{name}.png', 'x': gb[0], 'y': gb[1], 'w': gb[2], 'h': gb[3]}
        log('精灵', name, '完成')

    # 分级瓦片
    levels = write_levels(img, scale, pdir)

    # 空场底图（孩子位置修补掉），点击孩子跳动时垫在下面
    base1 = img if s == 1 else cv2.resize(img, (WORLD_W, WORLD_H), interpolation=cv2.INTER_AREA)
    km = kid_mask(kids, 1, base1.shape)
    empty = textured_fill(base1, km, 7, silk_tile(base1, 1))
    imwrite(os.path.join(pdir, 'empty.jpg'), empty, [cv2.IMWRITE_JPEG_QUALITY, 85])

    # 小地图
    mini = cv2.resize(base1, (1200, 240), interpolation=cv2.INTER_AREA)
    imwrite(os.path.join(pdir, 'mini.jpg'), mini, [cv2.IMWRITE_JPEG_QUALITY, 82])

    # 绢底纹理（小游戏背景平铺用）
    imwrite(os.path.join(pdir, 'silk.jpg'), silk_tile(base1, 1), [cv2.IMWRITE_JPEG_QUALITY, 85])

    # 孩子图鉴图集
    ats = min(s, 2)
    src_a = img if ats == s else cv2.resize(img, (WORLD_W * ats, WORLD_H * ats), interpolation=cv2.INTER_AREA)
    cw, ch = 60, 84
    out_w, out_h = 120, 168
    cols = 10
    rows = (len(kids) + cols - 1) // cols
    atlas = np.zeros((rows * out_h, cols * out_w, 3), np.uint8)
    for k in kids:
        x0 = k['x'] - cw // 2
        y0 = k['y'] - 18
        x0 = min(max(0, x0), WORLD_W - cw)
        y0 = min(max(0, y0), WORLD_H - ch)
        c = src_a[int(y0 * ats):int((y0 + ch) * ats), int(x0 * ats):int((x0 + cw) * ats)]
        c = cv2.resize(c, (out_w, out_h), interpolation=cv2.INTER_CUBIC)
        r, cidx = divmod(k['id'], cols)
        atlas[r * out_h:(r + 1) * out_h, cidx * out_w:(cidx + 1) * out_w] = c
        k['crop'] = [x0, y0, cw, ch]
    imwrite(os.path.join(ROOT, 'assets', 'kids-atlas.jpg'), atlas, [cv2.IMWRITE_JPEG_QUALITY, 86])
    kid_cut = cut_kids(img, kids, s, silk_tile(img, s))

    manifest = {
        'world': {'w': WORLD_W, 'h': WORLD_H},
        'hd': bool(args.hd),
        'levels': levels,
        'empty': 'assets/painting/empty.jpg',
        'mini': 'assets/painting/mini.jpg',
        'silk': 'assets/painting/silk.jpg',
        'sprites': sprites,
        'atlas': {'src': 'assets/kids-atlas.jpg', 'cols': cols, 'cw': out_w, 'ch': out_h},
        'kidCut': kid_cut,
        'kids': kids,
    }
    os.makedirs(os.path.join(ROOT, 'data'), exist_ok=True)
    with open(os.path.join(ROOT, 'data', 'assets.js'), 'w', encoding='utf-8') as f:
        f.write('// 由 tools/build_assets.py 生成，请勿手改\n')
        f.write('window.BAIZI_ASSETS = ')
        json.dump(manifest, f, ensure_ascii=False, separators=(',', ':'))
        f.write(';\n')
    log('完成：', len(kids), '个孩子，', len(levels), '级底图')


# ---------------------------------------------------------------- 故宫原图（现行底本）

NPM_WORLD_H = 345
NPM_SILK = (1000, 10, 160, 80)          # 冬景院墙上方的空白绢面
NPM_BOAT = (3486, 138, 210, 112)        # 荷塘里的采莲船（连船上的孩子）
NPM_KID_BOX = (-36, -26, 72, 132)
NPM_KID_PRIOR = (46, 30, 62)
NPM_KID_SCALE = 3                       # 孩子抠图精灵的倍率（原图约 4.9 倍，精灵图集太大手机吃不消）


def main_npm():
    global WORLD_W, WORLD_H, SILK_RECT, KID_BOX, KID_PRIOR
    src = imread(os.path.join(ROOT, 'source', 'npm_stitched.jpg'))
    H0, W0 = src.shape[:2]
    WORLD_H = NPM_WORLD_H
    s = H0 / WORLD_H
    WORLD_W = int(W0 // s)
    img = src[:, :int(round(WORLD_W * s))]
    SILK_RECT, KID_BOX, KID_PRIOR = NPM_SILK, NPM_KID_BOX, NPM_KID_PRIOR
    log('故宫原图', W0, 'x', H0, '→ 世界', WORLD_W, 'x', WORLD_H, '倍率', round(s, 4))
    kids = read_kids()

    pdir = os.path.join(ROOT, 'assets', 'painting')
    sdir = os.path.join(ROOT, 'assets', 'sprites')
    os.makedirs(pdir, exist_ok=True)
    os.makedirs(sdir, exist_ok=True)
    for f in os.listdir(pdir):
        if f.startswith('L') and f.endswith('.jpg'):
            os.remove(os.path.join(pdir, f))

    # 主角沿用分件主角（hero-rig），这里只保留旧精灵的条目作退路
    sprites = {}
    old = os.path.join(ROOT, 'data', 'assets.js')
    if os.path.exists(old):
        txt = open(old, encoding='utf-8').read()
        prev = json.loads(txt[txt.index('{'):txt.rindex('}') + 1])
        if 'hero' in prev.get('sprites', {}):
            sprites['hero'] = prev['sprites']['hero']

    sub, a, gb = grabcut(img, NPM_BOAT, s)
    a = cv2.GaussianBlur(a, (0, 0), 0.6 * s)
    save_rgba(os.path.join(sdir, 'boat.png'), sub, a)
    sprites['boat'] = {'src': 'assets/sprites/boat.png', 'x': gb[0], 'y': gb[1], 'w': gb[2], 'h': gb[3]}
    log('精灵 boat 完成')

    levels = write_levels(img, s, pdir, scales=[1, 2, s])

    base1 = cv2.resize(img, (WORLD_W, WORLD_H), interpolation=cv2.INTER_AREA)
    km = kid_mask(kids, 1, base1.shape)
    empty = textured_fill(base1, km, 7, silk_tile(base1, 1))
    imwrite(os.path.join(pdir, 'empty.jpg'), empty, [cv2.IMWRITE_JPEG_QUALITY, 85])
    mw = 1800
    mini = cv2.resize(base1, (mw, round(mw * WORLD_H / WORLD_W)), interpolation=cv2.INTER_AREA)
    imwrite(os.path.join(pdir, 'mini.jpg'), mini, [cv2.IMWRITE_JPEG_QUALITY, 84])
    imwrite(os.path.join(pdir, 'silk.jpg'), silk_tile(base1, 1), [cv2.IMWRITE_JPEG_QUALITY, 85])

    ks = NPM_KID_SCALE
    img3 = cv2.resize(img, (WORLD_W * ks, WORLD_H * ks), interpolation=cv2.INTER_AREA)
    # 图鉴卡片：头部为中心的 64×90 世界单位
    cw, ch = 64, 90
    out_w, out_h = 120, 168
    cols = 10
    rows = (len(kids) + cols - 1) // cols
    atlas = np.zeros((rows * out_h, cols * out_w, 3), np.uint8)
    for k in kids:
        x0 = min(max(0, k['x'] - cw // 2), WORLD_W - cw)
        y0 = min(max(0, k['y'] - 20), WORLD_H - ch)
        c = img3[int(y0 * ks):int((y0 + ch) * ks), int(x0 * ks):int((x0 + cw) * ks)]
        c = cv2.resize(c, (out_w, out_h), interpolation=cv2.INTER_AREA)
        r, cidx = divmod(k['id'], cols)
        atlas[r * out_h:(r + 1) * out_h, cidx * out_w:(cidx + 1) * out_w] = c
        k['crop'] = [x0, y0, cw, ch]
    imwrite(os.path.join(ROOT, 'assets', 'kids-atlas.jpg'), atlas, [cv2.IMWRITE_JPEG_QUALITY, 88])
    kid_cut = cut_kids(img3, kids, ks, silk_tile(img3, ks))

    manifest = {
        'world': {'w': WORLD_W, 'h': WORLD_H},
        'hd': True,
        'source': 'npm',
        'levels': levels,
        'empty': 'assets/painting/empty.jpg',
        'mini': 'assets/painting/mini.jpg',
        'silk': 'assets/painting/silk.jpg',
        'sprites': sprites,
        'atlas': {'src': 'assets/kids-atlas.jpg', 'cols': cols, 'cw': out_w, 'ch': out_h},
        'kidCut': kid_cut,
        'kids': kids,
    }
    with open(os.path.join(ROOT, 'data', 'assets.js'), 'w', encoding='utf-8') as f:
        f.write('// 由 tools/build_assets.py 生成，请勿手改\n')
        f.write('window.BAIZI_ASSETS = ')
        json.dump(manifest, f, ensure_ascii=False, separators=(',', ':'))
        f.write(';\n')
    log('完成：', len(kids), '个孩子，', len(levels), '级底图')


if __name__ == '__main__':
    sys.exit(main())
