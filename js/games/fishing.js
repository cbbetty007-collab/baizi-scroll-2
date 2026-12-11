// 隔岸垂钓：蓄力抛竿 → 看浮漂、咬钩时提竿 → 控制线的松紧把鱼拉上来
(function () {
  const BZ = window.BZ, A = BZ.art;
  const TAU = Math.PI * 2;
  const DURATION = 90;
  const CATCH = [
    { id: 'ji', w: 34, pts: 10, str: 0.3, len: [70, 100], unit: '鲫鱼' },
    { id: 'jin', w: 18, pts: 20, str: 0.35, len: [55, 80], unit: '金鱼' },
    { id: 'li', w: 20, pts: 25, str: 0.5, len: [100, 140], unit: '鲤鱼' },
    { id: 'gui', w: 10, pts: 35, str: 0.62, len: [90, 120], unit: '鳜鱼' },
    { id: 'turtle', w: 6, pts: 40, str: 0.7, len: [70, 90], unit: '乌龟' },
    { id: 'leaf', w: 8, pts: 2, str: 0.12, len: [80, 80], unit: '一片荷叶' },
    { id: 'gold', w: 4, pts: 120, str: 0.85, len: [130, 170], unit: '金色锦鲤' },
  ];
  const pickCatch = () => {
    let r = Math.random() * CATCH.reduce((a, c) => a + c.w, 0);
    for (const c of CATCH) { r -= c.w; if (r <= 0) return c; }
    return CATCH[0];
  };

  BZ.games.register('fish', {
    title: '隔岸垂钓', glyph: '钓', sub: '溪水对岸，草坡上的孩子静静把钓线垂进水里',
    rules: '<b>抛竿</b>：按住 <kbd>空格</kbd> / 鼠标 蓄力，松开抛出，力越大抛得越远。<br>' +
      '<b>等鱼</b>：浮漂轻轻点两下是鱼在<b>试探</b>，别急！等浮漂<b>猛地沉下去</b>、出现「！」时立刻按一下提竿。<br>' +
      '<b>拉鱼</b>：按住＝收线（线变紧），松开＝放线。让线劲停在<b>绿色区间</b>，鱼就会被慢慢拉近；太紧会断线，太松鱼会跑。<br>' +
      '90 息内钓得越多越好：<b>80</b> 分得「乙」，<b>160</b> 分得「甲」。据说水里有一条金色锦鲤……',
    bestText: (b) => `${b.score} 分`,
    create(api) {
      const g = {
        t: 0, left: DURATION, score: 0, basket: [], state: 'aim', hold: false, power: 0, pdir: 1,
        fl: { x: 0, y: 0, dip: 0, vis: false, fly: 0, sx: 0, sy: 0 }, waitT: 0, nibbles: 0, nibT: 0, biteT: 0,
        fish: null, tension: 0.3, prog: 0, slack: 0, burst: 0, burstT: 0, show: null, msg: null,
        shadows: [], ripples: [], parts: [], leaves: [], over: false,
      };
      const rail = api.region([4060, 0, 300, 160], 2.4, { feather: 20 });
      const fisher = BZ.ASSETS.kids.find((k) => k.g === 'diao');
      const waterY = () => api.H * 0.42;
      // 新版：lovart 水榭背景 + 主角坐在平台边垂钓
      const scenic = () => !!(BZ.images.lvFish && BZ.images.heroRig);
      const HERO_SIT_H = 175;
      function lay() {
        const W = api.W, H = api.H, s = Math.max(W / 1920, H / 1080) * 1.6;
        const oy = BZ.clamp(waterY() - 8 - 410 * s, H - 1080 * s, 0);
        return { s, ox: 0, oy, seatX: 545 * s, seatY: 408 * s + oy };
      }
      function heroOpts() {
        const reel = g.state === 'reel', charge = g.state === 'charge';
        return {
          facing: 1, legL: -1.22, legR: -1.38, shadow: false, armB: -0.55,
          arm: charge ? -1.1 - g.power * 0.8 : reel ? -1.15 + g.tension * 0.3 + Math.sin(api.time * 30) * g.tension * 0.03 : -1.05 + Math.sin(api.time * 1.2) * 0.03,
          tilt: reel ? -0.06 - g.tension * 0.06 : charge ? -0.04 - g.power * 0.06 : 0.03,
          head: g.state === 'bite' ? 0.08 : Math.sin(api.time * 0.6) * 0.04,
        };
      }
      const heroAt = () => { const L = lay(); return { x: L.seatX, y: L.seatY + HERO_SIT_H * 0.398 }; };
      const rodBase = () => {
        if (!scenic()) return { x: 210, y: waterY() - 70 };
        const p = heroAt(); return A.heroHand(p.x, p.y, HERO_SIT_H, heroOpts());
      };
      const rodTip = () => {
        if (!scenic()) return { x: 470, y: waterY() - 150 + (g.state === 'reel' ? g.tension * 40 : 0) };
        const b = rodBase(), up = g.state === 'charge' ? g.power * 70 : 0;
        return { x: b.x + 300 - up * 0.6, y: b.y - 120 - up + (g.state === 'reel' ? g.tension * 50 : 0) };
      };
      const watcher = BZ.FANS[(Math.random() * BZ.FANS.length) | 0];
      for (let i = 0; i < 7; i++) g.shadows.push({ x: BZ.rand(400, api.W - 60), y: BZ.rand(waterY() + 60, api.H - 40), a: Math.random() * TAU, v: BZ.rand(15, 35), len: BZ.rand(50, 90), type: BZ.pick(['ji', 'li', 'jin', 'gui']), ph: Math.random() * TAU });
      for (let i = 0; i < 9; i++) g.leaves.push({ x: BZ.rand(360, api.W + 40), y: BZ.rand(waterY() + 20, api.H - 20), r: BZ.rand(30, 60), rot: Math.random() * TAU, f: Math.random() < 0.3 });

      function say(text, c = '#fff3df', dur = 1.4) { g.msg = { text, c, t: 0, dur }; }
      function cast() {
        const W = api.W, p = BZ.clamp(g.power, 0.1, 1);
        g.state = 'flying'; g.fl.fly = 0;
        g.fl.sx = rodTip().x; g.fl.sy = rodTip().y;
        g.fl.x = BZ.lerp(scenic() ? Math.min(rodTip().x - 40, W - 300) : 520, W - 90, p); g.fl.y = waterY() + 40 + p * (api.H - waterY() - 120) * 0.5 + BZ.rand(-10, 10);
        BZ.sound.whoosh(0.5, 0.4);
      }
      function startWait() {
        g.state = 'wait'; g.waitT = BZ.rand(1.6, 4.5); g.nibbles = BZ.randi(0, 2); g.nibT = 0; g.fish = null;
      }
      function hook() {
        if (g.state === 'wait') {
          if (g.nibT > 0) { say('太早了，鱼吓跑了…', '#f0c8b0'); BZ.sound.plop(0.5); g.shadows.forEach((s) => { if (Math.hypot(s.x - g.fl.x, s.y - g.fl.y) < 160) s.flee = 1; }); startWait(); g.waitT += 1.5; }
          else { say('还没咬钩呢', '#e8d5b0', 0.9); }
          return;
        }
        if (g.state === 'bite') {
          g.fish = pickCatch();
          g.state = 'reel'; g.tension = 0.45; g.prog = 0.12; g.slack = 0; g.burstT = BZ.rand(0.8, 1.6);
          BZ.sound.splash(0.8); say('上钩了！收线！', '#ffe7a8', 1);
          splash(g.fl.x, g.fl.y, 14);
        }
      }
      function splash(x, y, n) {
        for (let i = 0; i < n; i++) { const a = -Math.PI / 2 + BZ.rand(-1, 1); const v = BZ.rand(80, 200); g.parts.push({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, t: 0, life: 0.6 }); }
        g.ripples.push({ x, y, t: 0 });
      }
      function land() {
        const f = g.fish, size = Math.round(BZ.rand(f.len[0], f.len[1]) / 10 * 1.2);
        const pts = f.pts + (f.id === 'leaf' ? 0 : Math.round(size * 0.6));
        g.score += pts; g.basket.push(f.id);
        g.show = { f, size, pts, t: 0 };
        g.state = 'show';
        if (f.id === 'gold') { BZ.sound.success(); } else if (f.id === 'leaf') BZ.sound.pop(0.6); else BZ.sound.chime(0.8);
        splash(rodTip().x + 30, waterY(), 10);
      }
      function lose(text) { say(text, '#ffb9a8', 1.6); g.state = 'aim'; g.fl.vis = false; g.fish = null; BZ.sound.snap(); }
      function end() {
        g.over = true;
        const cnt = g.basket.filter((b) => b !== 'leaf').length;
        const grade = BZ.games.gradeOf(g.score, [160, 80, 30]);
        const names = {}; g.basket.forEach((b) => { const c = CATCH.find((x) => x.id === b); names[c.unit] = (names[c.unit] || 0) + 1; });
        api.finish({
          score: g.score, grade, delay: 600,
          title: g.basket.includes('gold') ? '钓到金色锦鲤！' : cnt ? '年年有余！' : '今天鱼不咬钩',
          lines: [`得分 <b>${g.score}</b>　共钓得 <b>${cnt}</b> 条`, Object.entries(names).map(([k, v]) => `${k}×${v}`).join('　') || '鱼篓空空'],
        });
      }
      const press = () => {
        g.hold = true;
        if (g.state === 'aim') { g.state = 'charge'; g.power = 0; g.pdir = 1; }
        else if (g.state === 'wait' || g.state === 'bite') hook();
        else if (g.state === 'show' && g.show.t > 0.5) { g.show = null; g.state = 'aim'; }
      };
      const release = () => { g.hold = false; if (g.state === 'charge') cast(); };

      return {
        _dbg: { g }, // 宣传片录制用的自动演示入口
        start() {},
        key(type, code) { if (['Space', 'ArrowDown', 'KeyS', 'Enter'].includes(code)) type === 'down' ? press() : release(); },
        pointer(type) { if (type === 'down') press(); if (type === 'up') release(); },
        onPause() { g.hold = false; if (g.state === 'charge') g.state = 'aim'; },
        update(dt) {
          if (g.over) return;
          const W = api.W, H = api.H;
          g.t += dt;
          if (g.state !== 'reel' && g.state !== 'show') g.left -= dt;
          if (g.left <= 0 && g.state !== 'reel' && g.state !== 'show') return end();
          if (g.msg) { g.msg.t += dt; if (g.msg.t > g.msg.dur) g.msg = null; }
          if (g.state === 'charge') { g.power += g.pdir * dt * 1.1; if (g.power > 1) { g.power = 1; g.pdir = -1; } if (g.power < 0) { g.power = 0; g.pdir = 1; } }
          if (g.state === 'flying') {
            g.fl.fly += dt / 0.55;
            if (g.fl.fly >= 1) { g.fl.vis = true; BZ.sound.plop(0.9); g.ripples.push({ x: g.fl.x, y: g.fl.y, t: 0 }); startWait(); }
          }
          // 浮漂
          g.fl.dip *= Math.pow(0.02, dt);
          if (g.state === 'wait') {
            g.waitT -= dt;
            if (g.waitT <= 0) {
              if (g.nibbles > 0) { g.nibbles--; g.nibT = 0.45; g.fl.dip = 6; g.waitT = BZ.rand(0.8, 1.6); BZ.sound.tick(0.4); g.ripples.push({ x: g.fl.x, y: g.fl.y, t: 0.5 }); }
              else { g.state = 'bite'; g.biteT = 0.8; g.fl.dip = 22; BZ.sound.splash(0.5); g.ripples.push({ x: g.fl.x, y: g.fl.y, t: 0 }); }
            }
            g.nibT = Math.max(0, g.nibT - dt);
          } else if (g.state === 'bite') {
            g.fl.dip = Math.max(g.fl.dip, 18);
            g.biteT -= dt; if (g.biteT <= 0) { say('鱼溜走了…', '#f0c8b0'); startWait(); }
          } else if (g.state === 'reel') {
            const f = g.fish;
            g.burstT -= dt;
            if (g.burstT <= 0) { g.burst = 0.5 + f.str * 0.6; g.burstT = BZ.rand(0.9, 2.2) - f.str; BZ.sound.splash(0.3); splash(g.fl.x, g.fl.y, 5); }
            g.burst = Math.max(0, g.burst - dt * 1.4);
            const pull = (0.12 + f.str * 0.3) + g.burst * 1.1;
            g.tension += dt * (g.hold ? 0.75 + pull * 0.6 : -0.95 + pull * 0.45);
            g.tension = BZ.clamp(g.tension, 0, 1.05);
            const green = g.tension > 0.35 && g.tension < 0.8;
            if (green && g.hold) g.prog += dt * (0.32 - f.str * 0.16);
            else if (!g.hold) g.prog -= dt * (0.05 + f.str * 0.08);
            else g.prog -= dt * 0.02;
            g.prog = BZ.clamp(g.prog, 0, 1);
            if (g.hold && Math.random() < dt * 14) BZ.sound.reel(0.7);
            if (g.tension < 0.08) g.slack += dt; else g.slack = 0;
            // 浮漂随进度被拉近
            const tip = rodTip();
            g.fl.x += (BZ.lerp(g.fl.x, tip.x + 40, g.prog) - g.fl.x) * dt * 2 + Math.sin(g.t * 7) * g.burst * 3;
            if (g.tension >= 1) lose('线断了！');
            else if (g.slack > 1.3) lose('线太松，鱼跑了…');
            else if (g.prog >= 1) land();
          } else if (g.state === 'show') {
            g.show.t += dt; if (g.show.t > 2.2) { g.show = null; g.state = 'aim'; g.fl.vis = false; }
          }
          // 鱼影
          g.shadows.forEach((s) => {
            s.ph += dt * 5;
            let tx = s.x + Math.cos(s.a) * 40, ty = s.y + Math.sin(s.a) * 20;
            if ((g.state === 'wait' || g.state === 'bite') && s === g.shadows[0]) { tx = g.fl.x - 30; ty = g.fl.y + 30; }
            if (s.flee) { s.flee = Math.max(0, s.flee - dt); tx = s.x + (s.x - g.fl.x); ty = s.y + 30; }
            const ang = Math.atan2(ty - s.y, tx - s.x);
            s.x += Math.cos(ang) * s.v * dt * (s.flee ? 4 : 1); s.y += Math.sin(ang) * s.v * dt * 0.6;
            s.dir = Math.cos(ang) >= 0 ? 1 : -1;
            if (Math.random() < dt * 0.3) s.a = Math.random() * TAU;
            s.x = BZ.clamp(s.x, 360, W - 40); s.y = BZ.clamp(s.y, waterY() + 40, H - 30);
          });
          g.ripples.forEach((r) => (r.t += dt)); g.ripples = g.ripples.filter((r) => r.t < 1.6);
          g.parts.forEach((p) => { p.t += dt; p.x += p.vx * dt; p.y += p.vy * dt; p.vy += 500 * dt; }); g.parts = g.parts.filter((p) => p.t < p.life);
          if (g.state === 'wait' && Math.random() < dt * 0.4) g.ripples.push({ x: g.fl.x, y: g.fl.y, t: 0.8 });
          api.setStats(`得分<b>${g.score}</b>　鱼篓<b>${g.basket.filter((b) => b !== 'leaf').length}</b>　余<b>${Math.max(0, Math.ceil(g.left))}</b>息`);
        },
        draw(c) {
          const W = api.W, H = api.H, wy = waterY();
          // 天光与水面
          const sc = scenic(), L = sc ? lay() : null;
          if (sc) {
            const bg = BZ.images.lvFish;
            c.drawImage(bg, L.ox, L.oy, bg.width / 1920 * 1920 * L.s, bg.height / 1080 * 1080 * L.s);
            // 水面略压暗，鱼影更清楚
            const wg = c.createLinearGradient(0, wy, 0, H); wg.addColorStop(0, 'rgba(60,70,40,0)'); wg.addColorStop(1, 'rgba(50,55,30,.28)');
            c.fillStyle = wg; c.fillRect(0, wy, W, H - wy);
          } else {
            const sky = c.createLinearGradient(0, 0, 0, wy); sky.addColorStop(0, '#d7c294'); sky.addColorStop(1, '#c4a86c');
            c.fillStyle = sky; c.fillRect(0, 0, W, wy);
            const wat = c.createLinearGradient(0, wy, 0, H); wat.addColorStop(0, '#a99a6a'); wat.addColorStop(1, '#6f6a48');
            c.fillStyle = wat; c.fillRect(0, wy, W, H - wy);
            if (BZ.images.silk) { c.globalAlpha = 0.28; A.silkFill(c, W, H, BZ.images.silk, 0); c.globalAlpha = 1; }
            // 远岸荷花
            for (let i = 0; i < 9; i++) { const x = 420 + i * (W - 380) / 9; A.lotusLeaf(c, x, wy + 6, 34, 0.25, i, 1); if (i % 3 === 1) A.lotusFlower(c, x + 10, wy - 4, 0.7, 0.8, Math.sin(api.time + i) * 0.05); }
          }
          // 水纹
          c.strokeStyle = sc ? 'rgba(60,55,35,.18)' : 'rgba(60,55,35,.35)'; c.lineWidth = 1.2;
          for (let i = 0; i < 14; i++) {
            const y = wy + 30 + i * (H - wy) / 14, off = (api.time * 12 + i * 37) % 120;
            c.beginPath(); for (let x = -120 + off; x < W; x += 120) { c.moveTo(x, y); c.quadraticCurveTo(x + 30, y - 4, x + 60, y); } c.stroke();
          }
          // 鱼影（水下）
          g.shadows.forEach((s) => { c.globalAlpha = 0.28; A.fish(c, s.type, s.x, s.y, s.len, s.dir > 0 ? 0 : Math.PI, s.ph); c.globalAlpha = 1; });
          g.leaves.forEach((l, i) => { A.lotusLeaf(c, l.x, l.y, l.r, 0.4, l.rot + Math.sin(api.time * 0.5 + i) * 0.05); if (l.f) A.lotusFlower(c, l.x + l.r * 0.3, l.y - 6, 0.9, 1, Math.sin(api.time + i) * 0.04); });
          g.ripples.forEach((r) => A.ripple(c, r.x, r.y + 4, 8 + r.t * 40, 1 - r.t / 1.6, 0.3));
          // 栏杆与钓鱼童子
          if (sc) {
            // 栏边看热闹的伙伴 + 坐在平台边的主角
            const t = api.time, ex = g.state === 'reel' || g.state === 'bite' ? 1 : 0;
            A.drawKidCut(c, watcher, L.seatX - 150 * L.s / 1.07, L.seatY + 4, 150, { shadow: false, rot: Math.sin(t * 1.1) * 0.02 + ex * Math.sin(t * 8) * 0.02, head: 0.05 + Math.sin(t * 0.8) * 0.05 + ex * 0.05, dy: ex ? -Math.abs(Math.sin(t * 7)) * 5 : 0 });
            const p = heroAt(); A.heroRig(c, p.x, p.y, HERO_SIT_H, heroOpts());
          } else {
            const rs = Math.min(H * 0.8 / rail.height, W * 0.42 / rail.width);
            c.drawImage(rail, -30, wy - rail.height * rs * 0.78, rail.width * rs, rail.height * rs);
            if (fisher) { const img = A.kidCanvas(fisher.id); c.drawImage(img, 120, wy - 230, 150, 210); }
          }
          // 鱼竿
          const base = rodBase(), tip = rodTip();
          const bend = g.state === 'reel' ? g.tension * 60 : g.state === 'charge' ? -g.power * 40 : 0;
          c.beginPath(); c.moveTo(base.x, base.y); c.quadraticCurveTo((base.x + tip.x) / 2, (base.y + tip.y) / 2 - 30 + bend, tip.x, tip.y);
          A.inkStroke(c, 4, '#6b4a22'); c.beginPath(); c.moveTo(base.x, base.y); c.quadraticCurveTo((base.x + tip.x) / 2, (base.y + tip.y) / 2 - 30 + bend, tip.x, tip.y); A.inkStroke(c, 1.5, '#b08a50');
          // 渔线 & 浮漂
          let fx = g.fl.x, fy = g.fl.y + g.fl.dip;
          if (g.state === 'flying') { const u = g.fl.fly; fx = BZ.lerp(g.fl.sx, g.fl.x, u); fy = BZ.lerp(g.fl.sy, g.fl.y, u) - Math.sin(u * Math.PI) * 120; }
          if (g.fl.vis || g.state === 'flying') {
            const tight = g.state === 'reel' ? g.tension : 0.1;
            c.beginPath(); c.moveTo(tip.x, tip.y); c.quadraticCurveTo((tip.x + fx) / 2, Math.max(tip.y, fy) + 30 * (1 - tight), fx, fy);
            c.strokeStyle = g.state === 'reel' && g.tension > 0.85 ? 'rgba(200,40,30,.9)' : 'rgba(40,30,20,.7)'; c.lineWidth = 1.1; c.stroke();
            c.save(); c.translate(fx, fy - 6); c.beginPath(); c.ellipse(0, 0, 4, 9, 0, 0, TAU); c.fillStyle = '#b3261e'; c.fill(); A.inkStroke(c, 1);
            c.fillStyle = '#f6eedb'; c.fillRect(-4, 2, 8, 4); c.restore();
            if (g.state === 'bite') A.text(c, '！', fx, fy - 46, 44, '#ffe7a8', 'center', { stroke: '#8c1c16', strokeW: 6 });
            if (g.state === 'reel') { c.globalAlpha = 0.6; A.fish(c, g.fish.id === 'turtle' || g.fish.id === 'leaf' ? 'ji' : g.fish.id, fx + 20, fy + 34, 60, Math.sin(api.time * 9) * 0.4 + Math.PI, api.time * 20); c.globalAlpha = 1; }
          }
          g.parts.forEach((p) => { c.fillStyle = `rgba(240,245,240,${1 - p.t / p.life})`; c.beginPath(); c.arc(p.x, p.y, 3, 0, TAU); c.fill(); });
          // 蓄力条 / 线劲条
          if (g.state === 'charge' || g.state === 'aim') {
            const bx = 220, by = H - 60, bw = 260;
            c.fillStyle = 'rgba(40,28,16,.6)'; c.fillRect(bx, by, bw, 16);
            c.fillStyle = '#d9b15a'; c.fillRect(bx, by, bw * g.power, 16);
            A.text(c, g.state === 'aim' ? '按住蓄力，松开抛竿' : '力道', bx + bw / 2, by - 18, 20, '#fff3df', 'center', { stroke: '#3a1a0a', strokeW: 4 });
          }
          if (g.state === 'reel') {
            const mx = W - 80, my = H * 0.25, mh = H * 0.5;
            c.fillStyle = 'rgba(40,28,16,.6)'; c.fillRect(mx - 16, my, 32, mh);
            c.fillStyle = 'rgba(122,160,96,.55)'; c.fillRect(mx - 16, my + mh * (1 - 0.8), 32, mh * 0.45);
            const ty = my + mh * (1 - BZ.clamp(g.tension, 0, 1));
            c.fillStyle = g.tension > 0.8 ? '#e5484d' : g.tension < 0.35 ? '#e9c46a' : '#f6f0dc'; c.fillRect(mx - 22, ty - 4, 44, 8);
            A.text(c, '线劲', mx, my + mh + 22, 18, '#fff3df', 'center', { stroke: '#3a1a0a', strokeW: 4 });
            const pw = Math.min(420, W * 0.4); c.fillStyle = 'rgba(40,28,16,.6)'; c.fillRect(W / 2 - pw / 2, 70, pw, 14);
            c.fillStyle = '#7aa060'; c.fillRect(W / 2 - pw / 2, 70, pw * g.prog, 14);
            A.text(c, g.hold ? '收线中…' : '按住收线', W / 2, 104, 20, '#fff3df', 'center', { stroke: '#3a1a0a', strokeW: 4 });
          }
          // 渔获卡
          if (g.show) {
            const s = g.show, u = Math.min(1, s.t * 4), cx = W / 2, cy = H * 0.45;
            c.save(); c.globalAlpha = u; c.translate(cx, cy); c.scale(0.8 + u * 0.2, 0.8 + u * 0.2);
            c.fillStyle = 'rgba(243,231,203,.95)'; c.beginPath(); A.roundRect(c, -170, -110, 340, 220, 10); c.fill(); A.inkStroke(c, 2, '#8a6a40');
            if (s.f.id === 'turtle') A.turtle(c, 0, -20, 2, Math.sin(api.time * 2) * 0.2, api.time * 5);
            else if (s.f.id === 'leaf') A.lotusLeaf(c, 0, -20, 60, 0.7, 0.4);
            else A.fish(c, s.f.id, 0, -20, 150, Math.sin(api.time * 3) * 0.08, api.time * 8);
            A.text(c, s.f.id === 'leaf' ? '钓到一片荷叶' : `${s.f.unit}　${s.size} 寸`, 0, 52, 26, '#2a1f15');
            A.text(c, `+${s.pts}`, 0, 88, 24, '#b3261e');
            c.restore();
            if (s.f.id === 'gold') for (let i = 0; i < 3; i++) A.sparkle(c, cx + Math.cos(api.time * 3 + i * 2) * 150, cy + Math.sin(api.time * 3 + i * 2) * 80, 12, 1);
          }
          if (g.msg) A.text(c, g.msg.text, W / 2, H * 0.2, 32, g.msg.c, 'center', { stroke: 'rgba(40,20,10,.85)', strokeW: 6, alpha: 1 - Math.max(0, g.msg.t - g.msg.dur + 0.3) / 0.3 });
        },
      };
    },
  });
})();
