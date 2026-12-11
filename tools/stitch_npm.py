#!/usr/bin/env python3
"""
把台北故宫开放数据《宋苏汉臣长春百子图卷》的 17 段分段图拼成一整卷。

用法：
    python tools/stitch_npm.py 分段图目录 输出.jpg

分段图目录里放 00PAA.jpg … 00PAQ.jpg（IIIF full/full 原图，3058×2289）。
画卷从左到右依次是 PAQ、PAP … PAA（PAA 是卷首）。
相邻两段用 SIFT 特征配准（平移 + 微小旋转缩放），统一亮度后在重叠区中线羽化拼合，
最后裁去上下裱边，只留画心。
"""
import os
import sys

import cv2
import numpy as np

ORDER = [f'00PA{c}' for c in 'QPONMLKJIHGFEDCBA']


def imread(p):
    return cv2.imdecode(np.fromfile(p, dtype=np.uint8), cv2.IMREAD_COLOR)


def imwrite(p, img, q=92):
    ok, buf = cv2.imencode(os.path.splitext(p)[1], img, [cv2.IMWRITE_JPEG_QUALITY, q])
    buf.tofile(p)


def band(img):
    """画心所在的行范围：裱边是浅色（灰度 > 150），画心偏暗。"""
    g = cv2.cvtColor(img, cv2.COLOR_BGR2GRAY)
    w = g.shape[1]
    rm = np.median(g[:, w // 4: 3 * w // 4], axis=1)
    dark = rm < 150
    ys = np.where(dark[:2000])[0]
    # 取最长的一段连续暗行
    best, start = (0, 0), None
    for y in range(len(dark[:2000]) + 1):
        d = y < 2000 and dark[y]
        if d and start is None:
            start = y
        elif not d and start is not None:
            if y - start > best[1] - best[0]:
                best = (start, y)
            start = None
    return best


def match(a, b, sift, ba, bb):
    """返回把 b 坐标映射到 a 坐标的 2x3 矩阵（相似变换）。a 在左，b 在右。
    只在画心行内找特征：每张图底下都有同一张色卡和标签，会造成假匹配。"""
    ha, wa = a.shape[:2]
    hb, wb = b.shape[:2]
    ma = np.zeros((ha, wa), np.uint8); ma[ba[0] + 10:ba[1] - 10, wa // 4:] = 255
    mb = np.zeros((hb, wb), np.uint8); mb[bb[0] + 10:bb[1] - 10, :wb * 3 // 4] = 255
    ka, da = sift.detectAndCompute(cv2.cvtColor(a, cv2.COLOR_BGR2GRAY), ma)
    kb, db = sift.detectAndCompute(cv2.cvtColor(b, cv2.COLOR_BGR2GRAY), mb)
    fl = cv2.FlannBasedMatcher(dict(algorithm=1, trees=5), dict(checks=64))
    mm = fl.knnMatch(db, da, k=2)
    good = [m for m, n in mm if m.distance < 0.7 * n.distance]
    pb = np.float32([kb[m.queryIdx].pt for m in good])
    pa = np.float32([ka[m.trainIdx].pt for m in good])
    M, inl = cv2.estimateAffinePartial2D(pb, pa, method=cv2.RANSAC, ransacReprojThreshold=3.0, maxIters=5000)
    k = inl.ravel() > 0
    return M, int(k.sum()), len(good), pa[k], pb[k]


def edges(img, b):
    """画心上下边缘的采样点（列 x，边缘 y）。逐列找裱边→画心的亮度跳变。"""
    g = cv2.GaussianBlur(cv2.cvtColor(img, cv2.COLOR_BGR2GRAY), (0, 0), 2).astype(np.float32)
    h, w = g.shape
    top, bot = [], []
    for x in range(60, w - 60, 40):
        col = g[:, x - 10:x + 10].mean(1)
        d = np.diff(col)
        t0, t1 = b[0] - 40, b[0] + 40
        y = t0 + int(np.argmin(d[t0:t1]))      # 由亮变暗
        if col[y - 15] > 140 and col[y + 15] < 140:
            top.append((x, y + 0.5))
        u0, u1 = b[1] - 40, b[1] + 40
        y = u0 + int(np.argmax(d[u0:u1]))      # 由暗变亮
        if col[y + 15] > 140 and col[y - 15] < 140:
            bot.append((x, y + 0.5))
    return np.array(top, float), np.array(bot, float)


def solve_global(n, pairs, tops, bots):
    """每段一个相似变换 x' = a x - b y + tx, y' = b x + a y + ty（对参数线性）。
    约束：相邻段对应点重合；画心上边落在 y=0、下边落在 y=Hb（Hb 为未知量）。第 0 段 a=1, tx=0 固定尺度与位置。"""
    nv = 4 * n + 1  # 每段 (a,b,tx,ty) + Hb
    R, r = [], []

    def X(i, x, y):  # x' 的系数行
        row = np.zeros(nv); row[4 * i] = x; row[4 * i + 1] = -y; row[4 * i + 2] = 1; return row

    def Y(i, x, y):
        row = np.zeros(nv); row[4 * i] = y; row[4 * i + 1] = x; row[4 * i + 3] = 1; return row
    for (i, j, pa, pb) in pairs:
        sel = np.linspace(0, len(pa) - 1, min(len(pa), 300)).astype(int)
        for (xa, ya), (xb, yb) in zip(pa[sel], pb[sel]):
            R.append(X(i, xa, ya) - X(j, xb, yb)); r.append(0)
            R.append(Y(i, xa, ya) - Y(j, xb, yb)); r.append(0)
    we = 2.0
    for i in range(n):
        for (x, y) in tops[i]:
            R.append(Y(i, x, y) * we); r.append(0)
        for (x, y) in bots[i]:
            row = Y(i, x, y); row[-1] = -1; R.append(row * we); r.append(0)
    row = np.zeros(nv); row[0] = 1; R.append(row * 1000); r.append(1000)
    row = np.zeros(nv); row[2] = 1; R.append(row * 1000); r.append(0)
    sol, *_ = np.linalg.lstsq(np.array(R), np.array(r, float), rcond=None)
    G = []
    for i in range(n):
        a, b, tx, ty = sol[4 * i:4 * i + 4]
        G.append(np.array([[a, -b, tx], [b, a, ty], [0, 0, 1]]))
    return G, sol[-1]


def main():
    src, out = sys.argv[1], sys.argv[2]
    imgs = [imread(os.path.join(src, n + '.jpg')) for n in ORDER]
    bands = [band(im) for im in imgs]
    # 卷首、卷尾两段一侧是浅色裱绫，整行中值测不准：用其余各段的中位数
    good = [b for b in bands if b[1] - b[0] > 1500]
    med = (int(np.median([b[0] for b in good])), int(np.median([b[1] for b in good])))
    bands = [b if b[1] - b[0] > 1500 else med for b in bands]
    print('画心行范围', bands)
    sift = cv2.SIFT_create(nfeatures=12000)
    # 全局变换：第 0 张为基准
    pairs = []
    for i in range(1, len(imgs)):
        M, ninl, ng, pa, pb = match(imgs[i - 1], imgs[i], sift, bands[i - 1], bands[i])
        s = np.hypot(M[0, 0], M[1, 0]); ang = np.degrees(np.arctan2(M[1, 0], M[0, 0]))
        print(f'{ORDER[i - 1]} <- {ORDER[i]}  平移 ({M[0, 2]:.1f}, {M[1, 2]:.1f})  缩放 {s:.4f}  旋转 {ang:.3f}°  内点 {ninl}/{ng}')
        pairs.append((i - 1, i, pa, pb))
    eg = [edges(im, b) for im, b in zip(imgs, bands)]
    print('边缘采样点', [(len(t), len(b)) for t, b in eg])
    G, Hb = solve_global(len(imgs), pairs, [e[0] for e in eg], [e[1] for e in eg])
    print('画心高', round(Hb, 1))
    for (i, j, pa, pb) in pairs:
        A = (G[i] @ np.vstack([pa.T, np.ones(len(pa))]))[:2]; B = (G[j] @ np.vstack([pb.T, np.ones(len(pb))]))[:2]
        e = np.hypot(*(A - B))
        print(f'  {ORDER[i]}-{ORDER[j]} 配准残差 中位 {np.median(e):.2f}px  90% {np.percentile(e, 90):.2f}px')
    for i, (t, b) in enumerate(eg):
        yt = (G[i] @ np.vstack([t.T, np.ones(len(t))]))[1]; yb = (G[i] @ np.vstack([b.T, np.ones(len(b))]))[1]
        print(f'  {ORDER[i]} 上边 {yt.min():.1f}~{yt.max():.1f}  下边 {yb.min():.1f}~{yb.max():.1f}')
    # 画布范围
    corners = []
    for im, g in zip(imgs, G):
        h, w = im.shape[:2]
        c = np.array([[0, 0, 1], [w, 0, 1], [0, h, 1], [w, h, 1]], float).T
        corners.append((g @ c)[:2].T)
    allc = np.vstack(corners)
    x0, y0 = np.floor(allc.min(0)).astype(int)
    x1, y1 = np.ceil(allc.max(0)).astype(int)
    W, H = x1 - x0, y1 - y0
    print('画布', W, 'x', H)
    T = np.array([[1, 0, -x0], [0, 1, -y0], [0, 0, 1]], float)
    n = len(imgs)
    # 每段在画布上的列范围，按段局部变形，避免整幅画布 ×17 占满内存
    spans, Ls = [], []
    for i, (im, g) in enumerate(zip(imgs, G)):
        A = (T @ g)[:2]
        h, w = im.shape[:2]
        c = (A @ np.array([[0, 0, 1], [w, 0, 1], [0, h, 1], [w, h, 1]], float).T)
        bx0, bx1 = int(np.floor(c[0].min())), int(np.ceil(c[0].max()))
        spans.append((bx0, bx1)); Ls.append(A)

    def warp(i, img, interp=cv2.INTER_LANCZOS4):
        A = Ls[i].copy(); A[0, 2] -= spans[i][0]
        return cv2.warpAffine(img, A, (spans[i][1] - spans[i][0], H), flags=interp)

    masks = []
    for i, im in enumerate(imgs):
        h, w = im.shape[:2]
        m = np.zeros((h, w), np.float32)
        b0, b1 = bands[i]
        m[b0 + 6:b1 - 6, 8:w - 8] = 1
        masks.append(m)
    # 光照校正：每张照片左亮右暗（同一套灯位），按「每段一个增益 + 共用的水平线性渐变」拟合，
    # 让相邻两段在重叠区亮度一致；增益向 1 轻微约束，避免整卷越拼越暗
    xs_src = [np.tile(np.arange(im.shape[1], dtype=np.float32) / im.shape[1] - 0.5, (im.shape[0], 1)) for im in imgs]
    rowsA, rhs = [], []
    for i in range(1, n):
        l, r = max(spans[i - 1][0], spans[i][0]), min(spans[i - 1][1], spans[i][1])
        a = warp(i - 1, imgs[i - 1], cv2.INTER_LINEAR)[:, l - spans[i - 1][0]:r - spans[i - 1][0]].astype(np.float64)
        b = warp(i, imgs[i], cv2.INTER_LINEAR)[:, l - spans[i][0]:r - spans[i][0]].astype(np.float64)
        ma = warp(i - 1, masks[i - 1], cv2.INTER_LINEAR)[:, l - spans[i - 1][0]:r - spans[i - 1][0]]
        mb = warp(i, masks[i], cv2.INTER_LINEAR)[:, l - spans[i][0]:r - spans[i][0]]
        xa = warp(i - 1, xs_src[i - 1], cv2.INTER_LINEAR)[:, l - spans[i - 1][0]:r - spans[i - 1][0]]
        xb = warp(i, xs_src[i], cv2.INTER_LINEAR)[:, l - spans[i][0]:r - spans[i][0]]
        ov = (ma > 0.99) & (mb > 0.99)
        la = np.log(a[ov].mean(0)); lb = np.log(b[ov].mean(0))
        row = np.zeros(n + 1); row[i - 1] = 1; row[i] = -1; row[n] = xa[ov].mean() - xb[ov].mean()
        rowsA.append(row); rhs.append(lb - la)
    lam = 0.3
    for i in range(n):
        row = np.zeros(n + 1); row[i] = lam; rowsA.append(row); rhs.append(np.zeros(3))
    sol, *_ = np.linalg.lstsq(np.array(rowsA), np.array(rhs), rcond=None)
    lg, kk = sol[:n], sol[n]
    print('段增益', np.round(np.exp(lg), 3).tolist())
    print('水平渐变（每张从左到右的对数亮度差）', np.round(kk, 3).tolist())
    acc = np.zeros((H, W, 3), np.float32)
    wsum = np.zeros((H, W), np.float32)
    for i, im in enumerate(imgs):
        bx0, bx1 = spans[i]
        corr = np.exp(lg[i][None, None, :] + xs_src[i][..., None] * kk[None, None, :]).astype(np.float32)
        imc = np.clip(im.astype(np.float32) * corr, 0, 255)
        wi = warp(i, imc)
        wm = warp(i, masks[i], cv2.INTER_LINEAR)
        xs = np.arange(bx0, bx1, dtype=np.float32)
        wx = np.ones(bx1 - bx0, np.float32)
        if i > 0:
            pr = spans[i - 1][1]
            mid = (bx0 + pr) / 2; ramp = max(40.0, (pr - bx0) * 0.25)
            wx = np.minimum(wx, np.clip((xs - mid) / ramp + 0.5, 0, 1))
        if i < n - 1:
            nl = spans[i + 1][0]
            mid = (nl + bx1) / 2; ramp = max(40.0, (bx1 - nl) * 0.25)
            wx = np.minimum(wx, np.clip((mid - xs) / ramp + 0.5, 0, 1))
        wgt = wm * wx[None, :]
        acc[:, bx0:bx1] += wi * wgt[..., None]
        wsum[:, bx0:bx1] += wgt
        del wi, wm, imc
    res = acc / np.maximum(wsum, 1e-6)[..., None]
    valid = wsum > 0.5
    del acc
    # 上下：只留每列都有效的行
    cols_any = np.where(valid.any(0))[0]
    vv = valid[:, cols_any.min():cols_any.max() + 1]
    rr = np.where(vv.mean(1) > 0.999)[0]
    res = res[rr.min():rr.max() + 1]
    valid = valid[rr.min():rr.max() + 1]
    # 左右：卷首卷尾是浅色裱绫，只留画心（列中值偏暗）
    g = cv2.cvtColor(np.clip(res, 0, 255).astype(np.uint8), cv2.COLOR_BGR2GRAY)
    colmed = np.median(g, axis=0)
    dark = (colmed < 150) & (valid.mean(0) > 0.999)
    cc = np.where(dark)[0]
    res = res[:, cc.min():cc.max() + 1]
    res = np.clip(res, 0, 255).astype(np.uint8)
    imwrite(out, res)
    print('输出', out, res.shape[1], 'x', res.shape[0])


if __name__ == '__main__':
    main()
