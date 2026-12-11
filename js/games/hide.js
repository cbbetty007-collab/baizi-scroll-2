// 捉迷藏：给出一个孩子的画像，在整卷画中限时把他找出来（在画卷上进行）
(function () {
  const BZ = window.BZ, A = BZ.art;
  const TAU = Math.PI * 2;
  const ROUNDS = 3, ROUND_TIME = 45;
  const $ = (id) => document.getElementById(id);

  BZ.games.register('hide', {
    title: '蒙眼捉人', glyph: '藏', sub: '蒙着眼睛的孩子喊：「藏好了没有？」', inScene: true,
    rules: '一共三回，每回会给出一个孩子的<b>画像</b>（左上角）。<br>' +
      '他就藏在这卷画的某处——拖动、滚轮浏览画卷，双击放大，<b>点中他</b>就算找到。<br>' +
      '每回限时 45 息；点错了扣 3 息。剩 20 息会告诉你他在哪一带，剩 10 息会圈出大概位置。<br>' +
      '找到两回得「乙」，三回全中得「甲」。找到的孩子也会收进百子图鉴。',
    bestText: (b) => `${b.score} 分`,
    create(api) {
      const g = { round: 0, t: 0, left: ROUND_TIME, score: 0, foundN: 0, target: -1, state: 'wait', pause: 0, picks: [], flash: 0, hintR: 0, hintC: null };
      const bg = api.region([930, 40, 280, 300], 2);
      // 挑三个不同板块的孩子
      const kids = BZ.ASSETS.kids.slice();
      BZ.shuffle(kids);
      const used = new Set();
      for (const k of kids) {
        const sec = BZ.SECTIONS.find((s) => k.x >= s.x0 && k.x < s.x1).id;
        if (used.has(sec)) continue;
        used.add(sec); g.picks.push(k.id);
        if (g.picks.length === ROUNDS) break;
      }

      const hud = $('hideHud');
      $('hideQuit').onclick = () => BZ.games.pause(true);

      function nextRound() {
        g.round++;
        if (g.round > ROUNDS) return end();
        g.target = g.picks[g.round - 1];
        g.left = ROUND_TIME; g.state = 'seek'; g.hintC = null;
        A.paintKidInto($('hidePortrait'), g.target);
        $('hideRound').textContent = `第${BZ.cnNum(g.round)}回 / 共三回`;
        hud.hidden = false;
        hud.animate([{ transform: 'scale(1.15)' }, { transform: 'scale(1)' }], { duration: 400 });
        // 镜头拉远，从一个随机位置开始找
        const cam = BZ.scene.cam;
        if (cam.z > 1.05) BZ.scene.toggleZoom();
        BZ.scene.say('藏好了没有？');
        BZ.sound.wood(0.7);
      }
      function end() {
        g.state = 'done'; hud.hidden = true;
        const grade = g.foundN >= 3 ? '甲' : g.foundN === 2 ? '乙' : g.foundN === 1 ? '丙' : '丁';
        api.finish({
          score: g.score, grade, delay: 900,
          title: g.foundN === 3 ? '火眼金睛！' : g.foundN ? '找到啦' : '都藏得太好了',
          lines: [`找到 <b>${g.foundN}</b> / 3 个孩子`, `得分 <b>${g.score}</b>（剩余时间越多分越高）`],
        });
      }
      function found() {
        const k = BZ.ASSETS.kids[g.target];
        g.foundN++; g.score += 100 + Math.round(g.left * 6);
        g.state = 'between'; g.pause = 1.6;
        BZ.scene.burst(k.x, k.y + 10, 30, ['#ffe7a8', '#e58aa0', '#b3261e']);
        if (!BZ.store.get().found.includes(g.target)) BZ.scene.discover(g.target); else { BZ.scene.hop(g.target, false); BZ.sound.chime(); }
        BZ.ui.toast(`<span class="t-seal">藏</span>找到了！<b>${BZ.GROUPS[k.g].name}</b>`, 1.6);
        BZ.scene.centerOn(k.x, k.y + 20);
      }
      function timeout() {
        const k = BZ.ASSETS.kids[g.target];
        g.state = 'between'; g.pause = 2.4;
        g.hintC = { x: k.x, y: k.y + 24, r: 40, reveal: true };
        BZ.scene.centerOn(k.x, k.y + 20);
        BZ.sound.fail();
        BZ.ui.toast('时间到——他在这儿呢！', 2);
      }

      const handler = {
        onKid(id) {
          if (g.state !== 'seek') return;
          if (id === g.target) found();
          else {
            g.left = Math.max(0, g.left - 3); g.flash = 1;
            BZ.scene.hop(id, false);
            BZ.sound.pop(0.5);
            const k = BZ.ASSETS.kids[id];
            BZ.ui.toast(`不是他——那是<b>${BZ.GROUPS[k.g].name}</b>（-3 息）`, 1.4);
          }
        },
        onMiss(w) { if (BZ.isWater(w.x, w.y)) BZ.sound.plop(0.4); },
        drawWorld(c) {
          if (!g.hintC) return;
          const h = g.hintC, t = api.time;
          c.save();
          c.beginPath(); c.arc(h.x, h.y, h.r + Math.sin(t * 4) * 5, 0, TAU);
          c.setLineDash([10, 8]); c.lineDashOffset = -t * 30; c.lineWidth = h.reveal ? 3 : 2.5;
          c.strokeStyle = h.reveal ? '#ffe7a8' : 'rgba(255,231,168,.85)'; c.stroke();
          if (!h.reveal) { c.fillStyle = 'rgba(255,231,168,.08)'; c.fill(); }
          c.restore();
        },
      };

      return {
        _dbg: { g }, // 宣传片录制用的自动演示入口
        start() {
          BZ.scene.setMode('hide', handler);
          nextRound();
        },
        update(dt) {
          g.flash = Math.max(0, g.flash - dt * 3);
          if (g.state === 'seek') {
            g.left -= dt;
            const k = BZ.ASSETS.kids[g.target];
            if (g.left <= 20 && !g.secTold) {
              g.secTold = true;
              const sec = BZ.SECTIONS.find((s) => k.x >= s.x0 && k.x < s.x1);
              BZ.ui.toast(`线索：他在<b>「${sec.name}」</b>一带`, 2.4);
            }
            if (g.left <= 10 && !g.hintC) {
              g.hintC = { x: k.x + BZ.rand(-50, 50), y: k.y + 24 + BZ.rand(-30, 30), r: 120 };
              BZ.sound.tick(1);
            }
            if (g.left <= 5 && Math.ceil(g.left) !== g.lastTick) { g.lastTick = Math.ceil(g.left); BZ.sound.tick(1); }
            if (g.left <= 0) timeout();
          } else if (g.state === 'between') {
            g.pause -= dt;
            if (g.pause <= 0) { g.secTold = false; nextRound(); }
          }
          $('hideTime').textContent = Math.max(0, Math.ceil(g.left));
          $('hideBar').style.width = (BZ.clamp(g.left / ROUND_TIME, 0, 1) * 100) + '%';
          hud.style.borderColor = g.flash > 0 ? '#e5484d' : '';
          api.setStats(`第<b>${Math.max(1, g.round)}</b>回　找到<b>${g.foundN}</b>　得分<b>${g.score}</b>`);
        },
        onPause(p) { hud.hidden = p || g.state === 'done'; },
        dispose() { hud.hidden = true; BZ.scene.setMode('explore'); },
        draw(c) { // 开场：戏瓶一带，童子蒙眼数数
          const W = api.W, H = api.H;
          const s = Math.max(W / bg.width, H / bg.height);
          c.drawImage(bg, (W - bg.width * s) / 2, (H - bg.height * s) / 2, bg.width * s, bg.height * s);
          c.fillStyle = 'rgba(30,20,10,.55)'; c.fillRect(0, 0, W, H);
          A.text(c, '藏好了没有？', W / 2, H * 0.26, 54, '#fff3df', 'center', { stroke: 'rgba(30,15,5,.8)', strokeW: 8 });
          A.text(c, '一、二、三……我来找啦！', W / 2, H * 0.36, 28, '#ffe7a8', 'center', { stroke: 'rgba(30,15,5,.8)', strokeW: 6 });
        },
      };
    },
  });
})();
