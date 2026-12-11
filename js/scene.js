// 画卷场景：镜头、红衣童子、寻百子、局部动画、点击互动
(function () {
  const BZ = window.BZ;
  const TAU = Math.PI * 2;
  // 1 倍缩放时屏幕高度对应的世界单位：整卷画心高度（新底本孩子个头大，1 倍就能看清）
  const VIEW_H = () => BZ.painting.H;
  const ZMIN = 1, ZMAX = 2.6;
  const midY = () => BZ.painting.H / 2;
  const HERO_SPEED = 120, HERO_AUTO = 70;

  let canvas, ctx, cssW = 1, cssH = 1, dpr = 1;
  const cam = { cx: 1700, cy: 372, z: 1, tx: null, tz: null, follow: true, lastUser: -9 };
  const hero = { x: 1696, y: 318, vx: 0, facing: 1, phase: 0, target: null, auto: false, onArrive: null, idleT: 0, moved: false, fromStart: true, bubble: null };
  const keys = { left: false, right: false };
  const fx = { ripples: [], sparks: [], bubbles: [], hops: new Map(), glows: new Map(), hint: null, banners: [] };
  let time = 0, paused = false, active = true, mode = 'explore', modeHandler = null;
  let patches = [];
  const kidCache = new Map();
  let hoverKid = -1, hoverStation = null, pointerWorld = null;
  const amb = { butterflies: [], dragonflies: [], leaves: [] };

  const S = (BZ.scene = {
    get hero() { return hero; }, get cam() { return cam; }, get time() { return time; },
    get paused() { return paused; }, get mode() { return mode; },
  });

  // ------------------------------------------------ 坐标
  const baseScale = () => cssH / VIEW_H();
  const sc = () => baseScale() * cam.z;            // CSS 像素 / 世界单位
  const viewW = () => cssW / sc();
  const viewH = () => cssH / sc();
  S.screenToWorld = (px, py) => ({ x: cam.cx + (px - cssW / 2) / sc(), y: cam.cy + (py - cssH / 2) / sc() });
  S.worldToScreen = (x, y) => ({ x: (x - cam.cx) * sc() + cssW / 2, y: (y - cam.cy) * sc() + cssH / 2 });

  function clampCam() {
    const W = BZ.painting.W, H = BZ.painting.H;
    const vw = viewW(), vh = viewH();
    cam.cx = vw >= W ? W / 2 : BZ.clamp(cam.cx, vw / 2, W - vw / 2);
    cam.cy = vh >= H ? H / 2 : BZ.clamp(cam.cy, vh / 2, H - vh / 2);
  }

  // ------------------------------------------------ 初始化
  S.init = (cv) => {
    canvas = cv; ctx = canvas.getContext('2d');
    resize();
    window.addEventListener('resize', resize);
    const st = BZ.store.get();
    const sp = BZ.ASSETS.sprites.hero;
    if (BZ.HERO_START != null) { hero.x = BZ.HERO_START; hero.y = BZ.pathY(hero.x); hero.facing = BZ.DIR || 1; hero.fromStart = false; }
    else { hero.x = sp.footX; hero.y = sp.footY; }
    if (st.heroX != null) { hero.x = st.heroX; hero.y = BZ.pathY(hero.x); hero.fromStart = false; }
    cam.cx = hero.x; cam.cy = midY();
    buildPatches(); buildNpcs();
    initAmbient();
    bindInput();
  };

  function resize() {
    const r = BZ.fitCanvas(canvas); cssW = r.w; cssH = r.h; dpr = r.dpr;
    clampCam();
  }

  function buildPatches() {
    patches = BZ.PATCHES.map((p) => {
      const ps = BZ.painting.levels[BZ.painting.levels.length - 1].scale; // 按最清晰一级切，放大细看也不糊
      return { ...p, ps, img: BZ.painting.regionCanvas(p.rect, ps, { feather: p.feather }), seed: Math.random() * 10 };
    });
  }

  function kidSprites(id) {
    if (kidCache.has(id)) return kidCache.get(id);
    const k = BZ.ASSETS.kids[id];
    const rect = [k.x - 30, k.y - 22, 60, 108];
    const v = {
      rect,
      fg: BZ.painting.regionCanvas(rect, 2, { feather: 7, shape: 'ellipse' }),
      bg: BZ.painting.regionCanvas(rect, 2, { empty: true, feather: 7, shape: 'ellipse' }),
    };
    kidCache.set(id, v); return v;
  }

  // ---------------- 画中孩子：每个板块挑几位「代表角色」做动作；其余保持原画静止
  // 抠图精灵 + 只去掉该孩子的底图块；按脚底 y 与主角做前后遮挡
  let npcs = [], lastNear = null;
  const inviteT = {};
  const FOOT = 84; // 头部中心到脚底（世界单位，近似）
  function buildNpcs() {
    const kc = BZ.ASSETS.kidCut; if (!kc) return;
    const hs = BZ.ASSETS.sprites.hero;
    npcs = BZ.ASSETS.kids.map((k) => {
      const isHero = (hs && k.x >= hs.x && k.x <= hs.x + hs.w && k.y >= hs.y && k.y <= hs.y + hs.h) || (BZ.actors && BZ.actors.owns(k.id));
      return {
        k, act: isHero ? null : (BZ.NPC_ACT[k.id] || null), hero: isHero,
        ph: Math.random() * TAU, sp: 0.85 + Math.random() * 0.3, ex: 0, greetT: -99,
        col: k.id % kc.cols, row: Math.floor(k.id / kc.cols),
      };
    }).sort((a, b) => a.k.y - b.k.y);
  }
  const npcById = (id) => npcs.find((n) => n.k.id === id);
  // 画中孩子的动作只做「呼吸感」：以脚底为轴极轻微地起伏、摇摆，不挪位置、不去掉底图，
  // 这样孩子始终完整、不和背景分离（大幅度的动作交给分好图层的 lovart 分件角色）
  function npcPose(n) {
    const t = time * n.sp + n.ph, A = 1 + n.ex * 0.5;
    const b = Math.sin(t * 1.25);
    let sx = 1 - b * 0.003 * A, sy = 1 + b * 0.007 * A, rot = Math.sin(t * 0.6) * 0.004 * A, head = 0;
    if (n.act === 'look' || n.act === 'peek' || n.act === 'point') head = Math.sin(t * 0.55) * 0.018;
    if (n.ex > 0.01) head = head * (1 - n.ex) + Math.sign(hero.x - n.k.x || 1) * 0.025 * n.ex;
    // 被点到 / 打招呼：轻轻一颤
    const t0 = fx.hops.get(n.k.id);
    if (t0 != null) { const u = (time - t0) / 1.1; const k = Math.sin(u * Math.PI) * (1 - u); sy += k * 0.03; sx -= k * 0.012; rot += Math.sin(u * Math.PI * 4) * 0.008 * (1 - u); }
    return { dx: 0, dy: 0, rot, sx, sy, head };
  }
  const GREET = ['你好呀！', '一起玩吧！', '你从哪儿来？', '快来看！', '嘻嘻～'];
  function updateNpcs(dt) {
    for (const n of npcs) {
      if (!n.act) continue;
      const near = Math.abs(n.k.x - hero.x) < 110 && Math.abs(n.k.y + FOOT - hero.y) < 140 ? 1 : 0;
      const before = n.ex;
      n.ex += (near - n.ex) * Math.min(1, dt * 2.2);
      if (before < 0.5 && n.ex >= 0.5 && time - n.greetT > 25 && mode === 'explore') {
        n.greetT = time; fx.hops.set(n.k.id, time);
        if (!fx.bubbles.some((b) => time - b.t < 2)) fx.bubbles.push({ id: n.k.id, x: n.k.x, y: n.k.y - 18, text: BZ.pick(GREET), t: time });
      }
    }
  }
  function kidFoot(n) { const kc = BZ.ASSETS.kidCut; return kc && kc.foot ? n.k.y + kc.box[1] + kc.foot[n.k.id] : n.k.y + FOOT; }
  // 孩子图层：按画卷最清晰一级切下孩子所在的框，再用抠图的透明度做蒙版——
  // 像素与底图完全一致，叠在原位看不出接缝，也不会比周围糊
  const layerCache = new Map();
  function kidLayer(n) {
    if (layerCache.has(n.k.id)) return layerCache.get(n.k.id);
    const kc = BZ.ASSETS.kidCut, spr = BZ.images.kidSpr, [bx, by, bw, bh] = kc.box, k = n.k;
    const ps = BZ.painting.levels[BZ.painting.levels.length - 1].scale;
    const c = BZ.painting.regionCanvas([k.x + bx, k.y + by, bw, bh], ps);
    const g = c.getContext('2d');
    g.globalCompositeOperation = 'destination-in'; g.imageSmoothingQuality = 'high';
    g.drawImage(spr, n.col * kc.cw, n.row * kc.ch, kc.cw, kc.ch, 0, 0, c.width, c.height);
    layerCache.set(n.k.id, c); return c;
  }
  function drawKidSprite(n, pose, glow) {
    const kc = BZ.ASSETS.kidCut, [bx, by, bw, bh] = kc.box, k = n.k;
    const img = kidLayer(n), foot = kc.foot ? kc.foot[k.id] : bh - 4;
    const px = k.x, py = k.y + by + foot; // 以脚底为轴
    ctx.save();
    if (glow > 0) { ctx.shadowColor = `rgba(255,226,150,${0.95 * glow})`; ctx.shadowBlur = 16 * glow; }
    ctx.translate(px + (pose ? pose.dx : 0), py + (pose ? pose.dy : 0));
    if (pose) { ctx.rotate(pose.rot); ctx.scale(pose.sx || 1, pose.sy); }
    ctx.drawImage(img, bx, -foot, bw, bh);
    if (pose && pose.head) {
      ctx.shadowBlur = 0;
      const ny = k.y + 12 - py;
      ctx.translate(0, ny); ctx.rotate(pose.head);
      ctx.beginPath(); ctx.arc(0, -13, 15, 0, TAU); ctx.clip();
      ctx.drawImage(img, bx, -foot - ny, bw, bh);
    }
    ctx.restore();
  }
  function glowOf(id) { const t0 = fx.glows.get(id); if (t0 == null) return 0; const u = (time - t0) / 1.6; return u >= 1 ? 0 : Math.sin(u * Math.PI); }
  // pass: 'back' = 主角身后的（含所有底图块），'front' = 挡在主角身前的
  function drawNpcs(vis, pass) {
    const kc = BZ.ASSETS.kidCut, spr = BZ.images.kidSpr;
    if (!kc || !spr) return false;
    const [bx, by, bw, bh] = kc.box, cw = kc.cw, ch = kc.ch;
    const heroOn = mode === 'explore' || mode === 'hide';
    for (const n of npcs) {
      if (n.hero || !vis(n.k.x + bx, bw)) continue;
      const moving = n.act || fx.hops.has(n.k.id);
      const glow = glowOf(n.k.id);
      const inFront = heroOn && kidFoot(n) > hero.y + 1;
      const overlapHero = heroOn && Math.abs(n.k.x - hero.x) < 48 && n.k.y + by < hero.y && n.k.y + by + bh > hero.y - HERO_H;
      if (pass === 'back') {
        // 内缩几个像素取样：避免图集相邻格子渗色，在格子边缘画出一道细亮线
        if ((moving || glow) && !inFront) drawKidSprite(n, moving ? npcPose(n) : null, glow);
      } else if (inFront && (moving || glow || overlapHero)) {
        drawKidSprite(n, moving ? npcPose(n) : null, glow);
      }
    }
    return true;
  }
  // 前景植物（松、芭蕉、柳、左下树丛）：盖在主角上面
  function drawOccluders(vis) {
    const O = window.BAIZI_OCCLUDERS; if (!O) return false;
    let hit = false;
    const hx0 = hero.x - 26, hx1 = hero.x + 26, hy0 = hero.y - HERO_H, hy1 = hero.y;
    for (const [name, o] of Object.entries(O)) {
      const img = BZ.images['occ_' + name]; if (!img) continue;
      const [x, y, w, h] = o.rect; if (!vis(x, w)) continue;
      ctx.drawImage(img, x, y, w, h);
      if (hx1 > x && hx0 < x + w && hy1 > y && hy0 < y + h) hit = true;
    }
    return hit;
  }

  function initAmbient() {
    const bcols = ['#e9c46a', '#f2f0e6', '#e58aa0', '#9bc0d8'];
    const AM = BZ.AMBIENT || {};
    (AM.butterflies || []).forEach(([x, y], i) => {
      amb.butterflies.push({ hx: x, hy: y, x, y, t: Math.random() * 10, c: bcols[i % bcols.length], s: 0.55 + Math.random() * 0.2, sp: 0.6 + Math.random() * 0.5, flee: 0 });
    });
    (AM.dragonflies || []).forEach(([x, y]) => amb.dragonflies.push({ hx: x, hy: y, x, y, t: Math.random() * 10, rest: 0, dir: 1 }));
    if (AM.leaves) for (let i = 0; i < 6; i++) amb.leaves.push(newLeaf(true));
  }
  // 落叶：从垂柳下飘落（AMBIENT.leaves 为出生区域 [x, y, w, h]）
  function newLeaf(anywhere) {
    const [lx, ly, lw, lh] = BZ.AMBIENT.leaves, H = BZ.painting.H;
    return { x: BZ.rand(lx, lx + lw), y: anywhere ? BZ.rand(ly, H * 0.75) : BZ.rand(ly, ly + lh), vx: BZ.rand(3, 8), vy: BZ.rand(4, 8), r: Math.random() * TAU, vr: BZ.rand(-1, 1), life: 0 };
  }

  // ------------------------------------------------ 输入
  function bindInput() {
    const ptrs = new Map();
    let drag = null, pinch = null, lastTap = 0;

    canvas.addEventListener('pointerdown', (e) => {
      canvas.setPointerCapture(e.pointerId);
      ptrs.set(e.pointerId, { x: e.offsetX, y: e.offsetY });
      BZ.sound.init();
      if (ptrs.size === 2) {
        const [a, b] = [...ptrs.values()];
        pinch = { d: Math.hypot(a.x - b.x, a.y - b.y), z: cam.z, mid: S.screenToWorld((a.x + b.x) / 2, (a.y + b.y) / 2) };
        drag = null; return;
      }
      drag = { x: e.offsetX, y: e.offsetY, cx: cam.cx, cy: cam.cy, moved: false, t: performance.now() };
    });
    canvas.addEventListener('pointermove', (e) => {
      const p = ptrs.get(e.pointerId);
      if (p) { p.x = e.offsetX; p.y = e.offsetY; }
      if (pinch && ptrs.size === 2) {
        const [a, b] = [...ptrs.values()];
        const d = Math.hypot(a.x - b.x, a.y - b.y);
        zoomAt(BZ.clamp(pinch.z * d / pinch.d, ZMIN, ZMAX), (a.x + b.x) / 2, (a.y + b.y) / 2, pinch.mid);
        return;
      }
      if (drag) {
        const dx = e.offsetX - drag.x, dy = e.offsetY - drag.y;
        if (!drag.moved && Math.hypot(dx, dy) > 6) { drag.moved = true; canvas.classList.add('dragging'); }
        if (drag.moved) {
          cam.cx = drag.cx - dx / sc(); cam.cy = drag.cy - dy / sc(); cam.tx = null;
          userMovedCam(); clampCam();
        }
      } else {
        pointerWorld = S.screenToWorld(e.offsetX, e.offsetY);
        updateHover();
      }
    });
    const end = (e) => {
      ptrs.delete(e.pointerId);
      canvas.classList.remove('dragging');
      if (pinch) { if (ptrs.size < 2) pinch = null; drag = null; return; }
      if (drag && !drag.moved) {
        const now = performance.now();
        const w = S.screenToWorld(e.offsetX, e.offsetY);
        if (now - lastTap < 300 && e.pointerType !== 'mouse') { toggleZoomAt(e.offsetX, e.offsetY); lastTap = 0; }
        else { lastTap = now; onTap(w); }
      }
      drag = null;
    };
    canvas.addEventListener('pointerup', end);
    canvas.addEventListener('pointercancel', (e) => { ptrs.delete(e.pointerId); drag = null; pinch = null; canvas.classList.remove('dragging'); });
    canvas.addEventListener('pointerleave', () => { pointerWorld = null; hoverKid = -1; hoverStation = null; canvas.classList.remove('pointer'); });
    canvas.addEventListener('dblclick', (e) => { toggleZoomAt(e.offsetX, e.offsetY); });
    canvas.addEventListener('wheel', (e) => {
      e.preventDefault();
      if (e.ctrlKey || e.metaKey) {
        zoomAt(BZ.clamp(cam.z * Math.exp(-e.deltaY * 0.0025), ZMIN, ZMAX), e.offsetX, e.offsetY);
      } else {
        const d = Math.abs(e.deltaX) > Math.abs(e.deltaY) ? e.deltaX : e.deltaY;
        if (e.shiftKey && cam.z > 1) cam.cy += d / sc(); else cam.cx += d / sc();
        cam.tx = null; userMovedCam(); clampCam();
      }
    }, { passive: false });
  }
  function userMovedCam() { cam.follow = false; cam.lastUser = time; }

  function zoomAt(z, px, py, anchorWorld) {
    const before = anchorWorld || S.screenToWorld(px, py);
    cam.z = z; cam.tz = null;
    cam.cx = before.x - (px - cssW / 2) / sc();
    cam.cy = before.y - (py - cssH / 2) / sc();
    clampCam(); BZ.ui && BZ.ui.syncZoom(cam.z > 1.05);
  }
  function toggleZoomAt(px, py) {
    const w = S.screenToWorld(px, py);
    const z = cam.z > 1.3 ? 1 : 2.2;
    animateZoom(z, w);
  }
  function animateZoom(z, anchor) {
    cam.tz = { from: cam.z, to: z, t: 0, anchor: anchor || { x: cam.cx, y: cam.cy } };
    BZ.ui && BZ.ui.syncZoom(z > 1.05);
  }
  S.toggleZoom = () => animateZoom(cam.z > 1.3 ? 1 : 2.2, { x: cam.follow ? hero.x : cam.cx, y: cam.follow ? hero.y - 50 : cam.cy });

  S.keyDown = (k) => {
    if (k === 'left') { keys.left = true; stopAuto(); hero.target = null; hero.onArrive = null; cam.follow = true; }
    if (k === 'right') { keys.right = true; stopAuto(); hero.target = null; hero.onArrive = null; cam.follow = true; }
  };
  S.keyUp = (k) => { if (k === 'left') keys.left = false; if (k === 'right') keys.right = false; };

  function updateHover() {
    if (!pointerWorld) return;
    hoverStation = stationAt(pointerWorld.x, pointerWorld.y);
    hoverKid = hoverStation ? -1 : kidAt(pointerWorld.x, pointerWorld.y);
    const found = BZ.store.get().found;
    const clickable = hoverStation || (hoverKid >= 0 && (found.includes(hoverKid) || mode === 'hide'));
    canvas.classList.toggle('pointer', !!clickable);
  }

  // ------------------------------------------------ 命中
  function kidAt(x, y) {
    let best = -1, bd = 1;
    for (const k of BZ.ASSETS.kids) {
      const dh = Math.hypot(x - k.x, y - k.y) / 16;
      const db = Math.hypot((x - k.x) / 21, (y - (k.y + 36)) / 40);
      const d = Math.min(dh, db * 1.05);
      if (d < bd) { bd = d; best = k.id; }
    }
    return best;
  }
  function stationAt(x, y) {
    const r = Math.max(22, 20 / sc());
    return BZ.STATIONS.find((s) => Math.abs(x - s.x) < r && Math.abs(y - s.y) < r) || null;
  }

  function onTap(w) {
    if (paused) { BZ.ui.setPaused(false); }
    if (mode === 'hide') {
      const k = kidAt(w.x, w.y);
      if (k >= 0) modeHandler.onKid(k, w); else modeHandler.onMiss && modeHandler.onMiss(w);
      return;
    }
    const st = stationAt(w.x, w.y);
    if (st) { S.goStation(st); return; }
    const k = kidAt(w.x, w.y);
    if (k >= 0) { onKid(k); return; }
    if (BZ.isWater(w.x, w.y)) { ripple(w.x, w.y); BZ.sound.plop(0.6); return; }
    // 点地面：童子走过去
    const tx = BZ.clamp(w.x, BZ.PATH_MIN, BZ.PATH_MAX);
    stopAuto(); S.walkTo(tx); cam.follow = true;
  }

  function onKid(id) {
    const st = BZ.store.get();
    if (!st.found.includes(id)) S.discover(id);
    else S.hop(id, true);
  }

  S.discover = (id) => {
    const st = BZ.store.get();
    if (st.found.includes(id)) return;
    st.found.push(id); BZ.store.save();
    const k = BZ.ASSETS.kids[id];
    burst(k.x, k.y + 10, 18, ['#ffe7a8', '#e58aa0', '#f6f0dc']);
    S.hop(id, false);
    BZ.sound.chime();
    BZ.ui.onFound(id);
    if (fx.hint && fx.hint.id === id) fx.hint = null;
  };

  S.hop = (id, talk) => {
    const k = BZ.ASSETS.kids[id];
    if (BZ.actors && BZ.actors.owns(id)) {
      BZ.actors.poke(id, time);
      if (talk) {
        const h = BZ.actors.headOf(id);
        fx.bubbles = fx.bubbles.filter((b) => b.id !== id);
        fx.bubbles.push({ id, x: h.x, y: h.y, text: BZ.actors.lineOf(id), t: time });
        BZ.sound.hop();
      }
      return;
    }
    const n = npcById(id);
    if (n && n.act) fx.hops.set(id, time); else fx.glows.set(id, time);
    if (talk) {
      const g = BZ.GROUPS[k.g];
      fx.bubbles = fx.bubbles.filter((b) => b.id !== id);
      fx.bubbles.push({ id, x: k.x, y: k.y - 18, text: BZ.pick(g.lines), t: time });
      BZ.sound.hop();
    }
  };

  function ripple(x, y) { fx.ripples.push({ x, y, t: time }); }
  function burst(x, y, n, cols) {
    for (let i = 0; i < n; i++) {
      const a = Math.random() * TAU, v = BZ.rand(30, 90);
      fx.sparks.push({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v - 40, t: time, life: BZ.rand(0.7, 1.3), c: BZ.pick(cols), r: BZ.rand(2, 4.5), kind: Math.random() < 0.5 ? 'spark' : 'petal', rot: Math.random() * TAU });
    }
  }
  S.burst = burst;
  S.celebrate = () => {
    for (let i = 0; i < 6; i++) setTimeout(() => burst(cam.cx + BZ.rand(-viewW() / 3, viewW() / 3), cam.cy + BZ.rand(-120, 60), 26, ['#ffe7a8', '#e58aa0', '#b3261e', '#f6f0dc']), i * 260);
  };

  // ------------------------------------------------ 行走
  S.walkTo = (x, onArrive) => { hero.target = BZ.clamp(x, BZ.PATH_MIN, BZ.PATH_MAX); hero.onArrive = onArrive || null; cam.follow = true; };
  const autoDir = () => BZ.DIR || 1;
  S.setAuto = (on) => {
    hero.auto = on;
    if (on) {
      hero.target = null; hero.onArrive = null; cam.follow = true;
      if (autoDir() > 0 && hero.x >= BZ.PATH_MAX - 2) hero.x = BZ.PATH_MIN;
      if (autoDir() < 0 && hero.x <= BZ.PATH_MIN + 2) hero.x = BZ.PATH_MAX;
    }
    BZ.ui.syncAuto(on);
  };
  function stopAuto() { if (hero.auto) S.setAuto(false); }

  S.goStation = (st) => {
    stopAuto();
    const near = Math.abs(hero.x - st.walkX) < 50;
    if (near) { BZ.ui.startStation(st); return; }
    S.walkTo(st.walkX, () => BZ.ui.startStation(st));
    S.focusX(st.walkX, true);
  };
  S.nearStation = () => BZ.STATIONS.find((s) => Math.abs(hero.x - s.walkX) < 55) || null;

  S.focusX = (x, follow = false) => { cam.tx = x; cam.follow = follow; if (!follow) cam.lastUser = time; };
  S.centerOn = (x, y, z) => {
    cam.tx = x;
    if (z) animateZoom(z, { x, y }); else { cam.cy = y ?? cam.cy; clampCam(); }
    cam.follow = false; cam.lastUser = time;
  };

  function updateHero(dt) {
    let dir = 0;
    if (keys.left && !keys.right) dir = -1;
    else if (keys.right && !keys.left) dir = 1;
    let speed = HERO_SPEED;
    if (!dir && hero.target != null) {
      const d = hero.target - hero.x;
      if (Math.abs(d) < 2) {
        hero.target = null; const cb = hero.onArrive; hero.onArrive = null; hero.vx = 0;
        if (cb) cb();
      } else { dir = Math.sign(d); speed = Math.min(HERO_SPEED, 40 + Math.abs(d) * 2.2); }
    }
    if (!dir && hero.auto) {
      dir = autoDir(); speed = HERO_AUTO;
      if ((dir > 0 && hero.x >= BZ.PATH_MAX - 1) || (dir < 0 && hero.x <= BZ.PATH_MIN + 1)) { S.setAuto(false); dir = 0; }
    }
    const want = dir * speed;
    hero.vx += (want - hero.vx) * Math.min(1, dt * (dir ? 8 : 10));
    if (Math.abs(hero.vx) < 0.5 && !dir) hero.vx = 0;
    const nx = BZ.clamp(hero.x + hero.vx * dt, BZ.PATH_MIN, BZ.PATH_MAX);
    const moved = nx - hero.x;
    hero.x = nx;
    // 从画中原位出发：先平滑落到路线上
    const py = BZ.pathY(hero.x);
    if (hero.fromStart) {
      if (Math.abs(moved) > 0.01) hero.fromStart = false;
    } else {
      hero.y += (py - hero.y) * Math.min(1, dt * 6);
    }
    if (Math.abs(moved) > 0.01) {
      hero.facing = moved > 0 ? 1 : -1; hero.phase += Math.abs(moved) * 0.085; hero.idleT = 0; hero.moved = true;
      // 惊起蝴蝶
      amb.butterflies.forEach((b) => { if (Math.hypot(b.x - hero.x, b.y - hero.y + 40) < 70) b.flee = 1.5; });
    } else {
      hero.idleT += dt;
      hero.phase += (Math.round(hero.phase / Math.PI) * Math.PI - hero.phase) * Math.min(1, dt * 8);
    }
    if (hero.moved && time % 2 < dt) { BZ.store.get().heroX = Math.round(hero.x); BZ.store.save(); }
  }

  function updateCamera(dt) {
    if (cam.tz) {
      cam.tz.t = Math.min(1, cam.tz.t + dt * 2.6);
      const e = BZ.easeInOut(cam.tz.t);
      const a = cam.tz.anchor;
      const sp = S.worldToScreen(a.x, a.y);
      cam.z = BZ.lerp(cam.tz.from, cam.tz.to, e);
      cam.cx = a.x - (sp.x - cssW / 2) / sc() * (1 - e);
      cam.cy = BZ.lerp(cam.cy, a.y, e * 0.5);
      if (cam.tz.t >= 1) cam.tz = null;
    }
    if (cam.tx != null) {
      cam.cx += (cam.tx - cam.cx) * Math.min(1, dt * 3.5);
      if (Math.abs(cam.tx - cam.cx) < 0.5) cam.tx = null;
    } else if (cam.follow || (time - cam.lastUser > 6 && Math.abs(hero.vx) > 1)) {
      if (!cam.follow && Math.abs(hero.vx) > 1) cam.follow = true;
      const lead = hero.vx * 0.5;
      const tx = hero.x + lead;
      const margin = viewW() * 0.18;
      const off = tx - cam.cx;
      if (Math.abs(off) > margin * 0.2 || Math.abs(hero.vx) > 1) cam.cx += (tx - cam.cx) * Math.min(1, dt * 2.2);
      if (cam.z > 1.05) cam.cy += (hero.y - 50 - cam.cy) * Math.min(1, dt * 2);
    }
    if (cam.z <= 1.02 && !cam.tz) cam.cy += (midY() - cam.cy) * Math.min(1, dt * 4);
    clampCam();
  }

  // ------------------------------------------------ 主循环
  S.update = (dt) => {
    if (!active) return;
    if (!paused) {
      time += dt;
      updateHero(dt);
      updateAmbient(dt);
      if (modeHandler && modeHandler.update) modeHandler.update(dt);
    }
    updateCamera(dt);
    const near = mode === 'explore' ? S.nearStation() : null;
    BZ.ui.syncNear(near && !hero.target ? near : null);
    // 走到小游戏旁：那里的孩子招呼主角
    const nid = near && !hero.target ? near.id : null;
    if (nid !== lastNear) {
      lastNear = nid;
      const inv = nid && BZ.INVITE[nid];
      if (inv && time - (inviteT[nid] || -99) > 20) {
        inviteT[nid] = time;
        const k = BZ.ASSETS.kids[inv.kid], n = npcById(inv.kid), own = BZ.actors && BZ.actors.owns(inv.kid);
        const at = own ? BZ.actors.headOf(inv.kid) : { x: k.x, y: k.y - 18 };
        if (own) BZ.actors.poke(inv.kid, time); else if (n && n.act) fx.hops.set(inv.kid, time); else fx.glows.set(inv.kid, time);
        fx.bubbles = fx.bubbles.filter((b) => time - b.t > 2);
        fx.bubbles.push({ id: inv.kid, x: at.x, y: at.y, text: inv.text, t: time, life: 3.2 });
      }
    }
    BZ.sound.setWaterMix(BZ.waterMix ? BZ.waterMix(cam.cx) : BZ.clamp((cam.cx - 1700) / 500, 0, 1));
  };

  function updateAmbient(dt) {
    updateNpcs(dt);
    fx.ripples = fx.ripples.filter((r) => time - r.t < 2.2);
    fx.sparks = fx.sparks.filter((p) => time - p.t < p.life);
    fx.sparks.forEach((p) => { p.x += p.vx * dt; p.y += p.vy * dt; p.vy += 60 * dt; p.vx *= 0.98; p.rot += dt * 4; });
    fx.bubbles = fx.bubbles.filter((b) => time - b.t < 2.6);
    for (const [id, t0] of fx.hops) if (time - t0 > 1.1) fx.hops.delete(id);
    for (const [id, t0] of fx.glows) if (time - t0 > 1.6) fx.glows.delete(id);
    amb.butterflies.forEach((b) => {
      b.t += dt * b.sp;
      const tx = b.hx + Math.sin(b.t * 0.7) * 60 + Math.sin(b.t * 1.9) * 18;
      const ty = b.hy + Math.cos(b.t * 0.9) * 26 + Math.sin(b.t * 2.7) * 10 - (b.flee > 0 ? 80 : 0);
      b.flee = Math.max(0, b.flee - dt);
      b.x += (tx - b.x) * Math.min(1, dt * 1.8); b.y += (ty - b.y) * Math.min(1, dt * 1.8);
    });
    amb.dragonflies.forEach((d) => {
      d.t += dt;
      if (d.rest > 0) { d.rest -= dt; return; }
      const tx = d.hx + Math.sin(d.t * 0.5) * 90, ty = d.hy + Math.sin(d.t * 1.3) * 30;
      const nx = d.x + (tx - d.x) * Math.min(1, dt * 1.5);
      d.dir = nx >= d.x ? 1 : -1; d.x = nx; d.y += (ty - d.y) * Math.min(1, dt * 1.5);
      if (Math.random() < dt * 0.08) d.rest = BZ.rand(1, 3);
    });
    amb.leaves.forEach((l, i) => {
      l.x += (l.vx + Math.sin(time + i) * 6) * dt; l.y += l.vy * dt; l.r += l.vr * dt; l.life += dt;
      const [lx, , lw] = BZ.AMBIENT.leaves;
      if (l.y > BZ.painting.H * 0.85 || l.x > lx + lw + 120) amb.leaves[i] = newLeaf(false);
    });
  }

  S.draw = () => {
    if (!active) return;
    const s = sc(), D = s * dpr;
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.fillStyle = '#1e160e'; ctx.fillRect(0, 0, canvas.width, canvas.height);
    const x0 = cam.cx - viewW() / 2, y0 = cam.cy - viewH() / 2, x1 = x0 + viewW(), y1 = y0 + viewH();
    ctx.imageSmoothingEnabled = true; ctx.imageSmoothingQuality = 'high';
    BZ.painting.draw(ctx, x0, y0, x1, y1, D, -x0 * D, -y0 * D);
    // 世界坐标
    ctx.setTransform(D, 0, 0, D, -x0 * D, -y0 * D);
    const vis = (x, w) => x + w > x0 - 20 && x < x1 + 20;

    // 局部动画
    for (const p of patches) {
      const [px, py, pw, ph] = p.rect; if (!vis(px, pw)) continue;
      if ((p.kind === 'lion' || p.kind === 'boat') && BZ.actors && BZ.actors.get(p.kind)) continue; // 已由分件角色接管
      drawPatch(p);
    }
    drawFishingLine();
    // 涟漪
    fx.ripples.forEach((r) => { const a = (time - r.t) / 2.2; BZ.art.ripple(ctx, r.x, r.y, 6 + a * 46, 1 - a); });
    // 画中孩子各自的动作（含被点到时的跳跃）——主角身后的
    const heroOn = mode === 'explore' || mode === 'hide';
    if (BZ.actors) { BZ.actors.draw(ctx, 'under', time, vis); BZ.actors.draw(ctx, 'back', time, vis, heroOn ? hero.y : null, heroOn ? hero.x : null); }
    const npcOk = drawNpcs(vis, 'back');
    // 旧版跳动（抠图素材缺失时的后备）
    if (!npcOk) for (const [id, t0] of fx.hops) {
      const k = BZ.ASSETS.kids[id]; if (!vis(k.x - 30, 60)) continue;
      const v = kidSprites(id), [rx, ry, rw, rh] = v.rect;
      const u = (time - t0) / 1.1;
      const jump = Math.abs(Math.sin(u * Math.PI * 2)) * (1 - u) * 9;
      const rot = Math.sin(u * Math.PI * 4) * 0.06 * (1 - u);
      ctx.drawImage(v.bg, rx, ry, rw, rh);
      ctx.save(); ctx.translate(k.x, ry + rh - 6 - jump); ctx.rotate(rot); ctx.scale(1 + jump * 0.004, 1 - jump * 0.002);
      ctx.drawImage(v.fg, rx - k.x, -(rh - 6), rw, rh); ctx.restore();
    }
    // 已寻得孩子的悬停标记
    if (hoverKid >= 0 && mode === 'explore') drawKidHover(hoverKid);
    if (fx.hint) drawHint();
    if (modeHandler && modeHandler.drawWorld) modeHandler.drawWorld(ctx, { x0, y0, x1, y1, s });

    // 蝴蝶 / 蜻蜓 / 柳叶
    amb.leaves.forEach((l) => { if (l.life < 12) BZ.art.petal(ctx, l.x, l.y, 0.9, l.r, 'rgba(110,130,60,.75)'); });
    amb.butterflies.forEach((b) => vis(b.x, 1) && BZ.art.butterfly(ctx, b.x, b.y, b.s, time * 14 + b.hx, b.c, Math.sin(b.t) * 0.3));
    amb.dragonflies.forEach((d) => vis(d.x, 1) && BZ.art.dragonfly(ctx, d.x, d.y, 0.7, d.rest > 0 ? 0 : time, d.dir > 0 ? 0 : Math.PI));

    drawHero();
    // 挡在主角身前的孩子、前景植物；被挡住时主角显示淡淡的身影
    if (npcOk) drawNpcs(vis, 'front');
    if (BZ.actors && heroOn) BZ.actors.draw(ctx, 'front', time, vis, hero.y, hero.x);
    if ((mode === 'explore' || mode === 'hide') && drawOccluders(vis)) { ctx.save(); ctx.globalAlpha = 0.38; drawHero(true); ctx.restore(); }
    if (BZ.mood) BZ.mood.drawWorld(ctx, x0, y0, x1, y1, (mode === 'explore' || mode === 'hide') ? hero : null);
    drawStations();
    // 粒子
    fx.sparks.forEach((p) => {
      const a = 1 - (time - p.t) / p.life;
      if (p.kind === 'petal') BZ.art.petal(ctx, p.x, p.y, p.r / 3, p.rot, p.c); else BZ.art.sparkle(ctx, p.x, p.y, p.r * 1.4, a, p.c);
    });
    // 气泡
    fx.bubbles.forEach((b) => {
      const u = (time - b.t) / 2.6; const a = u < 0.1 ? u / 0.1 : u > 0.8 ? (1 - u) / 0.2 : 1;
      BZ.art.bubble(ctx, b.x, b.y - u * 6, b.text, Math.max(9, 13 / Math.sqrt(cam.z)), a);
    });
    if (hero.bubble && time - hero.bubble.t < 2.4) BZ.art.bubble(ctx, hero.x, hero.y - (BZ.images.heroRig ? HERO_H + 16 : 100), hero.bubble.text, 12, 1);
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    if (BZ.mood) BZ.mood.drawScreen(ctx, canvas.width, canvas.height, dpr);
    BZ.ui.syncMinimap(x0, x1, hero.x);
  };

  function drawPatch(p) {
    const [px, py, pw, ph] = p.rect;
    const t = time + p.seed;
    let dx = 0, dy = 0, rot = 0, sx = 1, skew = 0;
    switch (p.kind) {
      case 'willow': skew = Math.sin(t * 0.8) * 0.006 + Math.sin(t * 2.1) * 0.002; break;
      case 'lion': { const b = Math.sin(t * 3.2); rot = b * 0.018; dy = -Math.abs(Math.sin(t * 3.2)) * 2.2; break; }
      case 'hop': dy = -Math.abs(Math.sin(t * 4.2)) * 2.4; rot = Math.sin(t * 4.2) * 0.01; break;
      case 'sway': rot = Math.sin(t * 1.6) * 0.03; break;
      case 'dance': rot = Math.sin(t * 2.6) * 0.04; dy = -Math.abs(Math.sin(t * 2.6)) * 1.6; break;
      case 'leaf': rot = Math.sin(t * 0.9) * 0.012; sx = 1 + Math.sin(t * 1.3) * 0.008; break;
      case 'boat': dy = Math.sin(t * 1.2) * 1.6; rot = Math.sin(t * 0.8) * 0.006; dx = Math.sin(t * 0.25) * 3; break;
      case 'swing': rot = Math.sin(t * 1.9) * 0.045; break; // 秋千：绕横梁轻轻摆（摆幅大了会露出原画的绳）
      case 'duck': dy = Math.sin(t * 1.6) * 0.8; dx = Math.sin(t * 0.3) * 4; rot = Math.sin(t * 1.1) * 0.03; break;
    }
    const [ax, ay] = p.pivot;
    ctx.save(); ctx.translate(ax + dx, ay + dy); ctx.rotate(rot);
    if (skew) ctx.transform(1, 0, skew, 1, 0, 0);
    ctx.scale(sx, 1);
    ctx.drawImage(p.img, px - ax, py - ay, pw, ph);
    ctx.restore();
  }

  function drawFishingLine() {
    const rod = BZ.actors && BZ.actors.rod();
    if (rod) {
      // 钓线从分件钓竿的竿梢垂到水面；咬钩时浮漂一沉一浮，提竿时被拉出水面
      const [tx, ty] = rod.tip, [rx, ry] = rod.rest;
      const wy = ry + 9, bite = rod.bite ? Math.sin(time * 26) * 1.6 + 1.2 : 0;
      const fx = rx + 4 + (tx - rx) * rod.lift * 0.6, fy = wy + bite - rod.lift * 20;
      ctx.beginPath(); ctx.moveTo(tx, ty); ctx.quadraticCurveTo((tx + fx) / 2 + 2, Math.max(ty, fy) - 2, fx, fy - 3);
      ctx.strokeStyle = 'rgba(40,30,20,.6)'; ctx.lineWidth = 0.5; ctx.stroke();
      ctx.beginPath(); ctx.ellipse(fx, fy, 1.5, 2.8, 0, 0, TAU); ctx.fillStyle = '#b3261e'; ctx.fill();
      if (rod.lift < 0.2) BZ.art.ripple(ctx, fx, wy + 3, 7 + (time * 6) % 10, (rod.bite ? 0.6 : 0.35) * (1 - ((time * 6) % 10) / 10), 0.3);
      return;
    }
    // 画中已画有钓线：只在线头加一个一沉一浮的浮漂和水纹
    if (!BZ.FISH_FLOAT) return;
    const [fx0, fy0] = BZ.FISH_FLOAT;
    const fy = fy0 + Math.sin(time * 2.1) * 0.8 + (Math.sin(time * 0.37) > 0.93 ? Math.sin(time * 30) * 1.2 : 0);
    ctx.beginPath(); ctx.ellipse(fx0, fy, 1.1, 2, 0, 0, TAU); ctx.fillStyle = '#b3261e'; ctx.fill();
    BZ.art.ripple(ctx, fx0, fy + 2, 5 + (time * 4) % 8, 0.4 * (1 - ((time * 4) % 8) / 8), 0.3);
  }

  function drawKidHover(id) {
    const k = BZ.ASSETS.kids[id];
    const found = BZ.store.get().found.includes(id);
    if (!found) return;
    ctx.save();
    ctx.beginPath(); ctx.ellipse(k.x, k.y + 30, 26, 52, 0, 0, TAU);
    ctx.setLineDash([3, 3]); ctx.strokeStyle = 'rgba(255,231,168,.8)'; ctx.lineWidth = 1.2; ctx.stroke();
    ctx.restore();
    const g = BZ.GROUPS[k.g];
    BZ.art.text(ctx, g.name, k.x, k.y - 26, 11, '#fff3df', 'center', { stroke: 'rgba(40,25,15,.85)', strokeW: 3 });
  }

  function drawHint() {
    const h = fx.hint; const u = time - h.t;
    if (u > 9) { fx.hint = null; return; }
    const k = BZ.ASSETS.kids[h.id];
    const r = 34 + Math.sin(time * 5) * 4;
    ctx.save(); ctx.globalAlpha = u > 8 ? 9 - u : 1;
    ctx.beginPath(); ctx.arc(k.x + h.ox, k.y + 24 + h.oy, r + Math.max(0, 3 - u) * 30, 0, TAU);
    ctx.strokeStyle = '#ffe7a8'; ctx.lineWidth = 2.4; ctx.setLineDash([8, 6]); ctx.lineDashOffset = -time * 20; ctx.stroke();
    ctx.restore();
  }
  S.showHint = () => {
    const found = BZ.store.get().found;
    const left = BZ.ASSETS.kids.filter((k) => !found.includes(k.id));
    if (!left.length) return null;
    // 优先当前视野附近的
    left.sort((a, b) => Math.abs(a.x - cam.cx) - Math.abs(b.x - cam.cx));
    const k = left[Math.floor(Math.random() * Math.min(3, left.length))];
    fx.hint = { id: k.id, t: time, ox: BZ.rand(-14, 14), oy: BZ.rand(-12, 12) };
    S.centerOn(k.x, k.y);
    return k;
  };

  const HERO_H = 98; // 主角身高（世界单位，与画中孩子相当）
  function drawHero(ghost) {
    if (BZ.images.heroRig && window.BAIZI_HERO_RIG) {
      const walking = Math.abs(hero.vx) > 3;
      const sw = Math.sin(hero.phase);
      const leg = walking ? sw * 0.42 : 0;
      const bob = walking ? -Math.abs(Math.cos(hero.phase)) * 2.4 : Math.sin(time * 2) * 0.5;
      const idleHead = walking ? 0 : Math.sin(time * 0.7) * 0.05;
      ctx.save();
      BZ.art.heroRig(ctx, hero.x, hero.y, HERO_H, {
        facing: hero.facing, legL: leg, legR: -leg, bob, tilt: walking ? 0.04 : 0, head: idleHead,
        arm: walking ? leg * 0.85 : Math.sin(time * 1.3) * 0.04, armB: walking ? -leg * 0.85 : -Math.sin(time * 1.3) * 0.04,
        shadow: !ghost,
      });
      ctx.restore();
      return;
    }
    const sp = BZ.ASSETS.sprites.hero, img = BZ.images.hero; if (!img) return;
    const ppw = img.width / sp.w; // 精灵像素 / 世界单位
    const walking = Math.abs(hero.vx) > 3;
    const sw = Math.sin(hero.phase);
    const legA = walking ? sw * 0.34 : 0;
    const bob = walking ? -Math.abs(Math.cos(hero.phase)) * 2.2 : Math.sin(time * 2) * 0.4;
    const lean = walking ? 0.05 * Math.sign(hero.vx) * hero.facing : 0;
    const fx0 = sp.footX - sp.x, fy0 = sp.footY - sp.y; // 脚底在精灵内的位置（世界单位）
    const hip = sp.hipY - sp.y, split = sp.splitX - sp.x;
    ctx.save();
    ctx.translate(hero.x, hero.y);
    // 影子
    ctx.beginPath(); ctx.ellipse(0, 1, 22, 5, 0, 0, TAU); ctx.fillStyle = 'rgba(40,25,10,.25)'; ctx.fill();
    if (hero.idleT > 3 && mode === 'explore') { // 头顶小红标
      const yy = -118 + Math.sin(time * 3) * 3;
      ctx.beginPath(); ctx.moveTo(-6, yy); ctx.lineTo(6, yy); ctx.lineTo(0, yy + 8); ctx.closePath(); ctx.fillStyle = '#b3261e'; ctx.fill();
    }
    ctx.scale(hero.facing, 1);
    ctx.rotate(lean);
    const piece = (sx, sy, sw2, sh, ang, px, py) => {
      ctx.save(); ctx.translate(px - fx0, py - fy0); ctx.rotate(ang);
      ctx.drawImage(img, sx * ppw, sy * ppw, sw2 * ppw, sh * ppw, sx - px, sy - py, sw2, sh);
      ctx.restore();
    };
    // 两条腿绕胯部摆动
    piece(0, hip, split, sp.h - hip, legA, split - 4, hip);
    piece(split, hip, sp.w - split, sp.h - hip, -legA, split + 4, hip);
    // 上身
    ctx.save(); ctx.translate(0, bob);
    ctx.drawImage(img, 0, 0, sp.w * ppw, (hip + 3) * ppw, -fx0, -fy0, sp.w, hip + 3);
    ctx.restore();
    ctx.restore();
  }

  function drawStations() {
    const sealsGot = BZ.store.get().seals;
    const near = S.nearStation();
    const minPx = 30, size = Math.max(26, minPx / sc());
    for (const st of BZ.STATIONS) {
      if (mode !== 'explore') continue;
      const got = !!sealsGot[st.id];
      const hov = hoverStation === st || near === st;
      const pulse = 1 + Math.sin(time * 3 + st.x) * 0.06 + (hov ? 0.12 : 0);
      ctx.save();
      ctx.globalAlpha = 0.95;
      // 光晕
      const g = ctx.createRadialGradient(st.x, st.y, size * 0.2, st.x, st.y, size * 1.1);
      g.addColorStop(0, 'rgba(255,231,168,.55)'); g.addColorStop(1, 'rgba(255,231,168,0)');
      ctx.fillStyle = g; ctx.beginPath(); ctx.arc(st.x, st.y, size * 1.1 * pulse, 0, TAU); ctx.fill();
      BZ.art.seal(ctx, st.glyph, st.x, st.y, size * pulse, { style: got ? 'bai' : 'bai', rot: -0.08, color: got ? '#8c1c16' : '#b3261e', alpha: 0.95 });
      if (got) BZ.art.text(ctx, '✓', st.x + size * 0.45, st.y - size * 0.45, size * 0.38, '#ffe7a8', 'center', { stroke: '#5a2a10', strokeW: 2 });
      if (BZ.mood && BZ.mood.inSeason(st.id)) BZ.art.text(ctx, '应季', st.x, st.y - size * 0.86, size * 0.34, '#fff3df', 'center', { stroke: '#8c1c16', strokeW: 3 });
      const cur = BZ.story && BZ.store.get().story && BZ.store.get().story.on && BZ.story.current();
      if (cur && cur.game === st.id) { ctx.strokeStyle = 'rgba(255,231,168,.9)'; ctx.lineWidth = Math.max(1, 2 / cam.z); ctx.setLineDash([3, 3]); ctx.beginPath(); ctx.arc(st.x, st.y, size * 0.95 * pulse, time % TAU, time % TAU + TAU * 0.8); ctx.stroke(); ctx.setLineDash([]); }
      if (hov) BZ.art.text(ctx, st.name, st.x, st.y + size * 0.95, Math.max(12, 14 / cam.z), '#fff3df', 'center', { stroke: 'rgba(40,25,15,.9)', strokeW: 3.5 });
      ctx.restore();
    }
  }

  // ------------------------------------------------ 模式（捉迷藏在画卷上进行）
  S.setMode = (m, handler) => { mode = m; modeHandler = handler || null; fx.hint = null; };
  S.setActive = (v) => { active = v; };
  S.setPaused = (v) => { paused = v; };
  S.say = (text) => { hero.bubble = { text, t: time }; };
  S.kidSpritesFor = kidSprites;
  S.currentSection = () => {
    if (cam.cx - viewW() / 2 <= 2) return BZ.SECTIONS[0];
    if (cam.cx + viewW() / 2 >= BZ.painting.W - 2) return BZ.SECTIONS[BZ.SECTIONS.length - 1];
    return BZ.SECTIONS.find((s) => cam.cx >= s.x0 && cam.cx < s.x1) || BZ.SECTIONS[0];
  };
  S.viewRect = () => ({ x0: cam.cx - viewW() / 2, x1: cam.cx + viewW() / 2 });
})();
