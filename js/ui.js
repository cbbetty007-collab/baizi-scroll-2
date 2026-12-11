// 界面：顶栏、底栏、小地图、图鉴、印谱、提示
(function () {
  const BZ = window.BZ;
  const $ = (id) => document.getElementById(id);
  const TOTAL = () => BZ.ASSETS.kids.length;
  const MILESTONES = [10, 25, 50, 75, 90];

  const U = (BZ.ui = {});
  let nearShown = null, lastMini = '';

  U.init = () => {
    // 板块
    const box = $('districts');
    BZ.SECTIONS.forEach((s) => {
      const b = document.createElement('button');
      b.className = 'district'; b.dataset.id = s.id;
      b.innerHTML = `<span class="dot"></span>${s.name}<span class="done"></span>`;
      b.title = `浏览「${s.name}」`;
      b.onclick = () => { BZ.scene.focusX(s.cx, false); };
      box.appendChild(b);
    });
    // 小地图
    $('miniImg').src = BZ.ASSETS.mini;
    const mini = $('minimap');
    let mdrag = false;
    const go = (e) => { const r = mini.getBoundingClientRect(); BZ.scene.focusX(BZ.clamp((e.clientX - r.left) / r.width, 0, 1) * BZ.painting.W, false); };
    mini.addEventListener('pointerdown', (e) => { mdrag = true; mini.setPointerCapture(e.pointerId); mini.classList.add('active'); go(e); });
    mini.addEventListener('pointermove', (e) => mdrag && go(e));
    mini.addEventListener('pointerup', () => { mdrag = false; mini.classList.remove('active'); });

    // 按钮
    const hold = (el, key) => {
      const on = (e) => { e.preventDefault(); BZ.sound.init(); BZ.scene.keyDown(key); };
      const off = () => BZ.scene.keyUp(key);
      el.addEventListener('pointerdown', on); el.addEventListener('pointerup', off); el.addEventListener('pointerleave', off); el.addEventListener('pointercancel', off);
    };
    hold($('leftBtn'), 'left'); hold($('rightBtn'), 'right');
    $('playBtn').onclick = () => BZ.scene.setAuto(!BZ.scene.hero.auto);
    $('actBtn').onclick = () => { const st = BZ.scene.nearStation(); if (st) U.startStation(st); };
    $('zoomBtn').onclick = () => BZ.scene.toggleZoom();
    $('soundBtn').onclick = () => U.toggleSound();
    $('pauseBtn').onclick = () => U.setPaused(!BZ.scene.paused);
    $('fullBtn').onclick = () => U.toggleFull();
    $('helpBtn').onclick = () => $('helpDlg').showModal();
    $('titleSeal').onclick = () => $('aboutDlg').showModal();
    $('foundCounter').onclick = () => U.openAlbum();
    $('sealsBtn').onclick = () => U.openSeals();
    $('hintBtn').onclick = () => U.hint();
    $('saveCardBtn').onclick = () => U.saveCard();
    $('resetBtn').onclick = () => {
      if (confirm('确定清空寻子、印章和最佳成绩吗？')) { BZ.store.reset(); location.reload(); }
    };
    $('startOverBtn').onclick = () => { $('aboutDlg').close(); U.showIntro(); };
    document.querySelectorAll('dialog [data-close]').forEach((b) => (b.onclick = () => b.closest('dialog').close()));
    document.querySelectorAll('dialog').forEach((d) => d.addEventListener('click', (e) => { if (e.target === d) d.close(); }));
    $('introGo').onclick = () => {
      $('intro').hidden = true; BZ.store.get().seenIntro = true; BZ.store.save();
      BZ.sound.init(); BZ.sound.ambient(true); BZ.sound.chime(0.6);
      BZ.scene.say('跟我来！');
    };
    syncSound();
    U.refreshCounter();
    U.refreshDistricts();
  };

  U.showIntro = () => { $('intro').hidden = false; setTimeout(() => $('introGo').focus(), 50); };

  // ---------------- 同步
  U.syncMinimap = (x0, x1, hx) => {
    const W = BZ.painting.W;
    const key = Math.round(x0) + ',' + Math.round(x1) + ',' + Math.round(hx);
    if (key === lastMini) return; lastMini = key;
    const v = $('miniView');
    v.style.left = (BZ.clamp(x0 / W, 0, 1) * 100) + '%';
    v.style.width = (BZ.clamp((x1 - x0) / W, 0, 1) * 100) + '%';
    $('miniHero').style.left = (hx / W * 100) + '%';
    const cur = BZ.scene.currentSection();
    document.querySelectorAll('.district').forEach((b) => b.classList.toggle('cur', b.dataset.id === cur.id));
  };
  U.syncNear = (st) => {
    if (st === nearShown) return; nearShown = st;
    const b = $('actBtn');
    if (!st) { b.hidden = true; return; }
    b.hidden = false;
    b.querySelector('.act-glyph').textContent = st.glyph;
    b.querySelector('.act-text').textContent = st.name + ' (E)';
  };
  U.syncAuto = (on) => $('playBtn').classList.toggle('on', on);
  U.syncZoom = (on) => $('zoomBtn').classList.toggle('on', on);
  U.setPaused = (v) => {
    BZ.scene.setPaused(v);
    $('pauseBtn').classList.toggle('paused', v);
    $('pauseBtn').title = v ? '继续（空格）' : '暂停动画（空格）';
  };
  function syncSound() {
    const on = BZ.sound.enabled;
    $('soundBtn').setAttribute('aria-pressed', on ? 'true' : 'false');
    $('soundBtn').title = on ? '关闭声音 (M)' : '开启声音 (M)';
  }
  U.toggleSound = () => {
    BZ.sound.setEnabled(!BZ.sound.enabled); syncSound();
    if (BZ.sound.enabled) { BZ.sound.ambient(true); BZ.sound.chime(0.5); }
  };
  U.toggleFull = () => {
    if (document.fullscreenElement) document.exitFullscreen();
    else (document.documentElement.requestFullscreen || document.documentElement.webkitRequestFullscreen || (() => {})).call(document.documentElement);
  };

  // ---------------- 游戏入口
  U.startStation = (st) => {
    if (BZ.games.active) return;
    BZ.scene.setAuto(false);
    BZ.games.open(st.id);
  };
  U.onGameClose = () => { U.refreshDistricts(); if (BZ.story) BZ.story.render(); };

  // ---------------- 提示
  U.toast = (html, life = 2.6) => {
    const el = document.createElement('div');
    el.className = 'toast'; el.innerHTML = html; el.style.setProperty('--life', life + 's');
    $('toasts').appendChild(el);
    setTimeout(() => el.remove(), (life + 0.5) * 1000);
    const all = $('toasts').children; if (all.length > 3) all[0].remove();
    return el;
  };

  U.refreshCounter = () => { $('foundNum').textContent = BZ.store.get().found.length; };
  U.refreshDistricts = () => {
    const seals = BZ.store.get().seals;
    document.querySelectorAll('.district').forEach((b) => {
      const sts = BZ.STATIONS.filter((s) => s.sec === b.dataset.id);
      const done = sts.length && sts.every((s) => seals[s.id]);
      b.querySelector('.done').textContent = done ? '印' : '';
    });
  };

  U.onFound = (id) => {
    const st = BZ.store.get(), n = st.found.length, k = BZ.ASSETS.kids[id];
    U.refreshCounter();
    const fc = $('foundCounter'); fc.classList.remove('bump'); void fc.offsetWidth; fc.classList.add('bump');
    const el = U.toast(`<canvas></canvas><span>寻得第 <b>${n}</b> 子 · ${BZ.GROUPS[k.g].name}</span>`, 2.2);
    BZ.art.paintKidInto(el.querySelector('canvas'), id);
    if (MILESTONES.includes(n)) {
      setTimeout(() => U.toast(`<span class="t-seal">百</span>已寻得 <b>${n}</b> 子，还差 ${TOTAL() - n} 个`, 3), 600);
      BZ.sound.success();
    }
    if (n >= TOTAL() && !st.seals.baizi) {
      st.seals.baizi = true; BZ.store.save();
      setTimeout(() => { BZ.scene.celebrate(); BZ.sound.success(); U.onSeal('baizi'); U.toast('<span class="t-seal">百</span>百子寻齐！<b>「百子千孙」</b>大印已入印谱', 5); }, 800);
    }
  };
  U.onSeal = (id) => {
    const s = BZ.SEALS.find((x) => x.id === id);
    U.toast(`<span class="t-seal">印</span>印谱新添一方：<b>「${s.text}」</b>`, 3);
    U.refreshDistricts();
  };

  U.hint = () => {
    const k = BZ.scene.showHint();
    if (!k) { U.toast('一百零一子已全部寻得！'); return; }
    const sec = BZ.SECTIONS.find((s) => k.x >= s.x0 && k.x < s.x1);
    U.toast(`<span class="t-seal">踪</span>圈中藏着一个孩子——在「${sec.name}」`, 2.4);
    const b = $('hintBtn'); b.disabled = true; let n = 12;
    const iv = setInterval(() => { n--; b.textContent = n > 0 ? `寻踪 ${n}` : '寻踪'; if (n <= 0) { clearInterval(iv); b.disabled = false; } }, 1000);
  };

  // ---------------- 图鉴
  let albumFilter = 'all';
  U.openAlbum = () => {
    renderAlbum();
    $('albumDlg').showModal();
  };
  function renderAlbum() {
    const found = new Set(BZ.store.get().found);
    $('albumCount').textContent = `已寻得 ${found.size} / ${TOTAL()}`;
    const gbox = $('albumGroups'); gbox.innerHTML = '';
    const mk = (id, label, n, t) => {
      const b = document.createElement('button'); b.className = albumFilter === id ? 'cur' : '';
      b.innerHTML = `${label}<i>${n}/${t}</i>`; b.onclick = () => { albumFilter = id; renderAlbum(); }; gbox.appendChild(b);
    };
    mk('all', '全部', found.size, TOTAL());
    Object.entries(BZ.GROUPS).forEach(([gid, g]) => {
      const ks = BZ.ASSETS.kids.filter((k) => k.g === gid);
      mk(gid, g.name, ks.filter((k) => found.has(k.id)).length, ks.length);
    });
    const grid = $('albumGrid'); grid.innerHTML = '';
    const list = BZ.ASSETS.kids.filter((k) => albumFilter === 'all' || k.g === albumFilter);
    list.forEach((k) => {
      const got = found.has(k.id);
      const b = document.createElement('button');
      b.className = 'kid-card' + (got ? '' : ' unknown');
      b.innerHTML = `<canvas></canvas><span class="kc-no">${k.id + 1}</span><span class="kc-name">${got ? BZ.GROUPS[k.g].name : '？'}</span>`;
      BZ.art.paintKidInto(b.querySelector('canvas'), k.id);
      b.onclick = () => showDetail(k, b);
      grid.appendChild(b);
    });
  }
  function showDetail(k, card) {
    const grid = $('albumGrid');
    grid.querySelectorAll('.kid-detail').forEach((d) => d.remove());
    const got = BZ.store.get().found.includes(k.id);
    const g = BZ.GROUPS[k.g];
    const sec = BZ.SECTIONS.find((s) => k.x >= s.x0 && k.x < s.x1);
    const d = document.createElement('div'); d.className = 'kid-detail';
    d.innerHTML = got
      ? `<canvas></canvas><div><h4>第 ${k.id + 1} 子 · ${g.name}</h4><p>${g.desc}</p><p>「${BZ.pick(g.lines)}」</p><button class="pill">在画中看他</button></div>`
      : `<canvas></canvas><div><h4>第 ${k.id + 1} 子 · 尚未寻得</h4><p>线索：他在「${sec.name}」一带。去画里找找，点中他就能收进图鉴。</p><button class="pill">去「${sec.name}」找</button></div>`;
    const cv = d.querySelector('canvas'); BZ.art.paintKidInto(cv, k.id);
    if (!got) cv.style.filter = 'brightness(.18) sepia(1) blur(1.5px)';
    d.querySelector('button').onclick = () => {
      $('albumDlg').close();
      if (got) { BZ.scene.centerOn(k.x, k.y + 20, 2.2); setTimeout(() => BZ.scene.hop(k.id, true), 700); }
      else BZ.scene.focusX(sec.cx, false);
    };
    // 插在这一行之后
    const cards = [...grid.querySelectorAll('.kid-card')];
    const cols = Math.max(1, Math.round(grid.clientWidth / (card.offsetWidth + 10)));
    const idx = cards.indexOf(card);
    const after = cards[Math.min(cards.length - 1, Math.floor(idx / cols) * cols + cols - 1)];
    after.after(d);
    d.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
  }

  // ---------------- 印谱
  U.openSeals = () => {
    const st = BZ.store.get();
    const grid = $('sealsGrid'); grid.innerHTML = '';
    let n = 0;
    BZ.SEALS.forEach((s) => {
      const got = !!st.seals[s.id]; if (got) n++;
      const best = st.best[s.id];
      const cell = document.createElement('div'); cell.className = 'seal-cell' + (got ? '' : ' locked');
      cell.appendChild(BZ.art.sealCanvas(s.text, 96, { style: 'bai' }));
      const stTxt = s.id === 'baizi' ? `寻得 ${st.found.length}/${TOTAL()}` : best ? `最佳 ${best.score}（${best.grade}）` : '未玩';
      cell.insertAdjacentHTML('beforeend', `<div class="sc-name">${s.text}</div><div class="sc-sub">${s.sub} · ${stTxt}</div>`);
      if (!got && s.id !== 'baizi') { cell.style.cursor = 'pointer'; cell.title = '去玩这个游戏'; cell.onclick = () => { $('sealsDlg').close(); const sta = BZ.STATIONS.find((x) => x.id === s.id); BZ.scene.goStation(sta); }; }
      grid.appendChild(cell);
    });
    $('sealsCount').textContent = `已得 ${n} / ${BZ.SEALS.length} 方`;
    $('sealsDlg').showModal();
  };

  // 保存图片：普通网页直接下载；嵌在 claude.ai 里时走平台的 downloads 能力；
  // 都不行（如外链访客、部分手机内置浏览器）就把图片摆出来，长按或右键另存
  const inFrame = (() => { try { return window.top !== window; } catch (e) { return true; } })();
  const toBlob = (url) => { const [h, b] = url.split(','), bin = atob(b), u = new Uint8Array(bin.length); for (let i = 0; i < bin.length; i++) u[i] = bin.charCodeAt(i); return new Blob([u], { type: h.slice(5, h.indexOf(';')) }); };
  let dlApi;
  const platformDownloads = () => {
    if (!(window.claude && window.claude.use)) return Promise.resolve(null);
    if (!dlApi) dlApi = Promise.race([window.claude.use('downloads').catch(() => null), new Promise((r) => setTimeout(() => r(null), 4000))]);
    return dlApi;
  };
  U.showImage = (url, name) => {
    let d = $('imgDlg');
    if (!d) {
      d = document.createElement('dialog'); d.id = 'imgDlg'; d.className = 'scroll-dlg img-dlg';
      d.innerHTML = '<div class="dlg-head"><h1>保存图片</h1><button class="dlg-x" aria-label="关闭">×</button></div><p class="img-tip">长按图片（手机）或右键「图片另存为」（电脑）即可保存</p><img alt="">';
      d.querySelector('.dlg-x').onclick = () => d.close();
      d.addEventListener('click', (e) => { if (e.target === d) d.close(); });
      document.body.appendChild(d);
    }
    const im = d.querySelector('img'); im.src = url; im.title = name; d.showModal();
  };
  U.saveImage = async (url, name, okHtml) => {
    if (inFrame) {
      const dl = await platformDownloads();
      if (dl) {
        try { await dl.save({ filename: name, data: toBlob(url) }); U.toast(okHtml, 2.4); return; }
        catch (e) { if (e && e.code === 'declined') return; }
      }
      U.showImage(url, name); return;
    }
    const a = document.createElement('a'); a.download = name; a.href = url;
    document.body.appendChild(a); a.click(); a.remove();
    U.toast(okHtml, 2.4);
  };

  // 保存印谱画笺（JPEG）
  U.saveCard = () => {
    const st = BZ.store.get();
    const d = new Date();
    const render = (withImages) => {
      const W = 1200, H = 760;
      const c = document.createElement('canvas'); c.width = W; c.height = H;
      const g = c.getContext('2d');
      if (withImages) BZ.art.silkFill(g, W, H, BZ.images.silk, 0.45);
      else { g.fillStyle = '#e3cd9b'; g.fillRect(0, 0, W, H); BZ.art.silkFill(g, W, H, null, 0.55); }
      g.strokeStyle = '#8a6a40'; g.lineWidth = 3; g.strokeRect(30, 30, W - 60, H - 60);
      g.strokeStyle = 'rgba(138,106,64,.5)'; g.lineWidth = 1; g.strokeRect(42, 42, W - 84, H - 84);
      if (withImages) {
        const strip = BZ.painting.regionCanvas([0, 0, BZ.painting.W, BZ.painting.H], (W - 120) / BZ.painting.W);
        g.globalAlpha = 0.9; g.drawImage(strip, 60, 70, W - 120, (W - 120) * strip.height / strip.width); g.globalAlpha = 1;
      }
      BZ.art.text(g, '百 子 图 · 印 谱', W / 2, 310, 52, '#2a1f15');
      BZ.art.text(g, `寻得 ${st.found.length} / ${TOTAL()} 子　·　${d.getFullYear()}年${d.getMonth() + 1}月${d.getDate()}日`, W / 2, 360, 24, '#5b4226');
      BZ.SEALS.forEach((s, i) => {
        const x = 150 + (i % 4) * 300, y = 470 + Math.floor(i / 4) * 160;
        const got = !!st.seals[s.id];
        g.globalAlpha = got ? 1 : 0.18;
        BZ.art.seal(g, s.text, x, y, 110, { style: 'bai', rot: (i % 3 - 1) * 0.05 });
        g.globalAlpha = 1;
        BZ.art.text(g, s.sub, x, y + 72, 18, got ? '#2a1f15' : '#8a7a5a');
      });
      BZ.art.text(g, '仿 宋 苏汉臣《长春百子图》 可交互长卷', W - 70, H - 58, 16, '#6b5536', 'right');
      return c.toDataURL('image/jpeg', 0.9);
    };
    let url;
    try { url = render(true); } catch (e) { url = render(false); } // 直接打开本地文件时，含图片的画布不能导出
    U.saveImage(url, `百子图印谱-${d.getFullYear()}${String(d.getMonth() + 1).padStart(2, '0')}${String(d.getDate()).padStart(2, '0')}.jpg`, '<span class="t-seal">印</span>印谱画笺已保存');
  };
})();
