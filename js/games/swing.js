// 荡秋千：秋千荡到最低点时「蹬」一下，越荡越高，去够两边枝头的桃花与福钱；荡过了头会吓一跳
// （画中原型：《长春百子图》卷首春园里高高的秋千架）
(function () {
  const BZ = window.BZ, A = BZ.art;
  const TAU = Math.PI * 2;
  const DURATION = 60;
  const G_L = 6.6;          // g/L：摆动周期约 2.45 秒
  const DAMP = 0.1;
  const DANGER = 1.42;      // 约 81°：荡过这个角度就「太高了」
  const WIN = 0.2;          // 最低点附近的蹬腿窗口（弧度）

  BZ.games.register('swing', {
    title: '荡秋千', glyph: '秋', sub: '春园里搭着高高的秋千架，伙伴喊：「轮到你啦！」',
    rules: '秋千每次荡过<b>最低点</b>时（下面的金色光圈亮起），按 <kbd>空格</kbd> / 点击屏幕<b>蹬一下</b>，就会越荡越高。<br>' +
      '蹬得越准，加的劲越大；在高处乱蹬反而会泄劲。<br>' +
      '荡到两边去够<b>桃花</b>（+5）和<b>福钱</b>（+15），越高的越值钱；顶上偶尔有金色的「<b>春</b>」字（+40）。<br>' +
      '可别荡过了头——超过顶上的红线会吓一跳，掉一次胆（共三次）。<br>' +
      '荡满 60 息：<b>260</b> 分得「乙」，<b>460</b> 分得「甲」。',
    bestText: (b) => `${b.score} 分`,
    create(api) {
      const g = {
        t: 0, left: DURATION, score: 0, lives: 3, th: 0.18, om: 0, pumpT: 9, pumps: 0, perfect: 0,
        items: [], spawnT: 0.2, pops: [], parts: [], petals: [], scare: 0, maxA: 0, over: false, lastSide: 0, cheer: 0,
      };
      const bgSrc = api.region([5300, 0, 639, 345], 2.2);
      const fans = [106, 105, 108, 107].filter((id) => BZ.ASSETS.kids[id]);
      const pivot = () => ({ x: api.W / 2, y: api.H * 0.08 });
      const ropeL = () => api.H * 0.64;
      const seat = (th = g.th) => { const p = pivot(), L = ropeL(); return { x: p.x + Math.sin(th) * L, y: p.y + Math.cos(th) * L }; };
      const HERO_H = () => Math.min(200, api.H * 0.27);
      for (let i = 0; i < 14; i++) g.petals.push({ x: Math.random() * api.W, y: Math.random() * api.H, r: Math.random() * TAU, v: BZ.rand(16, 40), s: BZ.rand(0.8, 1.6) });

      function spawn() {
        const side = Math.random() < 0.5 ? -1 : 1;
        const hi = Math.min(1.32, 0.45 + g.maxA * 0.75 + Math.random() * 0.35);
        const a = side * BZ.rand(0.35, hi);
        const r = Math.random();
        const type = Math.abs(a) > 1.12 && r < 0.3 ? 'chun' : r < 0.42 ? 'coin' : 'flower';
        g.items.push({ a, type, t: 0, life: BZ.rand(5, 8), sp: Math.random() * TAU });
      }
      function pump() {
        if (g.over || g.pumpT < 0.25) return;
        g.pumpT = 0; g.pumps++;
        const near = Math.abs(g.th) < WIN && Math.abs(g.om) > 0.25;
        if (near) {
          const q = 1 - Math.abs(g.th) / WIN;
          g.om += Math.sign(g.om) * (0.34 + q * 0.42);
          if (q > 0.6) { g.perfect++; g.pops.push({ ...seat(), text: '好劲！', c: '#ffe7a8', t: 0 }); BZ.sound.pluck(6 + Math.min(5, Math.round(Math.abs(g.th) * 4)), 0.5); }
          else g.pops.push({ ...seat(), text: '蹬', c: '#f6e6c8', t: 0 });
          BZ.sound.whoosh(0.4, 0.25);
          g.cheer = 0.6;
        } else {
          g.om *= 0.9;
          g.pops.push({ ...seat(), text: '泄劲', c: '#d9c3a0', t: 0 });
        }
      }
      function scare() {
        g.lives--; g.scare = 1.2; g.om *= 0.35; g.th = BZ.clamp(g.th, -1.2, 1.2);
        g.pops.push({ x: api.W / 2, y: api.H * 0.2, text: '太高了！吓一跳', c: '#ffb9a8', t: 0, big: true });
        BZ.sound.snap();
        if (g.lives <= 0) end();
      }
      function end() {
        if (g.over) return;
        g.over = true;
        const sc = Math.round(g.score), grade = BZ.games.gradeOf(sc, [460, 260, 110]);
        api.finish({
          score: sc, grade, delay: 900,
          title: g.lives > 0 ? (grade === '甲' ? '春风得意！' : '荡得真高') : '吓得不敢荡了',
          lines: [`得分 <b>${sc}</b>`, `最高荡到 <b>${Math.round(g.maxA * 180 / Math.PI)}</b> 度　好劲 <b>${g.perfect}</b> 回`, `剩下胆量 <b>${Math.max(0, g.lives)}</b> / 3`],
        });
      }

      return {
        _dbg: { g, WIN }, // 宣传片录制用的自动演示入口
        start() { g.om = 0.6; },
        key(type, code) { if (type === 'down' && ['Space', 'ArrowUp', 'KeyW', 'KeyJ', 'Enter'].includes(code)) pump(); },
        pointer(type) { if (type === 'down') pump(); },
        update(dt) {
          if (g.over) return;
          g.t += dt; g.left -= dt; g.pumpT += dt;
          if (g.left <= 0) return end();
          // 单摆
          const steps = 4, h = dt / steps;
          for (let i = 0; i < steps; i++) {
            const acc = -G_L * Math.sin(g.th) - DAMP * g.om;
            g.om += acc * h; g.th += g.om * h;
          }
          const amp = Math.abs(g.th);
          g.maxA = Math.max(g.maxA, amp);
          if (amp > DANGER && g.scare <= 0) scare();
          g.scare = Math.max(0, g.scare - dt);
          g.cheer = Math.max(0, g.cheer - dt);
          // 高处得分
          g.score += dt * amp * 2.2;
          // 花与钱
          g.spawnT -= dt;
          if (g.spawnT <= 0 && g.items.length < 6) { spawn(); g.spawnT = BZ.rand(0.8, 1.5); }
          const s = seat();
          g.items = g.items.filter((it) => {
            it.t += dt; it.sp += dt * 3;
            const p = seat(it.a);
            if (Math.hypot(p.x - s.x, p.y - s.y) < 46) {
              const pts = it.type === 'chun' ? 40 : it.type === 'coin' ? 15 : 5;
              const bonus = Math.round(Math.abs(it.a) * 6);
              g.score += pts + bonus;
              g.pops.push({ x: p.x, y: p.y - 30, text: `+${pts + bonus}`, c: it.type === 'chun' ? '#ffd36a' : '#ffe7a8', t: 0 });
              BZ.sound.pluck(it.type === 'chun' ? 12 : 7 + (g.pumps % 4), 0.6);
              for (let i = 0; i < 10; i++) { const a = Math.random() * TAU; g.parts.push({ x: p.x, y: p.y, vx: Math.cos(a) * 140, vy: Math.sin(a) * 140, t: 0, life: 0.6, c: it.type === 'flower' ? '#f3a6b8' : '#ffe39a' }); }
              return false;
            }
            return it.t < it.life;
          });
          g.petals.forEach((p) => { p.y += p.v * dt; p.x += Math.sin(api.time + p.r) * 10 * dt + 8 * dt; p.r += dt; if (p.y > api.H + 10) { p.y = -10; p.x = Math.random() * api.W; } });
          g.pops.forEach((p) => (p.t += dt)); g.pops = g.pops.filter((p) => p.t < (p.big ? 1.4 : 0.8));
          g.parts.forEach((p) => { p.t += dt; p.x += p.vx * dt; p.y += p.vy * dt; p.vy += 220 * dt; }); g.parts = g.parts.filter((p) => p.t < p.life);
          api.setStats(`得分<b>${Math.round(g.score)}</b>　高度<b>${Math.round(amp * 180 / Math.PI)}°</b>　胆量<b>${'秋'.repeat(Math.max(0, g.lives))}</b>　余<b>${Math.max(0, Math.ceil(g.left))}</b>息`);
        },
        draw(c) {
          const W = api.W, H = api.H, P = pivot(), L = ropeL(), S = seat();
          // 背景：画中春园（桃花、溪桥）
          const sc = Math.max(W / bgSrc.width, H / bgSrc.height);
          c.drawImage(bgSrc, (W - bgSrc.width * sc) / 2, (H - bgSrc.height * sc) / 2, bgSrc.width * sc, bgSrc.height * sc);
          c.fillStyle = 'rgba(246,232,200,.42)'; c.fillRect(0, 0, W, H);
          const gy = H * 0.93;
          const gr = c.createLinearGradient(0, gy - 60, 0, H); gr.addColorStop(0, 'rgba(120,90,45,0)'); gr.addColorStop(1, 'rgba(95,70,30,.4)');
          c.fillStyle = gr; c.fillRect(0, gy - 60, W, H);
          // 危险线
          c.save(); c.setLineDash([10, 10]); c.strokeStyle = 'rgba(179,38,30,.45)'; c.lineWidth = 2;
          [-1, 1].forEach((d) => { c.beginPath(); c.arc(P.x, P.y, L, Math.PI / 2 - d * DANGER - 0.04, Math.PI / 2 - d * DANGER + 0.04); c.stroke(); });
          c.restore();
          // 秋千架：两根立柱、横梁、斜撑
          const postW = Math.max(10, W * 0.009);
          [-1, 1].forEach((d) => {
            const x = P.x + d * W * 0.2;
            c.fillStyle = '#7a3b1c'; c.fillRect(x - postW / 2, P.y - 14, postW, gy - P.y + 14);
            c.beginPath(); c.moveTo(x, gy - H * 0.32); c.lineTo(x + d * W * 0.07, gy); A.inkStroke(c, postW * 0.7, '#6b3318');
            A.inkStroke(c, 1, 'rgba(30,15,5,.6)');
          });
          c.fillStyle = '#8a4422'; c.fillRect(P.x - W * 0.2 - postW, P.y - 18, W * 0.4 + postW * 2, postW * 1.3);
          c.strokeStyle = 'rgba(30,15,5,.7)'; c.lineWidth = 1.2; c.strokeRect(P.x - W * 0.2 - postW, P.y - 18, W * 0.4 + postW * 2, postW * 1.3);
          // 观众：画中春园里看秋千的孩子
          fans.forEach((id, i) => {
            const left = i < 2, fx = left ? W * (0.08 + i * 0.1) : W * (0.92 - (i - 2) * 0.1);
            const hop = g.cheer > 0.05 ? Math.abs(Math.sin(api.time * 9 + i)) * g.cheer * 14 : 0;
            A.drawKidCut(c, id, fx, gy - (i % 2) * 10, 210 - (i % 2) * 16, { dy: -hop, flip: !left, rot: Math.sin(api.time * 1.3 + i) * 0.02, head: Math.sin(api.time + i) * 0.06 + (g.scare > 0 ? 0.1 : 0) });
          });
          // 最低点的蹬腿光圈
          const low = { x: P.x, y: P.y + L };
          const on = Math.abs(g.th) < WIN && Math.abs(g.om) > 0.25;
          c.beginPath(); c.ellipse(low.x, low.y + 20, 70, 18, 0, 0, TAU);
          c.fillStyle = on ? 'rgba(255,215,120,.35)' : 'rgba(255,240,210,.12)'; c.fill();
          c.strokeStyle = on ? 'rgba(255,215,120,.9)' : 'rgba(255,240,210,.35)'; c.lineWidth = on ? 3 : 1.5; c.stroke();
          // 花与钱
          for (const it of g.items) {
            const p = seat(it.a), fade = Math.min(1, it.t * 3, (it.life - it.t) * 2);
            c.globalAlpha = fade;
            if (it.type === 'flower') {
              for (let k = 0; k < 5; k++) A.petal(c, p.x + Math.cos(k * TAU / 5 + it.sp * 0.2) * 9, p.y + Math.sin(k * TAU / 5 + it.sp * 0.2) * 9, 2.2, k * TAU / 5, '#f0a3b6');
              c.beginPath(); c.arc(p.x, p.y, 4, 0, TAU); c.fillStyle = '#e9c46a'; c.fill();
            } else if (it.type === 'coin') A.coin(c, p.x, p.y, 17, it.sp);
            else A.seal(c, '春', p.x, p.y, 40, { style: 'bai', color: '#c98a1a', rot: Math.sin(it.sp) * 0.1 });
            c.globalAlpha = 1;
          }
          // 绳与踏板
          const ang = g.th;
          const hw = HERO_H() * 0.26;
          const sL = { x: S.x - Math.cos(ang) * hw, y: S.y + Math.sin(ang) * hw }, sR = { x: S.x + Math.cos(ang) * hw, y: S.y - Math.sin(ang) * hw };
          const pL = { x: P.x - hw, y: P.y }, pR = { x: P.x + hw, y: P.y };
          c.beginPath(); c.moveTo(pL.x, pL.y); c.lineTo(sL.x, sL.y); c.moveTo(pR.x, pR.y); c.lineTo(sR.x, sR.y); A.inkStroke(c, 2.2, '#5a4026');
          // 童子：坐在踏板上，双手握绳；秋千往前荡时蹬直腿
          const h = HERO_H(), fwd = Math.sign(g.om || 1), pumpA = g.pumpT < 0.3 ? Math.sin(g.pumpT / 0.3 * Math.PI) : 0;
          c.save(); c.translate(S.x, S.y); c.rotate(-ang);
          A.heroPose(c, 0, h * 0.398, h, {
            facing: 1, legL: -1.25 + pumpA * 0.7 * fwd, legR: -1.38 + pumpA * 0.7 * fwd, shadow: false,
            arm: -2.75, armB: -2.6, tilt: -0.04 * fwd - pumpA * 0.1, head: g.scare > 0 ? 0.12 : Math.sin(api.time) * 0.04,
          });
          c.restore();
          c.fillStyle = '#7a3b1c'; c.beginPath(); c.moveTo(sL.x, sL.y); c.lineTo(sR.x, sR.y); A.inkStroke(c, 7, '#7a3b1c');
          // 落花
          g.petals.forEach((p) => A.petal(c, p.x, p.y, p.s, p.r, 'rgba(240,170,185,.8)'));
          g.parts.forEach((p) => { c.fillStyle = p.c; c.globalAlpha = 1 - p.t / p.life; c.beginPath(); c.arc(p.x, p.y, 3, 0, TAU); c.fill(); c.globalAlpha = 1; });
          g.pops.forEach((p) => {
            const u = p.t / (p.big ? 1.4 : 0.8);
            A.text(c, p.text, p.x, p.y - 40 - u * 36, p.big ? 40 : 24, p.c, 'center', { stroke: 'rgba(40,20,10,.85)', strokeW: 5, alpha: 1 - u * u });
          });
          if (g.t < 4) A.text(c, '荡到最低点时蹬一下', W / 2, H * 0.2, 30, '#fff3df', 'center', { stroke: 'rgba(40,20,10,.8)', strokeW: 6, alpha: 1 - g.t / 4 });
        },
      };
    },
  });
})();
