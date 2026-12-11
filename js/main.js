// 入口：加载、主循环、键盘
(function () {
  const BZ = window.BZ;
  const $ = (id) => document.getElementById(id);

  async function boot() {
    const bar = document.querySelector('.ld-bar span');
    try {
      await BZ.painting.load((p) => { bar.style.width = Math.round(p * 100) + '%'; });
    } catch (e) {
      document.querySelector('#loading p').textContent = '画卷加载失败：' + e.message;
      return;
    }
    if (BZ.actors) BZ.actors.load();
    BZ.scene.init($('scene'));
    BZ.ui.init();
    if (BZ.story) BZ.story.init();
    $('loading').classList.add('done');
    setTimeout(() => $('loading').remove(), 800);
    if (!BZ.store.get().seenIntro) BZ.ui.showIntro();
    else {
      // 浏览器要求用户操作后才能出声：第一次点击时开启环境声
      const once = () => { BZ.sound.init(); BZ.sound.ambient(true); window.removeEventListener('pointerdown', once); window.removeEventListener('keydown', once); };
      window.addEventListener('pointerdown', once); window.addEventListener('keydown', once);
    }
    $('painting').focus();
    let last = performance.now();
    const loop = (now) => {
      const dt = Math.min(0.05, (now - last) / 1000); last = now;
      if (BZ.games.active) { BZ.games.update(dt); BZ.games.draw(); }
      if (BZ.mood && !BZ.games.active) BZ.mood.update(dt);
      BZ.scene.update(dt); BZ.scene.draw();
      requestAnimationFrame(loop);
    };
    requestAnimationFrame(loop);
  }

  const anyDialogOpen = () => [...document.querySelectorAll('dialog')].some((d) => d.open) || !$('intro').hidden;

  window.addEventListener('keydown', (e) => {
    if (BZ.games.active && BZ.games.keyDown(e)) { e.preventDefault(); return; }
    if (anyDialogOpen()) {
      if (e.code === 'Enter' && !$('intro').hidden) { $('introGo').click(); e.preventDefault(); }
      return;
    }
    if (e.target && (e.target.tagName === 'INPUT' || e.target.tagName === 'TEXTAREA')) return;
    const S = BZ.scene;
    switch (e.code) {
      case 'ArrowLeft': case 'KeyA': S.keyDown('left'); e.preventDefault(); break;
      case 'ArrowRight': case 'KeyD': S.keyDown('right'); e.preventDefault(); break;
      case 'Space': BZ.ui.setPaused(!S.paused); e.preventDefault(); break;
      case 'KeyE': case 'Enter': { const st = S.nearStation(); if (st && S.mode === 'explore') BZ.ui.startStation(st); e.preventDefault(); break; }
      case 'KeyM': BZ.ui.toggleSound(); break;
      case 'KeyF': BZ.ui.toggleFull(); break;
      case 'KeyZ': S.toggleZoom(); break;
      case 'KeyH': BZ.ui.hint(); break;
      case 'KeyB': BZ.ui.openAlbum(); break;
      case 'Home': S.focusX(0); break;
      case 'End': S.focusX(BZ.painting.W); break;
      case 'Escape': S.setAuto(false); break;
    }
  });
  window.addEventListener('keyup', (e) => {
    if (BZ.games.active && BZ.games.keyUp(e)) return;
    if (e.code === 'ArrowLeft' || e.code === 'KeyA') BZ.scene.keyUp('left');
    if (e.code === 'ArrowRight' || e.code === 'KeyD') BZ.scene.keyUp('right');
  });
  window.addEventListener('blur', () => { BZ.scene.keyUp('left'); BZ.scene.keyUp('right'); });
  document.addEventListener('visibilitychange', () => {
    BZ.sound.pageHidden(document.hidden);
    if (document.hidden && BZ.games.active) BZ.games.autoPause();
  });

  boot();
})();
