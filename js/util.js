// 通用工具：数学、缓动、随机、存档、图片加载
(function () {
  const BZ = (window.BZ = window.BZ || {});

  BZ.clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
  BZ.lerp = (a, b, t) => a + (b - a) * t;
  BZ.smooth = (t) => t * t * (3 - 2 * t);
  BZ.easeOut = (t) => 1 - Math.pow(1 - t, 3);
  BZ.easeInOut = (t) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);
  BZ.easeOutBack = (t) => { const c = 1.70158; return 1 + (c + 1) * Math.pow(t - 1, 3) + c * Math.pow(t - 1, 2); };
  BZ.dist = (ax, ay, bx, by) => Math.hypot(ax - bx, ay - by);
  BZ.rand = (a, b) => a + Math.random() * (b - a);
  BZ.randi = (a, b) => Math.floor(a + Math.random() * (b - a + 1));
  BZ.pick = (arr) => arr[Math.floor(Math.random() * arr.length)];
  BZ.shuffle = (arr) => { for (let i = arr.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [arr[i], arr[j]] = [arr[j], arr[i]]; } return arr; };
  // 可复现的伪随机
  BZ.seeded = (seed) => () => { seed |= 0; seed = (seed + 0x6d2b79f5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };

  const CN_NUM = '〇一二三四五六七八九';
  BZ.cnNum = (n) => {
    n = Math.floor(n);
    if (n < 10) return CN_NUM[n];
    if (n < 20) return '十' + (n % 10 ? CN_NUM[n % 10] : '');
    if (n < 100) return CN_NUM[Math.floor(n / 10)] + '十' + (n % 10 ? CN_NUM[n % 10] : '');
    return String(n);
  };

  // ---------------- 存档（本机浏览器）
  const KEY = 'baizi-changchun-v1'; // 底本换成《长春百子图》后孩子编号全变了，换新存档
  const blank = () => ({ found: [], seals: {}, best: {}, plays: {}, sound: true, heroX: null, seenIntro: false });
  let state = blank();
  try { const raw = localStorage.getItem(KEY); if (raw) state = Object.assign(blank(), JSON.parse(raw)); } catch (e) { /* 无痕模式等 */ }
  let saveTimer = 0;
  BZ.store = {
    get: () => state,
    save() {
      clearTimeout(saveTimer);
      saveTimer = setTimeout(() => { try { localStorage.setItem(KEY, JSON.stringify(state)); } catch (e) { /* ignore */ } }, 120);
    },
    reset() { state = blank(); state.seenIntro = true; try { localStorage.setItem(KEY, JSON.stringify(state)); } catch (e) { /* ignore */ } },
  };

  // ---------------- 图片
  BZ.loadImage = (src) => new Promise((resolve, reject) => {
    const img = new Image();
    img.decoding = 'async';
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error('图片加载失败：' + src));
    img.src = src;
  });

  // 让画布按设备像素比清晰绘制，返回 CSS 尺寸
  BZ.fitCanvas = (canvas) => {
    const dpr = Math.min(window.devicePixelRatio || 1, 2.5);
    const w = canvas.clientWidth, h = canvas.clientHeight;
    const W = Math.max(1, Math.round(w * dpr)), H = Math.max(1, Math.round(h * dpr));
    if (canvas.width !== W || canvas.height !== H) { canvas.width = W; canvas.height = H; }
    return { w, h, dpr };
  };

  BZ.fmtTime = (s) => { s = Math.max(0, Math.ceil(s)); return s >= 60 ? Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0') : String(s); };
})();
