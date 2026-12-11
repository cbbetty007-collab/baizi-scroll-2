// 鼓乐杂戏：按锣鼓经节奏敲鼓（咚）打锣（锵），戴鬼脸面具的孩子随鼓点腾跃起舞
// （画中原型：《长春百子图》卷尾冬院里扮杂戏的一群孩子；游戏 id 沿用 lion）
(function () {
  const BZ = window.BZ, A = BZ.art;
  const TAU = Math.PI * 2;
  const PERFECT = 0.075, GOOD = 0.14, MISS = 0.17;
  const SPEED = 430; // 音符移动速度（逻辑像素/秒）

  // 锣鼓经乐句：[拍位, 声部] 声部 0=咚(鼓) 1=锵(锣) 2=仓(齐奏)
  const PH = {
    a: [[0, 0], [1, 1], [2, 0], [3, 1]],                         // 咚 锵 咚 锵
    b: [[0, 0], [0.5, 0], [1, 1], [2, 0], [2.5, 0], [3, 1]],     // 咚咚锵 咚咚锵
    c: [[0, 0], [0.5, 0], [1, 0], [2, 1], [3, 1]],               // 咚咚咚 锵 锵
    d: [[0, 0], [0.5, 0], [1, 0], [1.5, 0], [2, 2]],             // 咚咚咚咚 仓
    e: [[0, 1], [1, 0], [1.5, 0], [2, 1], [3, 2]],               // 锵 咚咚 锵 仓
    f: [[0, 2], [1, 2], [2, 2]],                                 // 仓 仓 仓
  };
  const SONG = [
    ['a', 96], ['a', 96], ['b', 100], ['b', 100], ['c', 104], ['b', 104], ['d', 104], ['a', 108],
    ['e', 108], ['b', 112], ['c', 112], ['d', 112], ['e', 116], ['b', 116], ['d', 120], ['f', 120],
  ];
  const SYL = ['咚', '锵', '仓'];

  function buildChart() {
    const notes = [], beats = [];
    let t = 2.4; // 前奏留白
    const lead = 60 / 96;
    for (let i = 0; i < 4; i++) beats.push(t - lead * (4 - i));
    SONG.forEach(([k, bpm]) => {
      const b = 60 / bpm;
      for (let i = 0; i < 4; i++) beats.push(t + i * b);
      PH[k].forEach(([pos, v]) => {
        const time = t + pos * b;
        if (v === 2) { notes.push({ t: time, lane: 0, chord: true }); notes.push({ t: time, lane: 1, chord: true }); }
        else notes.push({ t: time, lane: v });
      });
      t += 4 * b;
    });
    return { notes, beats, end: t + 1.2 };
  }

  // 背景虚化：缩小再放大，并压暗
  function softBg(src) {
    const s = document.createElement('canvas'); s.width = Math.round(src.width / 5); s.height = Math.round(src.height / 5);
    s.getContext('2d').drawImage(src, 0, 0, s.width, s.height);
    const c = document.createElement('canvas'); c.width = src.width; c.height = src.height;
    const g = c.getContext('2d'); g.imageSmoothingQuality = 'high'; g.drawImage(s, 0, 0, c.width, c.height);
    g.globalAlpha = 0.35; g.drawImage(src, 0, 0); return c;
  }
  BZ.games.register('lion', {
    title: '鼓乐杂戏', glyph: '戏', sub: '冬院里，戴鬼脸面具的孩子挥着小棒起舞，伙伴们敲起「咚咚锵」',
    rules: '音符从右边游来，到达左边圆圈时敲下去：<br>' +
      '<b>咚</b>＝鼓：按 <kbd>F</kbd> / <kbd>D</kbd> / <kbd>←</kbd>，或点击<b>上半屏</b><br>' +
      '<b>锵</b>＝锣：按 <kbd>J</kbd> / <kbd>K</kbd> / <kbd>→</kbd>，或点击<b>下半屏</b><br>' +
      '<b>仓</b>＝鼓锣齐敲。敲得准，戴鬼脸的孩子就腾跃起舞，连击越多跳得越高。<br>节奏会越来越快，命中率 75% 以上得「乙」。',
    bestText: (b) => `${b.score} 分`,
    create(api) {
      const chart = buildChart();
      const g = {
        t: -0.2, frameStamp: performance.now(), started: false, beatIdx: 0,
        score: 0, combo: 0, maxCombo: 0, perfect: 0, good: 0, miss: 0,
        pops: [], parts: [], lion: { jump: 0, jv: 0, tilt: 0, squash: 0, flash: 0 }, ball: { x: 0, y: 0, on: 0 },
        bg: softBg(api.region([690, 0, 300, 230], 3)), lane: [0, 0], // 冬院：梅树、院墙与太湖石
      };
      const total = chart.notes.length;
      const laneY = () => [api.H * 0.7, api.H * 0.84];
      const HITX = 190;

      function songNow() { return g.t + (performance.now() - g.frameStamp) / 1000; }
      function hit(lane) {
        const now = songNow();
        g.lane[lane] = 1;
        lane === 0 ? BZ.sound.drum(0.9) : BZ.sound.gong(0.6);
        let best = null, bd = 9;
        for (const n of chart.notes) {
          if (n.judged || n.lane !== lane) continue;
          const d = Math.abs(n.t - now);
          if (d < bd) { bd = d; best = n; }
          if (n.t > now + GOOD) break;
        }
        if (!best || bd > GOOD) { // 空敲不扣分，只是不得分
          pop(lane, '·', '#c8b088'); return;
        }
        best.judged = true;
        const ly = laneY()[lane];
        if (bd <= PERFECT) { g.perfect++; g.combo++; g.score += 100 + Math.floor(g.combo / 10) * 10; pop(lane, '妙', '#ffe7a8'); burst(HITX, ly, 10); lionJump(1); }
        else { g.good++; g.combo++; g.score += 50; pop(lane, '好', '#f0d6a0'); lionJump(0.6); }
        g.maxCombo = Math.max(g.maxCombo, g.combo);
        if (g.combo > 0 && g.combo % 10 === 0) { g.pops.push({ x: api.W / 2, y: api.H * 0.16, text: `连击 ${g.combo}！满场叫好`, c: '#ffe7a8', t: 0, big: true }); BZ.sound.cymbal(0.7); g.ball.on = 1; }
      }
      function pop(lane, text, c) { g.pops.push({ x: HITX, y: laneY()[lane] - 46, text, c, t: 0 }); }
      function burst(x, y, n) {
        for (let i = 0; i < n; i++) { const a = Math.random() * TAU, v = BZ.rand(80, 220); g.parts.push({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, t: 0, life: BZ.rand(0.4, 0.8), c: BZ.pick(['#ffe7a8', '#e5484d', '#f6f0dc']) }); }
      }
      function lionJump(k) {
        const L = g.lion; const power = (180 + Math.min(g.combo, 30) * 7) * k;
        if (L.jump > -5) L.jv = -power; else L.jv = Math.min(L.jv, -power * 0.6);
        L.flash = 1; L.squash = 0.12;
      }
      function missNote() { g.miss++; g.combo = 0; g.lion.tilt = 0.25; }

      return {
        _dbg: { g, chart, now: songNow }, // 宣传片录制用的自动演示入口
        start() { g.started = true; g.frameStamp = performance.now(); },
        key(type, code) {
          if (type !== 'down') return;
          if (['KeyF', 'KeyD', 'ArrowLeft', 'KeyA'].includes(code)) hit(0);
          if (['KeyJ', 'KeyK', 'ArrowRight', 'KeyL'].includes(code)) hit(1);
          if (code === 'Space') { hit(0); }
        },
        pointer(type, x, y) {
          if (type !== 'down') return;
          const [y1, y2] = laneY();
          hit(y < (y1 + y2) / 2 ? 0 : 1);
        },
        update(dt) {
          g.t += dt; g.frameStamp = performance.now();
          while (g.beatIdx < chart.beats.length && chart.beats[g.beatIdx] <= g.t) { BZ.sound.wood(0.55); g.beatIdx++; }
          for (const n of chart.notes) {
            if (!n.judged && g.t - n.t > MISS) { n.judged = true; n.missed = true; missNote(); g.pops.push({ x: HITX, y: laneY()[n.lane] - 46, text: '失', c: '#c97a6a', t: 0 }); }
          }
          const L = g.lion;
          L.jv += 900 * dt; L.jump += L.jv * dt; if (L.jump > 0) { L.jump = 0; L.jv = 0; }
          L.tilt *= Math.pow(0.04, dt); L.flash = Math.max(0, L.flash - dt * 3); L.squash *= Math.pow(0.02, dt);
          g.lane = g.lane.map((v) => Math.max(0, v - dt * 5));
          g.pops.forEach((p) => (p.t += dt)); g.pops = g.pops.filter((p) => p.t < (p.big ? 1.6 : 0.6));
          g.parts.forEach((p) => { p.t += dt; p.x += p.vx * dt; p.y += p.vy * dt; p.vy += 300 * dt; }); g.parts = g.parts.filter((p) => p.t < p.life);
          g.ball.on = Math.max(0, g.ball.on - dt * 0.25);
          const judged = g.perfect + g.good + g.miss;
          api.setStats(`得分<b>${g.score}</b>　连击<b>${g.combo}</b>　命中<b>${judged ? Math.round((g.perfect + g.good) / judged * 100) : 100}%</b>`);
          if (g.t > chart.end) {
            const acc = (g.perfect + g.good * 0.6) / total;
            const grade = BZ.games.gradeOf(acc, [0.9, 0.75, 0.5]);
            api.finish({
              score: g.score, grade,
              title: grade === '甲' ? '鼓乐升平！' : grade === '乙' ? '锣鼓喧天' : '再练练鼓点',
              lines: [`得分 <b>${g.score}</b>　最高连击 <b>${g.maxCombo}</b>`, `妙 <b>${g.perfect}</b>　好 <b>${g.good}</b>　失 <b>${g.miss}</b>　（共 ${total} 拍）`, `准确率 <b>${Math.round(acc * 100)}%</b>`],
            });
          }
        },
        draw(c) {
          const W = api.W, H = api.H;
          // 背景：画中舞狮一带
          const stage = BZ.images.lvLion, bg = stage || g.bg; const s = Math.max(W / bg.width, H / bg.height);
          c.drawImage(bg, (W - bg.width * s) / 2, stage ? (H - bg.height * s) * 0.35 : (H - bg.height * s) / 2, bg.width * s, bg.height * s);
          c.fillStyle = stage ? 'rgba(40,26,12,.22)' : 'rgba(40,26,12,.5)'; c.fillRect(0, 0, W, H);
          // 节拍脉动
          const bt = chart.beats.findLast ? chart.beats.findLast((b) => b <= g.t) : null;
          const pulse = bt != null ? Math.max(0, 1 - (g.t - bt) * 3) : 0;
          // 狮子
          const L = g.lion, DANCER = 14, MATES = [[20, -0.36, 0.82], [18, 0.34, 0.8], [16, -0.22, 0.7]];
          if (A.kidCut(DANCER)) {
            const lh = Math.min(H * 0.64, 440), lw = lh * 0.5;
            const cx = W * 0.56, by = H * 0.6;
            const glow = c.createRadialGradient(cx, by - lh * 0.45, 20, cx, by - lh * 0.45, lw * 1.3);
            glow.addColorStop(0, `rgba(255,220,150,${0.35 + pulse * 0.15})`); glow.addColorStop(1, 'rgba(255,220,150,0)');
            c.fillStyle = glow; c.fillRect(cx - lw * 1.6, by - lh * 1.4, lw * 3.2, lh * 1.6);
            // 伙伴：踩着拍子点头
            MATES.forEach(([id, ox, k], i) => {
              const bob = Math.max(0, pulse) * 6 * (i % 2 ? 1 : 0.7);
              A.drawKidCut(c, id, cx + ox * W, by + 6 - bob, lh * k, { flip: ox > 0, rot: Math.sin(api.time * 2 + i) * 0.02, head: -pulse * 0.08 + Math.sin(api.time * 1.3 + i) * 0.05 });
            });
            c.save();
            c.beginPath(); c.ellipse(cx, by + 4, lw * 0.45 * (1 + L.jump / 600), 14, 0, 0, TAU); c.fillStyle = 'rgba(20,10,0,.35)'; c.fill();
            const rot = Math.sin(api.time * 6) * 0.04 + L.tilt * Math.sin(api.time * 20) + (L.jv < 0 ? -0.07 : 0.02);
            const o = { dy: L.jump, rot, sx: 1 + L.squash + pulse * 0.02, sy: 1 - L.squash * 0.8, shadow: false, head: Math.sin(api.time * 5) * 0.08 + L.flash * 0.1 };
            A.drawKidCut(c, DANCER, cx, by, lh, o);
            if (L.flash > 0) { c.globalAlpha = L.flash * 0.3; c.globalCompositeOperation = 'lighter'; A.drawKidCut(c, DANCER, cx, by, lh, o); }
            c.restore();
            if (g.ball.on > 0) { // 彩球
              const bx = cx + lw * 0.5 + Math.sin(api.time * 3) * 30, by2 = by - lh * 0.75 + Math.cos(api.time * 4) * 20;
              c.save(); c.globalAlpha = Math.min(1, g.ball.on * 2);
              c.beginPath(); c.arc(bx, by2, 22, 0, TAU); const gr = c.createRadialGradient(bx - 6, by2 - 6, 2, bx, by2, 22); gr.addColorStop(0, '#ff8a6a'); gr.addColorStop(1, '#b3261e'); c.fillStyle = gr; c.fill();
              for (let i = 0; i < 6; i++) { c.beginPath(); c.arc(bx, by2, 22, i, i + 0.5); c.strokeStyle = '#ffd36a'; c.lineWidth = 3; c.stroke(); }
              c.beginPath(); c.moveTo(bx, by2 + 22); c.lineTo(bx - 6, by2 + 46); c.moveTo(bx, by2 + 22); c.lineTo(bx + 6, by2 + 46); A.inkStroke(c, 3, '#b3261e');
              c.restore();
            }
          }
          // 音轨
          const [y1, y2] = laneY();
          c.save();
          [y1, y2].forEach((y, i) => {
            c.fillStyle = i ? 'rgba(217,177,90,.16)' : 'rgba(179,38,30,.16)';
            c.fillRect(0, y - 34, W, 68);
            c.beginPath(); c.moveTo(0, y); c.lineTo(W, y); c.strokeStyle = 'rgba(255,240,210,.18)'; c.lineWidth = 1; c.stroke();
          });
          // 拍线
          chart.beats.forEach((b) => {
            const x = HITX + (b - g.t) * SPEED; if (x < HITX - 30 || x > W + 20) return;
            c.beginPath(); c.moveTo(x, y1 - 34); c.lineTo(x, y2 + 34); c.strokeStyle = 'rgba(255,240,210,.12)'; c.stroke();
          });
          // 判定圈（鼓、锣）
          drawDrum(c, HITX, y1, 30 + g.lane[0] * 6, 0.55 + g.lane[0] * 0.45, true);
          drawGong(c, HITX, y2, 30 + g.lane[1] * 6, 0.55 + g.lane[1] * 0.45, true);
          // 音符
          for (const n of chart.notes) {
            if (n.judged && !n.missed) continue;
            const x = HITX + (n.t - g.t) * SPEED; if (x > W + 50) break; if (x < -40) continue;
            const y = n.lane ? y2 : y1;
            c.globalAlpha = n.missed ? 0.3 : 1;
            if (n.chord && n.lane === 0) { c.beginPath(); c.moveTo(x, y1); c.lineTo(x, y2); c.strokeStyle = 'rgba(255,215,140,.8)'; c.lineWidth = 4; c.stroke(); }
            n.lane ? drawGong(c, x, y, 24, 1) : drawDrum(c, x, y, 24, 1);
            A.text(c, n.chord ? '仓' : SYL[n.lane], x, y - 40, 20, '#fff3df', 'center', { stroke: 'rgba(40,20,10,.8)', strokeW: 4 });
            c.globalAlpha = 1;
          }
          c.restore();
          // 键位提示
          A.text(c, '鼓 F', 70, y1, 18, '#fff3df', 'center', { stroke: '#3a1a0a', strokeW: 4 });
          A.text(c, '锣 J', 70, y2, 18, '#fff3df', 'center', { stroke: '#3a1a0a', strokeW: 4 });
          // 判定文字 / 粒子
          g.pops.forEach((p) => {
            const u = p.t / (p.big ? 1.6 : 0.6);
            A.text(c, p.text, p.x, p.y - u * 26, p.big ? 34 : 28, p.c, 'center', { stroke: 'rgba(40,20,10,.85)', strokeW: 5, alpha: 1 - u * u });
          });
          g.parts.forEach((p) => A.sparkle(c, p.x, p.y, 6, 1 - p.t / p.life, p.c));
          if (g.combo >= 5) A.text(c, `${g.combo} 连击`, W - 120, H * 0.16, 30, '#ffe7a8', 'center', { stroke: 'rgba(40,20,10,.85)', strokeW: 5 });
          // 进度
          const prog = BZ.clamp(g.t / chart.end, 0, 1);
          c.fillStyle = 'rgba(255,240,210,.15)'; c.fillRect(0, H - 6, W, 6); c.fillStyle = '#b3261e'; c.fillRect(0, H - 6, W * prog, 6);
        },
      };

      function drawDrum(c, x, y, r, a, ring) {
        c.save(); c.globalAlpha *= a;
        c.beginPath(); c.arc(x, y, r, 0, TAU); c.fillStyle = ring ? 'rgba(179,38,30,.35)' : '#b3261e'; c.fill();
        c.lineWidth = r * 0.2; c.strokeStyle = '#6b2a12'; c.stroke();
        c.beginPath(); c.arc(x, y, r * 0.62, 0, TAU); c.fillStyle = ring ? 'rgba(240,220,180,.25)' : '#ecd9b0'; c.fill();
        for (let i = 0; i < 10; i++) { const an = i * TAU / 10; c.beginPath(); c.arc(x + Math.cos(an) * r * 0.9, y + Math.sin(an) * r * 0.9, r * 0.06, 0, TAU); c.fillStyle = '#e9c46a'; c.fill(); }
        c.restore();
      }
      function drawGong(c, x, y, r, a, ring) {
        c.save(); c.globalAlpha *= a;
        c.beginPath(); c.arc(x, y, r, 0, TAU);
        const gr = c.createRadialGradient(x - r * 0.3, y - r * 0.3, 2, x, y, r); gr.addColorStop(0, ring ? 'rgba(255,230,150,.5)' : '#ffe9a0'); gr.addColorStop(1, ring ? 'rgba(170,120,30,.4)' : '#b8862a');
        c.fillStyle = gr; c.fill(); c.lineWidth = 2; c.strokeStyle = '#6b4a12'; c.stroke();
        c.beginPath(); c.arc(x, y, r * 0.35, 0, TAU); c.strokeStyle = 'rgba(90,60,10,.6)'; c.stroke();
        c.restore();
      }
    },
  });
})();
