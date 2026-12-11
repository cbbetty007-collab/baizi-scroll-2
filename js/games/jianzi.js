// 梅下蹴鞠：移动红衣童子接住下落的彩鞠，在合适高度踢起，连踢不落地
// （画中原型：《长春百子图》卷尾冬院梅树下踢球的孩子；游戏 id 沿用 jianzi）
(function () {
  const BZ = window.BZ, A = BZ.art;
  const TAU = Math.PI * 2;
  const KICKS = [
    { n: '搭', d: '脚背' }, { n: '拐', d: '脚外侧' }, { n: '膝', d: '膝盖' }, { n: '蹬', d: '脚掌' },
    { n: '转身踢', d: '转身' }, { n: '过肩', d: '高球' }, { n: '凌空', d: '腾空' }, { n: '鞠不离足', d: '连踢' },
  ];
  // 彩鞠：十二片皮革缝成的球，随滚动转
  function ball(c, x, y, r, rot) {
    c.save(); c.translate(x, y);
    const gr = c.createRadialGradient(-r * 0.35, -r * 0.35, r * 0.1, 0, 0, r);
    gr.addColorStop(0, '#f6d58a'); gr.addColorStop(0.6, '#c9822e'); gr.addColorStop(1, '#7a4214');
    c.beginPath(); c.arc(0, 0, r, 0, TAU); c.fillStyle = gr; c.fill();
    c.clip(); c.rotate(rot);
    const cols = ['rgba(179,38,30,.75)', 'rgba(46,110,150,.7)', 'rgba(60,120,70,.65)'];
    for (let i = 0; i < 6; i++) {
      const a = i * TAU / 6;
      c.beginPath(); c.ellipse(Math.cos(a) * r * 0.55, Math.sin(a) * r * 0.55, r * 0.32, r * 0.2, a, 0, TAU);
      c.fillStyle = cols[i % 3]; c.fill();
    }
    c.strokeStyle = 'rgba(60,30,10,.7)'; c.lineWidth = Math.max(1, r * 0.06);
    for (let i = 0; i < 3; i++) { c.beginPath(); c.ellipse(0, 0, r, r * (0.25 + i * 0.3), i * 1.05, 0, TAU); c.stroke(); }
    c.restore();
    c.beginPath(); c.arc(x, y, r, 0, TAU); c.strokeStyle = 'rgba(50,25,8,.85)'; c.lineWidth = 1.6; c.stroke();
  }

  BZ.games.register('jianzi', {
    title: '梅下蹴鞠', glyph: '鞠', sub: '冬院梅树下，几个孩子围着一只彩鞠，你一脚我一脚',
    rules: '彩鞠落下来时，让红衣童子<b>走到它底下</b>，在它落到<b>膝盖高度</b>时踢起来。<br>' +
      '移动：<kbd>←</kbd><kbd>→</kbd> / <kbd>A</kbd><kbd>D</kbd>，或移动鼠标、手指拖动<br>' +
      '踢：<kbd>空格</kbd> / <kbd>↑</kbd> / 点击屏幕<br>' +
      '踢在正好的高度叫「妙」，球飞得直；太高太低都会歪。踢到 15 下起会起风。<br>' +
      '球落地就结束：<b>15</b> 下得「乙」，<b>30</b> 下得「甲」。',
    bestText: (b) => `${b.score} 下`,
    create(api) {
      const g = {
        px: 0, vx: 0, face: 1, kickT: 9, kickWin: 0, kicks: 0, perfect: 0, streakPerfect: 0, best: 0,
        sh: { x: 0, y: 0, vx: 0, vy: 0, ang: 0, va: 0 }, started: false, over: false,
        pops: [], parts: [], wind: 0, windT: 0, windTarget: 0, streaks: [], ptrX: null, cheer: 0,
      };
      const bg = api.region([860, 290, 820, 399], 1.6);
      const fans = BZ.ASSETS.kids.filter((k) => k.g === 'cuju').slice(0, 4).map((k) => k.id);
      // 观众：画中梅树下一起踢球的四个孩子（抠图）
      const cheerers = fans;
      const ground = () => api.H * 0.83;
      const HEIGHT = () => Math.min(270, api.H * 0.36);

      function reset() {
        g.px = api.W / 2; g.sh.x = api.W / 2 + 30; g.sh.y = ground() - HEIGHT() * 1.4; g.sh.vx = 0; g.sh.vy = -160;
      }
      reset();

      function footPos() {
        const h = HEIGHT();
        return { x: g.px + g.face * h * 0.18, y: ground() - h * 0.3 };
      }
      function tryKick() {
        if (g.kickT < 0.18) return;
        g.kickT = 0; g.kickWin = 0.14;
        BZ.sound.whoosh(0.3, 0.15);
      }
      function doKick() {
        const h = HEIGHT(), s = g.sh;
        const ideal = ground() - h * 0.36;
        const dy = Math.abs(s.y - ideal) / (h * 0.32);
        const fp = footPos();
        const dx = (s.x - fp.x) / (h * 0.28);
        const q = BZ.clamp(1 - dy * 0.8 - Math.abs(dx) * 0.4, 0, 1);
        const gust = g.kicks >= 15 ? 1 : 0;
        s.vy = -(560 + q * 140 + Math.min(g.kicks, 40) * 2);
        s.vx = dx * 90 + (1 - q) * BZ.rand(-160, 160) + (api.W / 2 - s.x) * 0.25 - g.wind * 0.3 * gust;
        s.va = BZ.rand(-6, 6);
        g.kicks++;
        g.kickWin = 0;
        g.cheer = 1;
        const perfect = q > 0.72;
        if (perfect) { g.perfect++; g.streakPerfect++; } else g.streakPerfect = 0;
        const name = perfect ? KICKS[Math.min(KICKS.length - 1, Math.floor(g.streakPerfect / 2) + (g.kicks % 3))] : KICKS[g.kicks % 2];
        g.pops.push({ x: s.x, y: s.y - 30, text: (perfect ? '妙·' : '') + name.n, c: perfect ? '#ffe7a8' : '#f6e6c8', t: 0 });
        if (g.kicks % 10 === 0) g.pops.push({ x: api.W / 2, y: api.H * 0.2, text: `${BZ.cnNum(g.kicks)}下！`, c: '#ffe7a8', t: 0, big: true });
        BZ.sound.kick(0.9);
        if (perfect) BZ.sound.pluck(Math.min(12, g.streakPerfect + 2), 0.4);
        for (let i = 0; i < 6; i++) { const a = Math.random() * TAU; g.parts.push({ x: s.x, y: s.y, vx: Math.cos(a) * 120, vy: Math.sin(a) * 120 - 60, t: 0, life: 0.5, c: BZ.pick(['#c0392b', '#2e7d5b', '#d9a23a', '#3b6aa0']) }); }
      }
      function fail() {
        g.over = true;
        BZ.sound.plop(0.8);
        const n = g.kicks;
        const grade = BZ.games.gradeOf(n, [30, 15, 6]);
        api.finish({
          score: n, grade, delay: 900,
          title: n >= 30 ? '鞠不离足！' : n >= 15 ? '踢得好！' : n >= 6 ? '有点样子了' : '球落地啦',
          lines: [`连踢 <b>${n}</b> 下`, `其中「妙」踢 <b>${g.perfect}</b> 下`],
        });
      }

      return {
        _dbg: { g, ideal: () => ground() - HEIGHT() * 0.36, footPos }, // 宣传片录制用的自动演示入口
        start() { g.started = true; },
        key(type, code) {
          if (type === 'down' && ['Space', 'ArrowUp', 'KeyW', 'KeyJ'].includes(code)) tryKick();
          if (type === 'down' && ['ArrowLeft', 'ArrowRight', 'KeyA', 'KeyD'].includes(code)) g.ptrX = null;
        },
        pointer(type, x) {
          if (type === 'down') { tryKick(); }
          if (type === 'move' || type === 'down') g.ptrX = x;
        },
        update(dt) {
          const W = api.W, keys = api.keys;
          // 移动
          let dir = 0;
          if (keys.has('ArrowLeft') || keys.has('KeyA')) dir -= 1;
          if (keys.has('ArrowRight') || keys.has('KeyD')) dir += 1;
          let want = dir * 420;
          if (!dir && g.ptrX != null) { const d = g.ptrX - g.px; want = BZ.clamp(d * 6, -460, 460); if (Math.abs(d) < 4) want = 0; }
          g.vx += (want - g.vx) * Math.min(1, dt * 12);
          g.px = BZ.clamp(g.px + g.vx * dt, 80, W - 80);
          if (Math.abs(g.vx) > 20) g.face = g.vx > 0 ? 1 : -1;
          // 风
          if (g.kicks >= 15) {
            g.windT -= dt;
            if (g.windT <= 0) { g.windT = BZ.rand(3, 6); g.windTarget = BZ.rand(-1, 1) * Math.min(170, 60 + g.kicks * 3); }
            g.wind += (g.windTarget - g.wind) * Math.min(1, dt * 0.8);
            if (Math.random() < Math.abs(g.wind) / 600) g.streaks.push({ x: g.wind > 0 ? -50 : W + 50, y: BZ.rand(api.H * 0.1, ground() - 40), t: 0 });
          }
          g.streaks.forEach((s) => { s.t += dt; s.x += g.wind * 4 * dt; }); g.streaks = g.streaks.filter((s) => s.t < 2);
          // 毽子
          const s = g.sh;
          s.vy += 980 * dt;
          if (s.vy > 400) s.vy += (400 - s.vy) * Math.min(1, dt * 6); // 空心皮球，落得不快
          s.vx += (g.wind * 0.9 - s.vx * 0.5) * dt;
          s.x += s.vx * dt; s.y += s.vy * dt;
          if (s.x < 30) { s.x = 30; s.vx = Math.abs(s.vx) * 0.5; }
          if (s.x > W - 30) { s.x = W - 30; s.vx = -Math.abs(s.vx) * 0.5; }
          const target = s.vy > 0 ? 0 : Math.PI; s.ang += ((Math.sign(s.vx) * 0.3) - s.ang) * dt * 2; s.va *= 0.96;
          // 踢腿判定
          g.kickT += dt;
          if (g.kickWin > 0) {
            g.kickWin -= dt;
            const fp = footPos(), h = HEIGHT();
            if (s.vy > -100 && Math.abs(s.x - fp.x) < h * 0.3 && s.y > ground() - h * 0.78 && s.y < ground() - 8) doKick();
          }
          if (!g.over && s.y >= ground() - 6) { s.y = ground() - 6; fail(); }
          g.cheer = Math.max(0, g.cheer - dt * 2);
          g.pops.forEach((p) => (p.t += dt)); g.pops = g.pops.filter((p) => p.t < (p.big ? 1.4 : 0.8));
          g.parts.forEach((p) => { p.t += dt; p.x += p.vx * dt; p.y += p.vy * dt; p.vy += 300 * dt; }); g.parts = g.parts.filter((p) => p.t < p.life);
          api.setStats(`连踢<b>${g.kicks}</b>　妙<b>${g.perfect}</b>${g.kicks >= 15 ? `　风<b>${g.wind > 20 ? '→' : g.wind < -20 ? '←' : '·'}</b>` : ''}`);
        },
        idle(dt) { g.sh.y += Math.sin(api.time * 3) * 0.2; },
        draw(c) {
          const W = api.W, H = api.H, gy = ground();
          const court = BZ.images.lvCourt, b = court || bg;
          const s = Math.max(W / b.width, H / b.height);
          c.drawImage(b, (W - b.width * s) / 2, (H - b.height * s) * 0.6, b.width * s, b.height * s);
          c.fillStyle = court ? 'rgba(238,222,186,.18)' : 'rgba(238,222,186,.62)'; c.fillRect(0, 0, W, H);
          const gr = c.createLinearGradient(0, gy - 40, 0, H); gr.addColorStop(0, 'rgba(120,85,40,0)'); gr.addColorStop(1, 'rgba(90,60,25,.45)');
          c.fillStyle = gr; c.fillRect(0, gy - 40, W, H);
          // 观众
          const cutFans = A.kidCut(cheerers[0]);
          if (cutFans) cheerers.forEach((id, i) => {
            const left = i < 2, fx = left ? 80 + i * 130 : W - 80 - (i - 2) * 130;
            const t = api.time * (0.9 + i * 0.13) + i * 1.7;
            const b = Math.abs(Math.sin(api.time * 8 + i)) * g.cheer * 16;
            A.drawKidCut(c, id, fx, gy - 24 - (i % 2) * 16, 230 - (i % 2) * 18, { dy: -b, flip: !left, rot: Math.sin(t * 1.4) * 0.03, head: Math.sin(t) * 0.08 + g.cheer * Math.sin(api.time * 12 + i) * 0.08 });
          });
          else fans.forEach((id, i) => {
            const img = A.kidCanvas(id); const fx = i < 2 ? 70 + i * 110 : W - 70 - (i - 2) * 110; const fy = gy - 150;
            const b = Math.abs(Math.sin(api.time * 6 + i)) * g.cheer * 14;
            c.drawImage(img, fx - 60, fy - b, 120, 168);
          });
          // 风痕
          g.streaks.forEach((st) => {
            c.beginPath(); c.moveTo(st.x, st.y); c.quadraticCurveTo(st.x + 40, st.y - 8, st.x + 90, st.y);
            c.strokeStyle = `rgba(90,70,40,${0.35 * (1 - st.t / 2)})`; c.lineWidth = 2; c.stroke();
          });
          // 踢腿理想高度提示
          const h = HEIGHT(), ideal = gy - h * 0.36;
          c.save(); c.setLineDash([6, 8]); c.beginPath(); c.moveTo(g.px - 90, ideal); c.lineTo(g.px + 90, ideal);
          c.strokeStyle = 'rgba(179,38,30,.35)'; c.lineWidth = 2; c.stroke(); c.restore();
          // 球影
          const sh = g.sh, d = BZ.clamp((gy - sh.y) / 500, 0, 1);
          c.beginPath(); c.ellipse(sh.x, gy, 16 * (1 - d * 0.6), 4, 0, 0, TAU); c.fillStyle = `rgba(40,25,10,${0.3 * (1 - d * 0.7)})`; c.fill();
          // 童子
          const kt = g.kickT, kickA = kt < 0.22 ? Math.sin(kt / 0.22 * Math.PI) : 0;
          const walk = Math.abs(g.vx) > 30 ? Math.sin(api.time * 14) * 0.3 : 0;
          A.heroPose(c, g.px, gy, h, { facing: g.face, legL: walk, legR: -walk - kickA * 1.25, lift: kickA, bob: walk ? -Math.abs(Math.cos(api.time * 14)) * 2 : 0 });
          // 彩鞠
          g.roll = (g.roll || 0) + (sh.vx * 0.01 + sh.va * 0.05) * 0.016;
          ball(c, sh.x, sh.y, 19, g.roll + api.time * 2);
          // 粒子与文字
          g.parts.forEach((p) => { c.fillStyle = p.c; c.globalAlpha = 1 - p.t / p.life; c.fillRect(p.x, p.y, 4, 4); c.globalAlpha = 1; });
          g.pops.forEach((p) => {
            const u = p.t / (p.big ? 1.4 : 0.8);
            A.text(c, p.text, p.x, p.y - u * 40, p.big ? 44 : 24, p.c, 'center', { stroke: 'rgba(40,20,10,.85)', strokeW: 5, alpha: 1 - u * u });
          });
          A.text(c, String(g.kicks), W / 2, H * 0.12 + 20, 64, 'rgba(179,38,30,.85)', 'center', { stroke: 'rgba(255,245,225,.8)', strokeW: 6 });
        },
      };
    },
  });
})();
