// 宣传片录制：小游戏自动演示（注入页面）
(() => {
  const st = { fishT: 0, lastLane: 0 };
  function tick() {
    requestAnimationFrame(tick);
    const C = BZ.games.cur;
    if (!C || C.state !== 'play' || !C.game || !C.game._dbg) return;
    const d = C.game._dbg, g = d.g, api = BZ.games.api, key = (t, c) => C.game.key(t, c);
    const tap = (c) => { key('down', c); setTimeout(() => key('up', c), 60); };
    if (C.id === 'lion') {
      const now = d.now();
      for (const n of d.chart.notes) {
        if (n.judged || n.auto) continue;
        const dt = n.t - now;
        if (dt > 0.03) break;
        if (dt > -0.02) { n.auto = true; if (Math.random() > 0.04) tap(n.lane ? 'KeyJ' : 'KeyF'); }
      }
    } else if (C.id === 'jianzi') {
      const s = g.sh; if (!s) return;
      g.ptrX = s.x - (d.footPos().x - g.px) * 0.9;
      if (s.vy > 0 && s.y > d.ideal() - 18 && g.kickT >= 0.18) tap('Space');
    } else if (C.id === 'kite') {
      const target = api.H * (0.36 + 0.08 * Math.sin(performance.now() / 1400));
      const want = g.k.y > target || g.k.vy > 160;
      if (want !== g.pull) key(want ? 'down' : 'up', 'Space');
    } else if (C.id === 'top') {
      if (Math.abs(d.ringRadius() - d.TOPR) < 5 && g.cd <= 0) tap('Space');
    } else if (C.id === 'fish') {
      const t = performance.now() / 1000;
      if (g.state === 'aim' && !g.hold && t - st.fishT > 0.6) { st.fishT = t; key('down', 'Space'); }
      else if (g.state === 'charge' && g.power > 0.72) key('up', 'Space');
      else if (g.state === 'bite' && !g.hold) { key('down', 'Space'); setTimeout(() => key('up', 'Space'), 80); }
      else if (g.state === 'reel') { if (g.tension < 0.5 && !g.hold) key('down', 'Space'); else if (g.tension > 0.68 && g.hold) key('up', 'Space'); }
      else if (g.state === 'show' && g.show && g.show.t > 1.4) { st.fishT = t; tap('Space'); }
    } else if (C.id === 'swing') {
      // 能量折算成振幅：振幅不到 1.2 弧度时，在最低点附近蹬
      const E = 0.5 * g.om * g.om + 6.6 * (1 - Math.cos(g.th)), amp = Math.acos(Math.max(-1, 1 - E / 6.6));
      if (amp < 1.2 && Math.abs(g.th) < d.WIN * 0.35 && Math.abs(g.om) > 0.25 && g.pumpT > 0.3) tap('Space');
    } else if (C.id === 'cricket') {
      if (!g.acted && g.pauseT <= 0 && Math.abs(d.ringR() - d.RING_MIN) < 4 && Math.random() > 0.08) tap('Space');
    } else if (C.id === 'lotus') {
      const bx = api.W * 0.27, ahead = g.items.filter((it) => it.x > bx - 10 && it.x < bx + 520).sort((a, b) => a.x - b.x);
      const bad = new Set(ahead.filter((it) => (it.type === 'stump' || it.type === 'egret') && it.x < bx + 320).map((it) => it.lane));
      const good = ahead.find((it) => it.type !== 'stump' && it.type !== 'egret' && !bad.has(it.lane));
      let want = good ? good.lane : g.lane;
      if (bad.has(want)) want = [0, 1, 2].find((l) => !bad.has(l)) ?? want;
      if (want < g.lane) tap('ArrowUp'); else if (want > g.lane) tap('ArrowDown');
    }
  }
  requestAnimationFrame(tick);
})();
