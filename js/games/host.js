// 小游戏框架：开场卡、倒计时、暂停、结算、盖印
(function () {
  const BZ = window.BZ;
  const $ = (id) => document.getElementById(id);
  const registry = {};
  let cur = null;           // { id, def, game, state: 'intro'|'count'|'play'|'pause'|'result', t, count }
  let canvas, ctx, cssW = 1, cssH = 1, dpr = 1;
  const api = { W: 1280, H: 720, S: 1, time: 0, keys: new Set(), ptr: { x: 0, y: 0, down: false } };

  const G = (BZ.games = {
    register(id, def) { registry[id] = def; },
    get active() { return !!cur; },
    get cur() { return cur; },
    get api() { return api; },
    open, close,
  });

  const GRADE_ORDER = ['丁', '丙', '乙', '甲'];
  G.gradeOf = (v, thresholds) => (v >= thresholds[0] ? '甲' : v >= thresholds[1] ? '乙' : v >= thresholds[2] ? '丙' : '丁');

  function layout() {
    const r = BZ.fitCanvas(canvas); cssW = r.w; cssH = r.h; dpr = r.dpr;
    api.S = Math.min(cssH / 720, cssW / 960);
    api.W = cssW / api.S; api.H = cssH / api.S;
  }
  function toLogical(e) {
    const rect = canvas.getBoundingClientRect();
    return { x: (e.clientX - rect.left) / api.S, y: (e.clientY - rect.top) / api.S };
  }

  function init() {
    canvas = $('gameCanvas'); ctx = canvas.getContext('2d');
    window.addEventListener('resize', () => cur && layout());
    canvas.addEventListener('pointerdown', (e) => {
      if (!cur || cur.state !== 'play') return;
      canvas.setPointerCapture(e.pointerId);
      const p = toLogical(e); Object.assign(api.ptr, p, { down: true });
      cur.game.pointer && cur.game.pointer('down', p.x, p.y, e);
    });
    canvas.addEventListener('pointermove', (e) => {
      if (!cur) return;
      const p = toLogical(e); api.ptr.x = p.x; api.ptr.y = p.y;
      if (cur.state === 'play' && cur.game.pointer) cur.game.pointer('move', p.x, p.y, e);
    });
    const up = (e) => {
      if (!cur) return; api.ptr.down = false;
      const p = toLogical(e);
      if (cur.state === 'play' && cur.game.pointer) cur.game.pointer('up', p.x, p.y, e);
    };
    canvas.addEventListener('pointerup', up);
    canvas.addEventListener('pointercancel', up);
    canvas.addEventListener('contextmenu', (e) => e.preventDefault());
    $('gameClose').onclick = () => close();
    $('gamePause').onclick = () => setPause(cur && cur.state !== 'pause');
    $('resumeBtn').onclick = () => setPause(false);
    $('quitBtn').onclick = () => close();
    $('introStart').onclick = () => begin();
    $('againBtn').onclick = () => restart();
    $('backBtn').onclick = () => close();
  }

  G.keyDown = (e) => {
    if (!cur) return false;
    const code = e.code;
    if (code === 'Escape') { if (cur.state === 'play') setPause(true); else if (cur.state === 'pause') setPause(false); else close(); return true; }
    if (code === 'KeyP' && (cur.state === 'play' || cur.state === 'pause')) { setPause(cur.state === 'play'); return true; }
    if ((code === 'Enter' || code === 'Space') && cur.state === 'intro') { begin(); return true; }
    if (cur.def.inScene && cur.state === 'play') return false;
    if (code === 'Enter' && cur.state === 'result') { restart(); return true; }
    if (cur.state === 'play') {
      if (e.repeat) return true;
      api.keys.add(code);
      cur.game.key && cur.game.key('down', code, e);
    }
    return true;
  };
  G.keyUp = (e) => {
    if (!cur) return false;
    if (cur.def.inScene && cur.state === 'play') return false;
    api.keys.delete(e.code);
    if (cur.state === 'play' && cur.game.key) cur.game.key('up', e.code, e);
    return true;
  };

  function open(id) {
    const def = registry[id]; if (!def) return;
    if (!canvas) init();
    BZ.sound.init();
    cur = { id, def, game: null, state: 'intro', t: 0 };
    $('gameLayer').hidden = false;
    layout();
    $('gameTitle').textContent = def.title;
    $('gameStats').innerHTML = '';
    showCard('gameIntro');
    $('introSeal').textContent = def.glyph;
    $('introTitle').textContent = def.title;
    $('introSub').textContent = def.sub;
    $('introRules').innerHTML = def.rules;
    const lore = BZ.LORE && BZ.LORE[id];
    $('introLore').hidden = !lore;
    if (lore) $('introLore').querySelector('p').textContent = lore;
    const best = BZ.store.get().best[id];
    $('introBest').textContent = best ? `最佳：${def.bestText ? def.bestText(best) : best.score + ' 分'}（${best.grade}）` : '';
    // 背景先画一帧
    cur.game = def.create(api);
    BZ.scene.setActive(false);
    BZ.sound.setAmbientLevel(0.15);
    BZ.ui.onGameOpen && BZ.ui.onGameOpen(id);
    setTimeout(() => $('introStart').focus(), 50);
  }

  function showCard(id) {
    ['gameIntro', 'gamePaused', 'gameResult'].forEach((c) => { $(c).hidden = c !== id; });
  }

  function begin() {
    if (!cur) return;
    showCard(null);
    cur.state = 'count'; cur.t = 0; cur.count = 3;
    BZ.sound.wood(0.8);
  }
  function restart() {
    if (!cur) return;
    cur.game && cur.game.dispose && cur.game.dispose();
    cur.game = cur.def.create(api);
    $('resultStamp').innerHTML = ''; $('resultStamp').className = 'gr-stamp';
    begin();
  }
  function setPause(v) {
    if (!cur) return;
    if (v && cur.state === 'play') { cur.state = 'pause'; if (cur.def.inScene) sceneMode(false); showCard('gamePaused'); cur.game.onPause && cur.game.onPause(true); }
    else if (!v && cur.state === 'pause') { cur.state = 'play'; showCard(null); if (cur.def.inScene) sceneMode(true); cur.game.onPause && cur.game.onPause(false); }
  }
  // 在画卷上进行的游戏：游戏层让出，画卷恢复
  function sceneMode(on) {
    $('gameLayer').hidden = on;
    BZ.scene.setActive(on);
    if (!on) layout();
  }
  G.pause = (v) => setPause(v);
  G.autoPause = () => setPause(true);

  function close() {
    if (!cur) return;
    cur.game && cur.game.dispose && cur.game.dispose();
    const id = cur.id;
    if (cur.def.inScene) BZ.scene.setMode('explore');
    cur = null; api.keys.clear();
    $('gameLayer').hidden = true; showCard(null);
    BZ.scene.setActive(true);
    BZ.sound.setAmbientLevel(0.5);
    BZ.ui.onGameClose && BZ.ui.onGameClose(id);
    document.getElementById('painting').focus();
  }

  // 游戏调用：结束本局
  api.finish = (res) => {
    if (!cur || cur.state === 'result') return;
    cur.state = 'result';
    const wasScene = cur.def.inScene;
    const id = cur.id, st = BZ.store.get();
    st.plays[id] = (st.plays[id] || 0) + 1;
    const prev = st.best[id];
    const better = !prev || res.score > prev.score;
    if (better) st.best[id] = { score: res.score, grade: res.grade };
    const pass = GRADE_ORDER.indexOf(res.grade) >= 2;
    const newSeal = pass && !st.seals[id];
    if (pass) st.seals[id] = true;
    BZ.store.save();
    if (BZ.story) BZ.story.onFinish(id);
    setTimeout(() => {
      if (!cur) return;
      if (wasScene) { sceneMode(false); }
      showCard('gameResult');
      $('resultTitle').textContent = res.title || (pass ? '好！' : '再试一次');
      $('resultGrade').textContent = res.grade;
      $('resultLines').innerHTML = res.lines.join('<br>') + (better && prev ? '<br><b>新纪录！</b>' : '') + (newSeal ? '<br>盖下一方印：<b>「' + BZ.SEALS.find((s) => s.id === id).text + '」</b>' : pass ? '' : '<br>拿到「乙」等可得一方印');
      const stamp = $('resultStamp'); stamp.innerHTML = ''; stamp.className = 'gr-stamp';
      if (pass) {
        const seal = BZ.SEALS.find((s) => s.id === id);
        stamp.appendChild(BZ.art.sealCanvas(seal.text, 86, { style: 'bai' }));
        requestAnimationFrame(() => stamp.classList.add('on'));
        setTimeout(() => BZ.sound.stamp(), 120);
        BZ.sound.success();
      } else BZ.sound.fail();
      if (newSeal) BZ.ui.onSeal(id);
      $('againBtn').focus();
    }, res.delay ?? 700);
  };
  api.setStats = (html) => { const el = $('gameStats'); if (el._h !== html) { el.innerHTML = html; el._h = html; } };
  api.region = (rect, scale, opts) => BZ.painting.regionCanvas(rect, scale, opts);
  api.silkBg = (g, tint = 0.15) => BZ.art.silkFill(g, api.W, api.H, BZ.images.silk, tint);

  // 主循环由 main.js 调用
  G.update = (dt) => {
    if (!cur) return;
    api.time += dt;
    if (cur.state === 'count') {
      cur.t += dt;
      if (cur.t >= 0.7) { cur.t = 0; cur.count--; if (cur.count > 0) BZ.sound.wood(0.8); else { BZ.sound.gong(0.6); } }
      if (cur.count <= 0 && cur.t > 0.35) { cur.state = 'play'; if (cur.def.inScene) sceneMode(true); cur.game.start && cur.game.start(); }
    }
    if (cur.state === 'play' && cur.game.update) cur.game.update(dt);
    else if (cur.game && cur.game.idle) cur.game.idle(dt);
  };
  G.draw = () => {
    if (!cur) return;
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    const k = api.S * dpr;
    ctx.setTransform(k, 0, 0, k, 0, 0);
    if (cur.game && cur.game.draw) cur.game.draw(ctx);
    if (cur.state === 'count') {
      const txt = cur.count > 0 ? BZ.cnNum(cur.count) : '起！';
      const u = cur.t / 0.7;
      ctx.save(); ctx.fillStyle = 'rgba(20,12,6,.25)'; ctx.fillRect(0, 0, api.W, api.H);
      ctx.globalAlpha = 1 - u * 0.6;
      BZ.art.seal(ctx, txt, api.W / 2, api.H / 2, 150 * (1.25 - u * 0.25), { style: 'bai', rot: -0.06 });
      ctx.restore();
    }
  };
})();
