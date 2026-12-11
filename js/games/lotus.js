// 泛舟采莲：小船在三条水道间穿行，采莲蓬荷花，躲木桩和白鹭
// （画中原型：《长春百子图》夏日荷塘里撑船、下水摘荷花的孩子）
(function () {
  const BZ = window.BZ, A = BZ.art;
  const TAU = Math.PI * 2;
  const DURATION = 60;
  const LIAN = ['连', '生', '贵', '子'];

  BZ.games.register('lotus', {
    title: '泛舟采莲', glyph: '莲', sub: '夏日荷塘里，光着身子的孩子撑起小船——江南可采莲，莲叶何田田',
    rules: '小船在三条水道间穿行：<kbd>↑</kbd><kbd>↓</kbd> / <kbd>W</kbd><kbd>S</kbd> 换道，或点击 / 拖动到想去的水道。<br>' +
      '碰到<b>莲蓬</b> +10、<b>荷花</b> +5、<b>金莲蓬</b> +30，船驶过就自动采下。<br>' +
      '连着采到四个莲蓬，凑成「<b>连生贵子</b>」再加 40！<br>' +
      '躲开<b>木桩</b>和低飞的<b>白鹭</b>（先有影子提示），撞上会丢一支桨，三支丢完就结束。<br>' +
      '划满 60 息：<b>220</b> 分得「乙」，<b>400</b> 分得「甲」。',
    bestText: (b) => `${b.score} 分`,
    create(api) {
      const g = {
        t: 0, left: DURATION, score: 0, lane: 1, ly: 0, lives: 3, inv: 0, rock: 0,
        items: [], spawnT: 0.5, dist: 0, chain: 0, pods: 0, flowers: 0, pops: [], parts: [], over: false, dragging: false,
      };
      const far = api.region([3290, 0, 720, 345], 1.6);
      const laneY = (i) => api.H * (0.52 + i * 0.15);
      const laneS = (i) => 0.78 + i * 0.12;
      g.ly = laneY(1);
      const boatX = () => api.W * 0.27;
      const POLER = 73, SITTER = 71; // 船上的两个孩子：撑篙的、坐着摘荷花的

      function spawn() {
        const speed = 260 + g.t * 3;
        const r = Math.random();
        const lane = BZ.randi(0, 2);
        const x = api.W + 80;
        if (r < 0.42) g.items.push({ type: 'pod', lane, x });
        else if (r < 0.62) g.items.push({ type: 'flower', lane, x });
        else if (r < 0.67) g.items.push({ type: 'gold', lane, x });
        else if (r < 0.87) g.items.push({ type: 'stump', lane, x });
        else g.items.push({ type: 'egret', lane, x: api.W + 260, warn: 1.2, fly: 0 });
        // 同列再补一个，增加选择
        if (Math.random() < 0.45) {
          const l2 = (lane + BZ.randi(1, 2)) % 3;
          g.items.push({ type: Math.random() < 0.6 ? 'pod' : 'flower', lane: l2, x: x + BZ.rand(0, 60) });
        }
        g.spawnT = BZ.rand(0.55, 1.0) * 300 / speed;
      }
      function hit(it) {
        if (g.inv > 0) return;
        g.lives--; g.inv = 1.6; g.rock = 1; g.chain = 0;
        g.pops.push({ x: boatX(), y: g.ly - 120, text: it.type === 'stump' ? '撞上木桩！' : '白鹭扑来！', c: '#ffb9a8', t: 0 });
        BZ.sound.splash(1); BZ.sound.pop(0.6);
        if (g.lives <= 0) end();
      }
      function collect(it) {
        const bx = boatX();
        let pts = 0, txt = '';
        if (it.type === 'pod') {
          g.pods++; pts = 10; txt = LIAN[g.chain % 4]; g.chain++;
          BZ.sound.pluck(3 + (g.chain - 1) % 4 * 2, 0.7);
          if (g.chain % 4 === 0) { pts += 40; g.pops.push({ x: api.W / 2, y: api.H * 0.22, text: '连生贵子！+40', c: '#ffe7a8', t: 0, big: true }); BZ.sound.gong(0.4); }
        } else if (it.type === 'flower') { g.flowers++; pts = 5; txt = '荷花'; BZ.sound.pluck(7, 0.5); }
        else if (it.type === 'gold') { g.pods++; pts = 30; txt = '金莲蓬'; g.chain++; BZ.sound.chime(0.8); if (g.chain % 4 === 0) { pts += 40; g.pops.push({ x: api.W / 2, y: api.H * 0.22, text: '连生贵子！+40', c: '#ffe7a8', t: 0, big: true }); } }
        g.score += pts;
        g.pops.push({ x: it.x, y: laneY(it.lane) - 70, text: `${txt} +${pts}`, c: it.type === 'gold' ? '#ffe7a8' : '#fff3df', t: 0 });
        for (let i = 0; i < 8; i++) { const a = Math.random() * TAU; g.parts.push({ x: it.x, y: laneY(it.lane) - 30, vx: Math.cos(a) * 120, vy: Math.sin(a) * 120 - 60, t: 0, life: 0.6, c: it.type === 'flower' ? '#ec9fb0' : '#c3c86e' }); }
      }
      function end() {
        g.over = true;
        const grade = BZ.games.gradeOf(g.score, [400, 220, 90]);
        api.finish({
          score: g.score, grade, delay: 800,
          title: grade === '甲' ? '连生贵子！' : g.lives > 0 ? '满载而归' : '船桨都丢了',
          lines: [`得分 <b>${g.score}</b>`, `莲蓬 <b>${g.pods}</b> 个　荷花 <b>${g.flowers}</b> 朵　剩桨 <b>${Math.max(0, g.lives)}</b> 支`],
        });
      }
      const setLaneByY = (y) => { let best = 0, bd = 1e9; for (let i = 0; i < 3; i++) { const d = Math.abs(laneY(i) - 30 - y); if (d < bd) { bd = d; best = i; } } g.lane = best; };

      return {
        _dbg: { g }, // 宣传片录制用的自动演示入口
        start() {},
        key(type, code) {
          if (type !== 'down') return;
          if (['ArrowUp', 'KeyW'].includes(code)) g.lane = Math.max(0, g.lane - 1);
          if (['ArrowDown', 'KeyS'].includes(code)) g.lane = Math.min(2, g.lane + 1);
        },
        pointer(type, x, y) {
          if (type === 'down') { g.dragging = true; setLaneByY(y); }
          if (type === 'move' && g.dragging) setLaneByY(y);
          if (type === 'up') g.dragging = false;
        },
        update(dt) {
          if (g.over) return;
          g.t += dt; g.left -= dt;
          if (g.left <= 0) return end();
          const speed = 260 + g.t * 3;
          g.dist += speed * dt;
          g.ly += (laneY(g.lane) - g.ly) * Math.min(1, dt * 9);
          g.inv = Math.max(0, g.inv - dt); g.rock = Math.max(0, g.rock - dt * 1.5);
          g.spawnT -= dt; if (g.spawnT <= 0) spawn();
          const bx = boatX();
          const curLane = [0, 1, 2].reduce((a, i) => (Math.abs(laneY(i) - g.ly) < Math.abs(laneY(a) - g.ly) ? i : a), 0);
          g.items.forEach((it) => {
            if (it.type === 'egret') {
              if (it.warn > 0) { it.warn -= dt; return; }
              it.fly += dt; it.x -= (speed + 220) * dt;
            } else it.x -= speed * dt;
            if (it.done) return;
            const near = Math.abs(it.x - bx) < 60 && it.lane === curLane;
            if (near) {
              it.done = true;
              if (it.type === 'stump' || it.type === 'egret') hit(it); else collect(it);
            }
          });
          g.items = g.items.filter((it) => it.x > -120 && !(it.done && it.type !== 'stump' && it.type !== 'egret'));
          g.pops.forEach((p) => (p.t += dt)); g.pops = g.pops.filter((p) => p.t < (p.big ? 1.6 : 0.9));
          g.parts.forEach((p) => { p.t += dt; p.x += p.vx * dt; p.y += p.vy * dt; p.vy += 300 * dt; }); g.parts = g.parts.filter((p) => p.t < p.life);
          const chainTxt = g.chain % 4 ? LIAN.slice(0, g.chain % 4).join('') : '';
          api.setStats(`得分<b>${g.score}</b>　莲蓬<b>${g.pods}</b>　桨<b>${'丨'.repeat(Math.max(0, g.lives))}</b>　余<b>${Math.ceil(g.left)}</b>息${chainTxt ? `　<b>${chainTxt}</b>` : ''}`);
        },
        draw(c) {
          const W = api.W, H = api.H;
          // 远景：画中水榭与荷塘，缓慢视差
          const fs = (H * 0.5) / far.height, fw = far.width * fs;
          const off = -(g.dist * 0.08) % fw;
          const sky = c.createLinearGradient(0, 0, 0, H); sky.addColorStop(0, '#d4bf8f'); sky.addColorStop(0.45, '#bfa06a'); sky.addColorStop(1, '#8a7a50');
          c.fillStyle = sky; c.fillRect(0, 0, W, H);
          let tile = Math.floor(-off / fw);
          for (let x = off; x < W; x += fw, tile++) {
            if (tile % 2) { c.save(); c.translate(x + fw, 0); c.scale(-1, 1); c.drawImage(far, 0, H * 0.04, fw, H * 0.5); c.restore(); }
            else c.drawImage(far, x, H * 0.04, fw, H * 0.5);
          }
          c.fillStyle = 'rgba(200,180,130,.35)'; c.fillRect(0, 0, W, H * 0.4);
          // 水面
          const wy = H * 0.4;
          const wat = c.createLinearGradient(0, wy, 0, H); wat.addColorStop(0, 'rgba(160,150,105,.85)'); wat.addColorStop(1, 'rgba(100,95,65,.95)');
          c.fillStyle = wat; c.fillRect(0, wy, W, H - wy);
          c.strokeStyle = 'rgba(60,55,35,.3)'; c.lineWidth = 1.2;
          for (let i = 0; i < 16; i++) {
            const y = wy + 14 + i * (H - wy) / 16, sp = 0.3 + i / 16; const o = (g.dist * sp + i * 41) % 140;
            c.beginPath(); for (let x = -o; x < W + 140; x += 140) { c.moveTo(x, y); c.quadraticCurveTo(x + 35, y - 4, x + 70, y); } c.stroke();
          }
          // 背景荷叶（视差）
          for (let i = 0; i < 10; i++) {
            const x = ((i * 173 - g.dist * 0.5) % (W + 200) + W + 200) % (W + 200) - 100;
            A.lotusLeaf(c, x, wy + 18 + (i % 3) * 10, 40 + (i % 4) * 8, 0.3, i * 1.7, i % 2);
            if (i % 3 === 0) A.lotusFlower(c, x + 14, wy + 8, 0.8, 1, Math.sin(api.time + i) * 0.05);
          }
          // 水道
          for (let i = 0; i < 3; i++) { c.beginPath(); c.ellipse(W / 2, laneY(i) + 4, W * 0.6, 10, 0, 0, TAU); c.fillStyle = 'rgba(255,250,230,.05)'; c.fill(); }
          // 物件（按水道从远到近绘制，船夹在中间）
          const bx = boatX();
          for (let lane = 0; lane < 3; lane++) {
            const s = laneS(lane), y = laneY(lane);
            g.items.forEach((it) => {
              if (it.lane !== lane) return;
              if (it.type === 'pod' || it.type === 'gold') {
                A.lotusLeaf(c, it.x + 18, y + 4, 34 * s, 0.35, it.x * 0.01);
                c.beginPath(); c.moveTo(it.x, y); c.quadraticCurveTo(it.x - 6, y - 30 * s, it.x, y - 52 * s); A.inkStroke(c, 2.2, '#4a5a2a');
                if (it.type === 'gold') { c.save(); c.shadowColor = '#ffe08a'; c.shadowBlur = 20; A.seedPod(c, it.x, y - 60 * s, 1.5 * s); c.restore(); A.sparkle(c, it.x + 14, y - 74 * s, 8, 0.6 + Math.sin(api.time * 8) * 0.4); }
                else A.seedPod(c, it.x, y - 60 * s, 1.35 * s, Math.sin(api.time * 2 + it.x) * 0.1);
              } else if (it.type === 'flower') {
                A.lotusLeaf(c, it.x - 14, y + 4, 30 * s, 0.35, it.x * 0.02, 1);
                c.beginPath(); c.moveTo(it.x, y); c.quadraticCurveTo(it.x + 5, y - 28 * s, it.x, y - 46 * s); A.inkStroke(c, 2.2, '#4a5a2a');
                A.lotusFlower(c, it.x, y - 46 * s, 1.25 * s, 1, Math.sin(api.time * 2 + it.x) * 0.08);
              } else if (it.type === 'stump') {
                c.save(); c.translate(it.x, y);
                c.beginPath(); c.moveTo(-16 * s, 6); c.lineTo(-12 * s, -50 * s); c.lineTo(-2 * s, -58 * s); c.lineTo(8 * s, -48 * s); c.lineTo(15 * s, 6); c.closePath();
                c.fillStyle = '#5a4026'; c.fill(); A.inkStroke(c, 1.6);
                c.beginPath(); c.ellipse(0, -52 * s, 10 * s, 4 * s, 0, 0, TAU); c.fillStyle = '#8a6a40'; c.fill(); A.inkStroke(c, 1);
                c.restore(); A.ripple(c, it.x, y + 6, 26 * s, 0.6, 0.3);
              } else if (it.type === 'egret') {
                if (it.warn > 0) { // 影子预警
                  c.beginPath(); c.ellipse(W - 60, y, 40, 8, 0, 0, TAU); c.fillStyle = `rgba(40,25,10,${0.25 + Math.sin(api.time * 18) * 0.15})`; c.fill();
                  A.text(c, '！', W - 60, y - 40, 34, '#ffe7a8', 'center', { stroke: '#8c1c16', strokeW: 5 });
                } else {
                  c.beginPath(); c.ellipse(it.x, y + 4, 30 * s, 6, 0, 0, TAU); c.fillStyle = 'rgba(40,25,10,.25)'; c.fill();
                  A.egret(c, it.x, y - 70 * s, 1.5 * s, api.time * 10, 1);
                }
              }
            });
            // 船画在当前所在水道之后
            const boatLane = Math.round((g.ly - laneY(0)) / (laneY(1) - laneY(0)));
            if (lane === BZ.clamp(boatLane, 0, 2)) drawBoat(c, bx, g.ly);
          }
          g.parts.forEach((p) => { c.fillStyle = p.c; c.globalAlpha = 1 - p.t / p.life; c.beginPath(); c.arc(p.x, p.y, 3.5, 0, TAU); c.fill(); c.globalAlpha = 1; });
          g.pops.forEach((p) => {
            const u = p.t / (p.big ? 1.6 : 0.9);
            A.text(c, p.text, p.x, p.y - u * 40, p.big ? 44 : 24, p.c, 'center', { stroke: 'rgba(40,20,10,.85)', strokeW: 5, alpha: 1 - u * u });
          });
          // 连生贵子进度
          for (let i = 0; i < 4; i++) {
            const on = i < g.chain % 4;
            A.seal(c, LIAN[i], W - 230 + i * 52, 90, 44, { style: on ? 'bai' : 'zhu', alpha: on ? 0.95 : 0.35, worn: false });
          }
        },
      };

      // 小船：程序画的木船，船上站着画中撑篙的孩子、坐着摘荷花的孩子（抠图）
      function drawBoat(c, x, y) {
        const lane = (y - laneY(0)) / (laneY(1) - laneY(0));
        const s = 0.78 + lane * 0.12;
        const w = Math.min(api.W * 0.34, 400) * s, hh = w * 0.13;
        const bob = Math.sin(api.time * 2.4) * 3, rot = Math.sin(api.time * 1.7) * 0.015 + Math.sin(g.rock * 20) * g.rock * 0.08;
        if (g.inv > 0 && Math.floor(api.time * 12) % 2) c.globalAlpha = 0.5;
        for (let i = 0; i < 3; i++) A.ripple(c, x - w * 0.45 - i * 30, y + 8, 18 + i * 10, 0.5 - i * 0.12, 0.25);
        c.save(); c.translate(x, y + bob); c.rotate(rot);
        const kh = w * 0.62, push = Math.sin(api.time * 2.2);
        // 竹篙
        c.beginPath(); c.moveTo(-w * 0.18 + push * 6, -kh * 0.72); c.lineTo(-w * 0.42 - push * 10, hh * 2.6);
        A.inkStroke(c, Math.max(2, w * 0.012), '#6b4a22');
        // 船上的孩子（站在船中，坐在船头）
        if (A.kidCut(POLER)) A.drawKidCut(c, POLER, -w * 0.08, -hh * 0.35, kh, { shadow: false, rot: -0.04 + push * 0.03, head: Math.sin(api.time * 1.3) * 0.05 });
        if (A.kidCut(SITTER)) A.drawKidCut(c, SITTER, w * 0.26, -hh * 0.2, kh * 0.62, { shadow: false, flip: true, head: Math.sin(api.time * 1.7) * 0.06 });
        // 船身：两头翘起的木船
        c.beginPath();
        c.moveTo(-w * 0.5, -hh * 0.9);
        c.quadraticCurveTo(-w * 0.42, hh * 0.7, -w * 0.2, hh * 0.85);
        c.lineTo(w * 0.24, hh * 0.85);
        c.quadraticCurveTo(w * 0.44, hh * 0.7, w * 0.52, -hh * 1.05);
        c.quadraticCurveTo(w * 0.1, -hh * 0.25, -w * 0.5, -hh * 0.9);
        const gr = c.createLinearGradient(0, -hh, 0, hh); gr.addColorStop(0, '#a5733c'); gr.addColorStop(1, '#5e3a17');
        c.fillStyle = gr; c.fill(); A.inkStroke(c, 1.6, 'rgba(40,22,8,.9)');
        c.beginPath(); c.moveTo(-w * 0.46, -hh * 0.55); c.quadraticCurveTo(w * 0.05, hh * 0.05, w * 0.48, -hh * 0.7);
        A.inkStroke(c, 1.1, 'rgba(240,210,150,.45)');
        for (let i = -2; i <= 2; i++) { c.beginPath(); c.moveTo(i * w * 0.09, -hh * 0.2); c.lineTo(i * w * 0.09, hh * 0.75); A.inkStroke(c, 1, 'rgba(40,22,8,.45)'); }
        c.restore();
        c.globalAlpha = 1;
      }
    },
  });
})();
