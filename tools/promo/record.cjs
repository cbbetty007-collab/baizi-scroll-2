// 宣传片素材录制（《长春百子图》版）：按分镜逐段录屏（CDP screencast），每段一个文件夹 + 帧时间戳
// 用法：node record.cjs file:///.../index.html [只录这些段,逗号分隔]
const puppeteer = require('puppeteer-core') // npm i puppeteer-core;
const fs = require('fs'), path = require('path');
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const URL = process.argv[2];
const ONLY = process.argv[3] ? process.argv[3].split(',') : null;
const RAW = path.join(__dirname, 'raw');

(async () => {
  const browser = await puppeteer.launch({
    executablePath: 'C:/Program Files/Google/Chrome/Application/chrome.exe', headless: 'new',
    args: ['--allow-file-access-from-files', '--autoplay-policy=no-user-gesture-required', '--disable-renderer-backgrounding', '--disable-background-timer-throttling'],
  });
  const page = await browser.newPage();
  await page.setViewport({ width: 1920, height: 1080, deviceScaleFactor: 1 });
  const errors = []; page.on('pageerror', (e) => errors.push(e.stack));
  await page.evaluateOnNewDocument(() => { localStorage.clear(); });
  const cdp = await page.target().createCDPSession();
  let cur = null;
  cdp.on('Page.screencastFrame', async (f) => {
    if (cur) { const n = cur.frames.length; const fn = String(n).padStart(5, '0') + '.jpg'; fs.writeFileSync(path.join(cur.dir, fn), Buffer.from(f.data, 'base64')); cur.frames.push({ f: fn, t: f.metadata.timestamp }); }
    try { await cdp.send('Page.screencastFrameAck', { sessionId: f.sessionId }); } catch (e) { /* closed */ }
  });
  async function rec(name, fn) {
    if (ONLY && !ONLY.includes(name)) return;
    const dir = path.join(RAW, name); fs.rmSync(dir, { recursive: true, force: true }); fs.mkdirSync(dir, { recursive: true });
    cur = { dir, frames: [] };
    await cdp.send('Page.startScreencast', { format: 'jpeg', quality: 90, everyNthFrame: 1, maxWidth: 1920, maxHeight: 1080 });
    const t0 = Date.now();
    await fn();
    await cdp.send('Page.stopScreencast');
    fs.writeFileSync(path.join(dir, 'frames.json'), JSON.stringify(cur.frames));
    console.log(name, cur.frames.length, 'frames', ((Date.now() - t0) / 1000).toFixed(1) + 's', (cur.frames.length / ((Date.now() - t0) / 1000)).toFixed(1) + 'fps');
    cur = null;
  }
  const ev = (f, ...a) => page.evaluate(f, ...a);
  const cam = (x, y, z) => ev((x, y, z) => { const c = BZ.scene.cam; c.follow = false; c.tz = null; c.tx = null; c.cx = x; c.cy = y; c.z = z; c.lastUser = 1e9; }, x, y, z);
  const glide = (x, y, z) => ev((x, y, z) => { BZ.scene.cam.lastUser = 1e9; BZ.scene.centerOn(x, y, z); }, x, y, z);
  const mood = (s, t) => ev((s, t) => { BZ.mood.setSeason(s, true); BZ.mood.setTod(t, true); }, s, t);
  const heroAt = (x) => ev((x) => { const h = BZ.scene.hero; h.x = x; h.y = BZ.pathY(x); h.target = null; h.facing = -1; }, x);

  await page.goto(URL, { waitUntil: 'load' }); await sleep(2500);
  await page.addScriptTag({ content: fs.readFileSync(path.join(__dirname, 'autoplay.js'), 'utf8') });
  await ev(() => { const s = BZ.store.get(); s.story = { step: 0, on: false, days: 0 }; s.rotateTipSeen = true; BZ.store.save(); });

  // 1 开卷
  await rec('01-intro', async () => { await sleep(3200); await page.click('#introGo'); await sleep(2600); });
  if (ONLY && !ONLY.includes('01-intro')) { await page.click('#introGo'); await sleep(1500); }
  await ev(() => BZ.story && BZ.story.toggle(false));
  await mood('orig', 'noon');

  // 2 从卷首出发：主角往左走，镜头跟随
  await heroAt(5540); await ev(() => { const c = BZ.scene.cam; c.follow = true; c.z = 1.2; c.lastUser = -1e9; });
  await sleep(900);
  await rec('02-walk', async () => { await page.keyboard.down('ArrowLeft'); await sleep(7600); await page.keyboard.up('ArrowLeft'); await sleep(400); });

  // 3 总体游览：镜头从卷首一路掠到卷尾
  await cam(5600, 172, 1); await sleep(600);
  await rec('03-tour', async () => {
    await ev(() => new Promise((res) => {
      const c = BZ.scene.cam, x0 = BZ.painting.W - 330, x1 = 330, T = 11000, t0 = performance.now();
      const step = (now) => { const u = Math.min(1, (now - t0) / T), e = u * u * (3 - 2 * u); c.follow = false; c.tx = null; c.cx = x0 + (x1 - x0) * e; c.lastUser = 1e9; if (u < 1) requestAnimationFrame(step); else res(); };
      requestAnimationFrame(step);
    }));
    await sleep(300);
  });

  // 4 画中人会动：特写 + 点一下（秋千、竹马、采莲船、扑蝶、杂戏、蹴鞠、追逐）
  const shots = [['point', 5435, 200, 1.65, 108], ['throw', 5147, 255, 1.65, 103], ['fan', 1930, 187, 1.65, 29], ['walk', 1895, 255, 1.65, 28], ['mask', 1230, 250, 1.65, 14], ['peek', 237, 140, 1.65, 0], ['zhui', 410, 215, 1.6, 2]];
  await heroAt(2700);
  for (const [n, x, y, z, kid] of shots) {
    await cam(x - 30, y, z * 0.92); await sleep(400);
    await rec('04-' + n, async () => {
      await glide(x, y, z); await sleep(900);
      await ev((kid) => { if (kid != null) BZ.scene.hop(kid, true); }, kid);
      await sleep(2300);
    });
  }

  // 5 寻得孩子：点一个孩子，收入图鉴
  await cam(5440, 190, 2.0); await sleep(600);
  await rec('05-find', async () => {
    await sleep(700);
    const p = await ev(() => { const k = BZ.ASSETS.kids[108]; const s = BZ.scene.worldToScreen(k.x, k.y + 20); return { x: s.x, y: s.y }; });
    await page.mouse.click(p.x, p.y); await sleep(2900);
  });
  await page.keyboard.press('Escape'); await sleep(400);

  // 6 四季晨昏
  const seasons = [['spring', 'dawn', 5330, 172, 1.35], ['summer', 'dusk', 3560, 172, 1.35], ['autumn', 'noon', 2240, 172, 1.35], ['winter', 'night', 620, 172, 1.35]];
  for (const [s, t, x, y, z] of seasons) {
    await mood(s, t); await cam(x + 60, y, z); await sleep(1500);
    await rec('06-' + s, async () => { await glide(x - 60, y, z * 1.05); await sleep(3200); });
  }
  await mood('orig', 'noon'); await sleep(300);

  // 7 七个小游戏（自动演示），按手卷从右往左的顺序
  for (const id of ['swing', 'fish', 'lotus', 'cricket', 'lion', 'hide', 'jianzi']) {
    if (ONLY && !ONLY.includes('07-' + id)) continue;
    await ev((id) => BZ.games.open(id), id); await sleep(700);
    await page.click('#introStart');
    await page.waitForFunction(() => BZ.games.cur && BZ.games.cur.state === 'play', { timeout: 15000 });
    await sleep(id === 'hide' ? 300 : 1200);
    await rec('07-' + id, async () => {
      if (id === 'hide') {
        for (let r = 0; r < 2; r++) {
          await sleep(1800);
          await ev(() => { const g = BZ.games.cur.game._dbg.g, k = BZ.ASSETS.kids[g.target]; BZ.scene.centerOn(k.x, k.y + 20, 1.7); });
          await sleep(1300);
          const q = await ev(() => { const g = BZ.games.cur.game._dbg.g, k = BZ.ASSETS.kids[g.target]; const s = BZ.scene.worldToScreen(k.x, k.y + 22); return { x: s.x, y: s.y }; });
          await page.mouse.click(q.x, q.y); await sleep(1700);
        }
      } else await sleep(id === 'fish' ? 9000 : id === 'swing' ? 8000 : 6800);
    });
    await ev(() => BZ.games.api.finish({ score: 0, grade: '乙', lines: [''] })); await sleep(900);
    await page.click('#backBtn').catch(() => {}); await sleep(600);
  }

  // 8 收卷：元宵夜 · 烟花 · 长卷
  await ev(() => { const s = BZ.store.get(); s.seals = { swing: true, fish: true, lotus: true, cricket: true, lion: true, hide: true, jianzi: true }; s.story = { step: 7, on: true, days: 0 }; BZ.store.save(); BZ.story.render(); });
  await mood('autumn', 'dusk'); await cam(1250, 172, 1.2); await sleep(800);
  await rec('08-finale', async () => { await ev(() => BZ.story.go()); await sleep(9500); });
  await page.addScriptTag({ url: URL.replace('index.html', 'data/scroll-img.js') });
  await rec('09-image', async () => {
    await page.keyboard.press('Escape'); await sleep(200);
    await ev(() => new Promise((res) => { const im = new Image(); im.onload = () => { BZ.ui.showImage(BZ.story.scrollCanvas(im).toDataURL('image/jpeg', 0.92), 'x.jpg'); res(); }; im.src = BZ.SCROLL_IMG; }));
    await sleep(4200);
  });
  console.log('ERRORS', errors.length ? errors : '(none)');
  await browser.close();
})().catch((e) => { console.error(e); process.exit(1); });
