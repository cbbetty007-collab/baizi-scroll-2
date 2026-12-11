// 底图：分级瓦片加载、按视野绘制、局部切片（羽化）
(function () {
  const BZ = window.BZ;
  const M = (BZ.ASSETS = window.BAIZI_ASSETS);
  BZ.images = {};
  const levels = M.levels.map((L) => ({ scale: L.scale, strips: L.strips.map((s) => ({ ...s, img: null, state: 0 })) }));
  const W = M.world.w, H = M.world.h;

  function loadStrip(st) {
    if (st.state) return; st.state = 1;
    BZ.loadImage(st.src).then((img) => { st.img = img; st.state = 2; BZ.painting.dirty = true; }).catch(() => { st.state = 3; });
  }

  const P = (BZ.painting = {
    W, H, levels, dirty: true,
    async load(onProgress) {
      const base = levels[0].strips;
      const extra = [['empty', M.empty], ['silk', M.silk], ['mini', M.mini], ['atlas', M.atlas.src]];
      Object.entries(M.sprites).forEach(([k, v]) => extra.push([k, v.src]));
      if (M.kidCut) extra.push(['kidSpr', M.kidCut.sprites], ['kidUnder', M.kidCut.under]);
      if (window.BAIZI_HERO_RIG) extra.push(['heroRig', window.BAIZI_HERO_RIG.src]);
      Object.entries(window.BAIZI_OCCLUDERS || {}).forEach(([k, v]) => extra.push(['occ_' + k, v.src]));
      const total = base.length + extra.length; let done = 0;
      const tick = () => onProgress && onProgress(++done / total);
      await Promise.all([
        ...base.map((st) => BZ.loadImage(st.src).then((img) => { st.img = img; st.state = 2; tick(); })),
        ...extra.map(([k, src]) => BZ.loadImage(src).then((img) => { BZ.images[k] = img; tick(); }).catch(() => tick())),
      ]);
      // 小游戏背景：不阻塞进场，后台加载
      Object.entries(BZ.EXTRA_IMAGES || {}).forEach(([k, src]) => BZ.loadImage(src).then((img) => { BZ.images[k] = img; }).catch(() => {}));
    },

    // 选用分辨率：每世界单位对应的设备像素 s
    pickLevel(s) {
      let best = levels[0];
      for (const L of levels) { best = L; if (L.scale >= s * 0.9) break; }
      return best;
    },

    // 在 ctx 上以 (ox, oy) 为世界原点、缩放 s 绘制世界矩形 [x0, x1] 范围
    draw(ctx, x0, y0, x1, y1, s, ox, oy) {
      const want = P.pickLevel(s);
      for (const L of levels) {
        if (L.scale > want.scale) break;
        const isWant = L === want;
        for (const st of L.strips) {
          if (st.x + st.w < x0 || st.x > x1) continue;
          if (isWant && !st.img) loadStrip(st);
        }
      }
      // 先画最低一级做底，再叠更清晰的已加载瓦片
      for (const L of levels) {
        if (L.scale > want.scale) break;
        for (const st of L.strips) {
          if (!st.img || st.x + st.w < x0 || st.x > x1) continue;
          const dx = ox + st.x * s, dw = st.w * s;
          // 瓦片间留 0.5 像素重叠，避免缝隙
          ctx.drawImage(st.img, 0, 0, st.img.width, st.img.height, Math.floor(dx), oy, Math.ceil(dw + 0.5), H * s);
        }
      }
    },

    // 把世界矩形画进一块新画布（scale = 每世界单位像素）
    regionCanvas(rect, scale, opts = {}) {
      const [x, y, w, h] = rect;
      const c = document.createElement('canvas');
      c.width = Math.max(1, Math.round(w * scale)); c.height = Math.max(1, Math.round(h * scale));
      const g = c.getContext('2d');
      g.imageSmoothingQuality = 'high';
      const src = opts.empty ? null : P.pickLevel(scale);
      if (opts.empty && BZ.images.empty) {
        g.drawImage(BZ.images.empty, x, y, w, h, 0, 0, c.width, c.height);
      } else {
        for (const L of levels) {
          if (L.scale > src.scale) break;
          for (const st of L.strips) {
            if (!st.img || st.x + st.w < x || st.x > x + w) continue;
            g.drawImage(st.img, (st.x - x) * scale, -y * scale, st.w * scale + 0.5, H * scale);
          }
        }
      }
      if (opts.feather) featherCanvas(c, opts.feather * scale, opts.shape);
      return c;
    },
  });

  // 羽化：用阴影模糊做出柔边遮罩
  function featherCanvas(c, f, shape) {
    const m = document.createElement('canvas'); m.width = c.width; m.height = c.height;
    const g = m.getContext('2d');
    g.shadowColor = '#000'; g.shadowBlur = f; g.shadowOffsetX = 10000; g.fillStyle = '#000';
    g.beginPath();
    if (shape === 'ellipse') g.ellipse(c.width / 2 - 10000, c.height / 2, c.width / 2 - f, c.height / 2 - f, 0, 0, Math.PI * 2);
    else g.rect(f - 10000, f, c.width - 2 * f, c.height - 2 * f);
    g.fill();
    const cg = c.getContext('2d');
    cg.globalCompositeOperation = 'destination-in'; cg.drawImage(m, 0, 0); cg.globalCompositeOperation = 'source-over';
  }
  P.featherCanvas = featherCanvas;
})();
