#!/usr/bin/env python3
"""
新版（《长春百子图》）分件角色：把 lovart 分件（assets/lovart/v4/<名字>/rig.json + 分件 PNG）
整理成前端用的 data/actors-npm.js，并生成每个角色的羽化补底 under.png。

用法（在 baizi-scroll 目录下）：python tools/build_actors.py
"""
import json
import os

import cv2
import numpy as np
from PIL import Image

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
V4 = os.path.join(ROOT, 'assets', 'lovart', 'v4')

# 每个角色的动作类型与台词
STYLE = {
    'chase-white': ('run', ['追不上我～', '快来抢呀！', '这个给你看！']),
    'chase-dark': ('run', ['别跑！', '等等我！', '我追上你啦！']),
    'mask': ('dance', ['咚咚咚，看我跳！', '我是鬼脸大将军！', '再敲快些！']),
    'fan': ('swat', ['蝴蝶别跑！', '扑到啦！', '飞那边去了！']),
    'walk-blue': ('walk', ['去那边玩！', '等等我呀', '我也要看！']),
    'throw': ('throw', ['看我扔多远！', '中了！', '再来一次！']),
    'point': ('point', ['快看，水里有鱼！', '桃花开啦！', '我们去过桥吧']),
    'peek': ('peek', ['外头好冷呀', '你们玩什么呢？', '嘘——我在这儿']),
}


def main():
    targets = json.load(open(os.path.join(V4, 'src', 'targets.json'), encoding='utf-8'))
    out = {}
    for i, (name, t) in enumerate(targets.items()):
        d = os.path.join(V4, name)
        rp = os.path.join(d, 'rig.json')
        if not os.path.exists(rp):
            print('跳过（还没有分件）', name); continue
        rig = json.load(open(rp, encoding='utf-8'))
        order = rig.get('drawOrder') or sorted(rig['parts'], key=lambda n: rig['parts'][n].get('drawOrder', 0))
        alpha = None
        for n in order:
            a = np.array(Image.open(os.path.join(d, rig['parts'][n]['file'])).convert('RGBA'))[:, :, 3]
            alpha = a if alpha is None else np.maximum(alpha, a)
        full = os.path.join(d, rig.get('full', 'full.png'))
        if os.path.exists(full):
            alpha = np.maximum(alpha, np.array(Image.open(full).convert('RGBA'))[:, :, 3])
        ys, xs = np.where(alpha > 20)
        bbox = [int(xs.min()), int(ys.min()), int(xs.max()) + 1, int(ys.max()) + 1]
        # 补底：人物轮廓外扩、羽化，底下是 lovart 补画的背景
        m = (alpha > 10).astype(np.uint8) * 255
        m = cv2.dilate(m, cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (41, 41)))
        m = cv2.GaussianBlur(m, (0, 0), 7)
        bg = np.array(Image.open(os.path.join(d, rig.get('background', 'bg.jpg'))).convert('RGB'))
        Image.fromarray(np.dstack([bg, m])).save(os.path.join(d, 'under.png'), optimize=True)
        # 前端按「名字.png」取分件：文件名不一致时复制一份
        for n in order:
            f = rig['parts'][n]['file']
            if f != n + '.png':
                Image.open(os.path.join(d, f)).save(os.path.join(d, n + '.png'))
        motion, lines = STYLE.get(name, ('sway', ['嘻嘻～']))
        x, y, w, h = t['rect']
        out[name] = {
            'kid': t['kid'], 'rect': [x, y, w, h], 'foot': [round(v) for v in rig['feetCenter']], 'bbox': bbox,
            'order': order, 'pivot': {n: [round(v) for v in rig['parts'][n]['pivot']] for n in order},
            'parent': {n: rig['parts'][n]['parent'] for n in order if rig['parts'][n].get('parent')},
            'front': bool(rig.get('front')) and os.path.exists(os.path.join(d, 'front.png')),
            'motion': motion, 'phase': round(i * 1.37, 2), 'line': lines,
        }
        print(name, motion, order)
    with open(os.path.join(ROOT, 'data', 'actors-npm.js'), 'w', encoding='utf-8') as f:
        f.write('// 由 tools/build_actors.py 生成：新版分件角色（关节、动作、台词）\n')
        f.write('window.BAIZI_ACTORS = ')
        json.dump(out, f, ensure_ascii=False, separators=(',', ':'))
        f.write(';\n')
    print('共', len(out), '个分件角色')


if __name__ == '__main__':
    main()
