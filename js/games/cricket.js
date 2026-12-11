// 斗促织：盆里两只蟋蟀对峙；看准节奏环用芡草一撩，自家促织就扑上去把对手顶到盆边
// （画中原型：《长春百子图》竹林下蹲成一圈斗促织的孩子）
(function () {
  const BZ = window.BZ, A = BZ.art;
  const TAU = Math.PI * 2;
  const DURATION = 60;
  const FOES = [
    { name: '青头', body: '#4b5a2e', wing: '#6d7a3c', beat: 1.25, power: 0.13 },
    { name: '黄麻', body: '#7a5a22', wing: '#a07a34', beat: 1.12, power: 0.15 },
    { name: '紫金', body: '#4a2e2a', wing: '#7a4a38', beat: 1.0, power: 0.17 },
    { name: '白牙青', body: '#2f3f34', wing: '#56685a', beat: 0.9, power: 0.19 },
    { name: '蟹壳青', body: '#2c3c46', wing: '#4c6474', beat: 0.82, power: 0.21 },
  ];

  // 程序画的蟋蟀（俯视）：头朝 +x
  function drawCricket(c, x, y, s, col, o = {}) {
    const t = o.t || 0, lunge = o.lunge || 0, chirp = o.chirp || 0;
    c.save(); c.translate(x + lunge * 26 * s, y); c.scale(s, s);
    if (o.flip) c.scale(-1, 1);
    c.rotate(o.rot || 0);
    // 影
    c.beginPath(); c.ellipse(-6, 6, 46, 16, 0, 0, TAU); c.fillStyle = 'rgba(30,20,10,.25)'; c.fill();
    // 后腿（大腿粗壮）
    const leg = (x0, y0, x1, y1, x2, y2, w) => { c.beginPath(); c.moveTo(x0, y0); c.lineTo(x1, y1); c.lineTo(x2, y2); A.inkStroke(c, w, col.body); A.inkStroke(c, 0.8, 'rgba(20,12,6,.7)'); };
    const kick = Math.sin(t * 9) * 2;
    [-1, 1].forEach((d) => {
      leg(-8, d * 8, -34, d * (24 + kick), -60, d * (14 + kick), 6);
      leg(6, d * 7, 4, d * 22, 14 + Math.sin(t * 12 + d) * 3, d * 30, 2.4);
      leg(14, d * 6, 22, d * 18, 34 + Math.cos(t * 11 + d) * 3, d * 24, 2.4);
    });
    // 翅（鸣叫时微微抬起抖动）
    c.save(); c.translate(-6, 0); c.rotate(chirp ? Math.sin(t * 60) * 0.05 : 0);
    c.beginPath(); c.ellipse(-12, 0, 34, 13 + chirp * 2, 0, 0, TAU); c.fillStyle = col.wing; c.fill(); A.inkStroke(c, 1.1, 'rgba(20,12,6,.85)');
    for (let i = -2; i <= 2; i++) { c.beginPath(); c.moveTo(14, i * 2); c.quadraticCurveTo(-12, i * 5, -42, i * 3); A.inkStroke(c, 0.6, 'rgba(20,12,6,.5)'); }
    c.restore();
    // 胸
    c.beginPath(); c.ellipse(14, 0, 10, 11, 0, 0, TAU); c.fillStyle = col.body; c.fill(); A.inkStroke(c, 1, 'rgba(20,12,6,.85)');
    // 头与牙
    c.beginPath(); c.arc(28, 0, 10, 0, TAU); c.fillStyle = '#2a1c10'; c.fill();
    const bite = o.bite || 0;
    [-1, 1].forEach((d) => { c.beginPath(); c.moveTo(35, d * 3); c.quadraticCurveTo(44 + bite * 4, d * (6 + bite * 4), 46 + bite * 3, d * (1 - bite * 2)); A.inkStroke(c, 2.2, '#c98a3a'); });
    // 须
    [-1, 1].forEach((d) => {
      c.beginPath(); c.moveTo(34, d * 6);
      c.bezierCurveTo(70, d * (22 + Math.sin(t * 3 + d) * 8), 100, d * (8 + Math.sin(t * 2.3 + d * 2) * 18), 128, d * (30 + Math.sin(t * 1.7 + d) * 14));
      A.inkStroke(c, 0.9, 'rgba(30,18,8,.85)');
    });
    // 尾须
    [-1, 1].forEach((d) => { c.beginPath(); c.moveTo(-44, d * 4); c.lineTo(-66, d * 10); A.inkStroke(c, 1, 'rgba(30,18,8,.8)'); });
    c.restore();
  }

  BZ.games.register('cricket', {
    title: '斗促织', glyph: '促', sub: '竹林下，蹲成一圈的孩子招呼你：「我的促织最厉害，来斗一斗？」',
    rules: '盆里两只促织对峙，中间的<b>交锋点</b>往谁那边去，谁就要被顶出盆了。<br>' +
      '你的促织（左）身边有一圈<b>节奏环</b>在收缩：环<b>正好贴住促织</b>时按 <kbd>空格</kbd> / 点击，用芡草一撩，它就扑上去「开牙」。<br>' +
      '撩得准叫「妙」，顶得最远；太早太晚都会被对手反顶。一拍里没撩，对手就会扑过来。<br>' +
      '把对手顶到右边盆沿就赢一局，换一只更凶的；被顶到左边会输一局（共三次机会）。<br>' +
      '斗满 60 息：<b>300</b> 分得「乙」，<b>520</b> 分得「甲」。',
    bestText: (b) => `${b.score} 分`,
    create(api) {
      const g = {
        t: 0, left: DURATION, score: 0, lives: 3, wins: 0, perfect: 0, p: 0, vp: 0,
        foe: 0, beatT: 0, acted: false, lungeA: 0, lungeB: 0, chirpA: 0, chirpB: 0, straw: 0, pops: [], parts: [], over: false, pauseT: 0, cheer: 0,
      };
      const bgSrc = api.region([2200, 0, 260, 200], 3);
      const fans = [39, 40, 41, 42].filter((id) => BZ.ASSETS.kids[id]);
      const MINE = { body: '#6a3a1a', wing: '#8a5a2a' };
      const potR = () => Math.min(api.W * 0.3, api.H * 0.36);
      const C = () => ({ x: api.W / 2, y: api.H * 0.56 });
      const beatLen = () => FOES[Math.min(g.foe, FOES.length - 1)].beat;
      const RING_MIN = 52;
      const ringR = () => { const u = BZ.clamp(g.beatT / beatLen(), 0, 1); return RING_MIN + (1 - u) * 120; };

      function say(text, c, big) { const p = C(); g.pops.push({ x: p.x, y: p.y - potR() * 0.7, text, c: c || '#fff3df', t: 0, big }); }
      function poke() {
        if (g.over || g.pauseT > 0 || g.acted) return;
        g.acted = true; g.straw = 1;
        const d = Math.abs(ringR() - RING_MIN) / 34;
        const q = BZ.clamp(1 - d, 0, 1);
        if (q > 0.25) {
          const perfect = q > 0.72;
          g.vp += 0.2 + q * 0.45; g.lungeA = 1; g.chirpA = 0.6; g.lastQ = q;
          if (perfect) { g.perfect++; g.score += 15; say('妙撩！', '#ffe7a8'); BZ.sound.pluck(9, 0.5); } else { g.score += 5; say('开牙', '#f0dcb4'); }
          BZ.sound.tick(0.9); BZ.sound.crack(0.35);
          g.cheer = q;
          clash(q);
        } else {
          g.vp -= 0.35; g.lungeB = 1; g.lastQ = 0; say(ringR() > RING_MIN ? '撩早了' : '撩晚了', '#d9c3a0');
          BZ.sound.tick(0.5);
          clash(0.3);
        }
      }
      // 每拍结束：对手反扑。这一拍没撩，扑得最狠；撩得一般，它也要顶回来一点；妙撩则把它镇住
      function foeAttack(full) {
        const f = FOES[Math.min(g.foe, FOES.length - 1)];
        g.vp -= f.power * (full ? 3.4 : 1.8); g.lungeB = full ? 1 : 0.6; g.chirpB = 0.4;
        if (full) { say('对手扑来！', '#ffb9a8'); BZ.sound.tick(0.7); }
        clash(full ? 0.5 : 0.25);
      }
      function clash(k) {
        const c = C(), x = c.x + g.p * potR() * 0.62;
        for (let i = 0; i < 6 + k * 8; i++) { const a = Math.random() * TAU; g.parts.push({ x, y: c.y, vx: Math.cos(a) * 120 * (0.5 + k), vy: Math.sin(a) * 80, t: 0, life: 0.4 }); }
      }
      function winBout() {
        g.wins++; g.score += 100 + g.foe * 20; g.pauseT = 1.6; g.chirpA = 1.6;
        say(`胜！「${FOES[Math.min(g.foe, FOES.length - 1)].name}」败走`, '#ffe7a8', true);
        BZ.sound.success();
        g.foe++; g.p = 0; g.vp = 0;
      }
      function loseBout() {
        g.lives--; g.pauseT = 1.6; g.chirpB = 1.6;
        say('被顶出盆了！', '#ffb9a8', true); BZ.sound.fail();
        g.p = 0; g.vp = 0;
        if (g.lives <= 0) end();
      }
      function end() {
        if (g.over) return;
        g.over = true;
        const sc = Math.round(g.score), grade = BZ.games.gradeOf(sc, [520, 300, 120]);
        api.finish({
          score: sc, grade, delay: 900,
          title: grade === '甲' ? '鸣秋得胜！' : g.wins ? '斗赢啦' : '再养一只好的',
          lines: [`得分 <b>${sc}</b>　胜 <b>${g.wins}</b> 局`, `妙撩 <b>${g.perfect}</b> 回`, `剩下机会 <b>${Math.max(0, g.lives)}</b> / 3`],
        });
      }

      return {
        _dbg: { g, ringR, RING_MIN }, // 宣传片录制用的自动演示入口
        start() {},
        key(type, code) { if (type === 'down' && ['Space', 'Enter', 'KeyJ', 'ArrowRight'].includes(code)) poke(); },
        pointer(type) { if (type === 'down') poke(); },
        update(dt) {
          if (g.over) return;
          g.t += dt; g.left -= dt;
          if (g.left <= 0) return end();
          g.lungeA = Math.max(0, g.lungeA - dt * 4); g.lungeB = Math.max(0, g.lungeB - dt * 4);
          g.chirpA = Math.max(0, g.chirpA - dt); g.chirpB = Math.max(0, g.chirpB - dt);
          g.straw = Math.max(0, g.straw - dt * 3); g.cheer = Math.max(0, g.cheer - dt);
          if ((g.chirpA > 0 || g.chirpB > 0) && Math.random() < dt * 14) BZ.sound.reel(0.5);
          if (g.pauseT > 0) { g.pauseT -= dt; g.beatT = 0; g.acted = false; }
          else {
            g.beatT += dt;
            if (g.beatT >= beatLen()) {
              if (!g.acted) foeAttack(true);
              else if ((g.lastQ || 0) <= 0.72) foeAttack(false);
              g.beatT = 0; g.acted = false; g.lastQ = 0;
            }
            // 交锋点：带阻尼的推移，并慢慢回到中间
            g.vp *= Math.pow(0.08, dt); g.p += g.vp * dt; g.p += (0 - g.p) * dt * 0.08;
            if (g.p >= 1) winBout();
            else if (g.p <= -1) loseBout();
          }
          g.score += dt * 1.5;
          g.pops.forEach((p) => (p.t += dt)); g.pops = g.pops.filter((p) => p.t < (p.big ? 1.5 : 0.7));
          g.parts.forEach((p) => { p.t += dt; p.x += p.vx * dt; p.y += p.vy * dt; }); g.parts = g.parts.filter((p) => p.t < p.life);
          api.setStats(`得分<b>${Math.round(g.score)}</b>　胜<b>${g.wins}</b>局　对手<b>${FOES[Math.min(g.foe, FOES.length - 1)].name}</b>　机会<b>${'促'.repeat(Math.max(0, g.lives))}</b>　余<b>${Math.max(0, Math.ceil(g.left))}</b>息`);
        },
        draw(c) {
          const W = api.W, H = api.H, O = C(), R = potR();
          // 背景：画中竹林
          const sc = Math.max(W / bgSrc.width, H / bgSrc.height);
          c.drawImage(bgSrc, (W - bgSrc.width * sc) / 2, (H - bgSrc.height * sc) / 2, bgSrc.width * sc, bgSrc.height * sc);
          c.fillStyle = 'rgba(40,30,15,.45)'; c.fillRect(0, 0, W, H);
          // 围观的孩子（画中斗促织的四个孩子）
          fans.forEach((id, i) => {
            const left = i < 2, fx = left ? W * (0.07 + i * 0.11) : W * (0.93 - (i - 2) * 0.11);
            const hop = g.cheer > 0.05 ? Math.abs(Math.sin(api.time * 10 + i)) * g.cheer * 12 : 0;
            A.drawKidCut(c, id, fx, H * 0.98 - (i % 2) * 12, 230 - (i % 2) * 20, { dy: -hop, flip: !left, rot: Math.sin(api.time * 1.2 + i) * 0.02, head: Math.sin(api.time * 0.9 + i) * 0.06 });
          });
          // 斗盆（俯视的陶盆）
          c.save();
          c.beginPath(); c.ellipse(O.x, O.y + R * 0.08, R * 1.12, R * 0.62, 0, 0, TAU); c.fillStyle = 'rgba(20,12,6,.35)'; c.fill();
          c.beginPath(); c.ellipse(O.x, O.y, R * 1.08, R * 0.58, 0, 0, TAU);
          const rim = c.createLinearGradient(0, O.y - R * 0.6, 0, O.y + R * 0.6); rim.addColorStop(0, '#9a6a3a'); rim.addColorStop(1, '#5a3618');
          c.fillStyle = rim; c.fill(); A.inkStroke(c, 2, 'rgba(30,15,5,.85)');
          c.beginPath(); c.ellipse(O.x, O.y, R * 0.96, R * 0.5, 0, 0, TAU);
          const soil = c.createRadialGradient(O.x, O.y, 10, O.x, O.y, R);
          soil.addColorStop(0, '#c9a46a'); soil.addColorStop(1, '#8a6a3a'); c.fillStyle = soil; c.fill(); A.inkStroke(c, 1.4, 'rgba(30,15,5,.7)');
          // 盆沿的胜负线
          [-1, 1].forEach((d) => { c.beginPath(); c.ellipse(O.x + d * R * 0.62, O.y, 3, R * 0.36, 0, 0, TAU); c.fillStyle = d > 0 ? 'rgba(255,215,120,.45)' : 'rgba(179,38,30,.4)'; c.fill(); });
          c.restore();
          // 两只促织
          const px = O.x + g.p * R * 0.62, s = R / 210;
          const foe = FOES[Math.min(g.foe, FOES.length - 1)];
          drawCricket(c, px - 70 * s, O.y, s, MINE, { t: api.time, lunge: g.lungeA - g.lungeB * 0.5, chirp: g.chirpA > 0 ? 1 : 0, bite: g.lungeA });
          drawCricket(c, px + 70 * s, O.y, s, foe, { t: api.time + 1.3, flip: true, lunge: g.lungeB - g.lungeA * 0.5, chirp: g.chirpB > 0 ? 1 : 0, bite: g.lungeB });
          // 节奏环（绕在自家促织身上）
          if (g.pauseT <= 0 && !g.over) {
            const rr = ringR(), good = Math.abs(rr - RING_MIN) < 12;
            c.beginPath(); c.ellipse(px - 70 * s, O.y, rr * s * 1.6, rr * s * 0.9, 0, 0, TAU);
            c.strokeStyle = g.acted ? 'rgba(255,240,210,.2)' : good ? 'rgba(255,215,120,.95)' : 'rgba(255,240,210,.55)'; c.lineWidth = good ? 4 : 2.5; c.stroke();
          }
          // 芡草：从左下伸进盆里，撩的时候一抖
          const sx = px - 130 * s, sy = O.y - 10 * s, sw = g.straw;
          c.beginPath(); c.moveTo(W * 0.12, H * 0.98); c.quadraticCurveTo(W * 0.2, O.y - R * 0.2 - sw * 30, sx + sw * 30, sy + Math.sin(api.time * 8) * 4);
          A.inkStroke(c, 2.4, '#8a7a3a');
          for (let i = 0; i < 6; i++) { c.beginPath(); c.moveTo(sx + sw * 30, sy); c.lineTo(sx + sw * 30 - 10 + i * 4, sy - 8 - (i % 2) * 6); A.inkStroke(c, 0.8, 'rgba(200,180,110,.9)'); }
          // 交锋点标记与对手名
          c.beginPath(); c.moveTo(px, O.y - R * 0.5); c.lineTo(px, O.y - R * 0.42); A.inkStroke(c, 3, '#ffe7a8');
          A.text(c, `对手「${foe.name}」`, O.x + R * 0.8, O.y - R * 0.68, 22, '#fff3df', 'center', { stroke: 'rgba(40,20,10,.85)', strokeW: 4 });
          A.text(c, '我的「铁头将军」', O.x - R * 0.8, O.y - R * 0.68, 22, '#fff3df', 'center', { stroke: 'rgba(40,20,10,.85)', strokeW: 4 });
          g.parts.forEach((p) => A.sparkle(c, p.x, p.y, 5, 1 - p.t / p.life));
          g.pops.forEach((p) => {
            const u = p.t / (p.big ? 1.5 : 0.7);
            A.text(c, p.text, p.x, p.y - u * 30, p.big ? 40 : 28, p.c, 'center', { stroke: 'rgba(40,20,10,.85)', strokeW: 5, alpha: 1 - u * u });
          });
          if (g.t < 4) A.text(c, '环贴住促织时撩一下', W / 2, H * 0.14, 30, '#fff3df', 'center', { stroke: 'rgba(40,20,10,.8)', strokeW: 6, alpha: 1 - g.t / 4 });
        },
      };
    },
  });
})();
