// 程序绘制的工笔风道具：印章、毽子、风筝、陀螺、鱼、荷花、祥云……
(function () {
  const BZ = window.BZ;
  const TAU = Math.PI * 2;
  const KAI = '"STKaiti","KaiTi","Kaiti SC","楷体","BiauKai","Songti SC","SimSun",serif';
  const INK = 'rgba(40,28,18,0.85)';
  const A = (BZ.art = { KAI, INK });

  A.font = (size, weight = '') => `${weight} ${size}px ${KAI}`;

  // 毛笔感描边：稍粗、半透明、两次
  A.inkStroke = (ctx, w = 1.4, color = INK) => {
    ctx.strokeStyle = color; ctx.lineWidth = w; ctx.lineCap = 'round'; ctx.lineJoin = 'round'; ctx.stroke();
  };

  // ---------------- 印章
  // text: 1~4 个字；4 字时按传统从右列到左列、自上而下排列
  A.seal = (ctx, text, x, y, size, o = {}) => {
    const color = o.color || '#b3261e';
    const bai = o.style === 'bai'; // 白文：红底白字；朱文：白底红字红框
    ctx.save();
    ctx.translate(x, y); ctx.rotate(o.rot || 0);
    ctx.globalAlpha *= o.alpha ?? 0.92;
    const s = size, r = s * 0.08;
    ctx.beginPath(); roundRect(ctx, -s / 2, -s / 2, s, s, r);
    if (bai) { ctx.fillStyle = color; ctx.fill(); }
    else { ctx.lineWidth = s * 0.07; ctx.strokeStyle = color; ctx.stroke(); }
    const chars = [...text];
    ctx.fillStyle = bai ? '#f6e6cc' : color;
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    if (chars.length === 1) {
      ctx.font = A.font(s * 0.66, 'bold'); ctx.fillText(chars[0], 0, s * 0.03);
    } else if (chars.length === 2) {
      ctx.font = A.font(s * 0.4, 'bold');
      ctx.fillText(chars[0], 0, -s * 0.2); ctx.fillText(chars[1], 0, s * 0.23);
    } else {
      ctx.font = A.font(s * 0.36, 'bold');
      const pos = [[s * 0.21, -s * 0.2], [s * 0.21, s * 0.22], [-s * 0.21, -s * 0.2], [-s * 0.21, s * 0.22]];
      chars.slice(0, 4).forEach((c, i) => ctx.fillText(c, pos[i][0], pos[i][1]));
    }
    // 斑驳：随机擦掉些许
    if (o.worn !== false) {
      const rnd = BZ.seeded(text.charCodeAt(0) * 7 + text.length);
      ctx.globalCompositeOperation = 'destination-out';
      for (let i = 0; i < 26; i++) {
        ctx.globalAlpha = 0.25 + rnd() * 0.4;
        ctx.beginPath(); ctx.arc((rnd() - 0.5) * s, (rnd() - 0.5) * s, rnd() * s * 0.035 + 0.5, 0, TAU); ctx.fill();
      }
    }
    ctx.restore();
  };
  A.sealCanvas = (text, size, o = {}) => {
    const c = document.createElement('canvas'); const d = 2;
    c.width = c.height = size * d; const g = c.getContext('2d'); g.scale(d, d);
    A.seal(g, text, size / 2, size / 2, size * 0.9, o); return c;
  };

  function roundRect(ctx, x, y, w, h, r) {
    ctx.moveTo(x + r, y); ctx.arcTo(x + w, y, x + w, y + h, r); ctx.arcTo(x + w, y + h, x, y + h, r);
    ctx.arcTo(x, y + h, x, y, r); ctx.arcTo(x, y, x + w, y, r); ctx.closePath();
  }
  A.roundRect = roundRect;

  // ---------------- 文字
  A.text = (ctx, str, x, y, size, color = '#2a1f15', align = 'center', o = {}) => {
    ctx.save();
    ctx.font = A.font(size, o.weight || ''); ctx.textAlign = align; ctx.textBaseline = o.baseline || 'middle';
    if (o.stroke) { ctx.lineWidth = o.strokeW || size * 0.16; ctx.strokeStyle = o.stroke; ctx.lineJoin = 'round'; ctx.strokeText(str, x, y); }
    ctx.fillStyle = color; ctx.globalAlpha *= o.alpha ?? 1; ctx.fillText(str, x, y); ctx.restore();
  };

  // ---------------- 绢底
  A.silkFill = (ctx, w, h, img, tint = 0) => {
    if (img) {
      const p = ctx.createPattern(img, 'repeat'); ctx.fillStyle = p; ctx.fillRect(0, 0, w, h);
    } else { ctx.fillStyle = '#b8955a'; ctx.fillRect(0, 0, w, h); }
    if (tint) { ctx.fillStyle = `rgba(250,236,205,${tint})`; ctx.fillRect(0, 0, w, h); }
    const g = ctx.createRadialGradient(w / 2, h / 2, Math.min(w, h) * 0.3, w / 2, h / 2, Math.max(w, h) * 0.75);
    g.addColorStop(0, 'rgba(0,0,0,0)'); g.addColorStop(1, 'rgba(60,35,10,0.45)');
    ctx.fillStyle = g; ctx.fillRect(0, 0, w, h);
  };

  // ---------------- 毽子（铜钱底座 + 彩羽）
  A.shuttlecock = (ctx, x, y, ang, s = 1, spin = 0) => {
    ctx.save(); ctx.translate(x, y); ctx.rotate(ang); ctx.scale(s, s);
    const cols = ['#c0392b', '#2e7d5b', '#d9a23a', '#3b6aa0', '#8e3b8e', '#c0392b'];
    for (let i = 0; i < 6; i++) {
      const a = -Math.PI / 2 + (i - 2.5) * 0.17 + Math.sin(spin + i) * 0.03;
      ctx.save(); ctx.rotate(a + Math.PI / 2);
      ctx.beginPath(); ctx.moveTo(0, -4);
      ctx.quadraticCurveTo(-7, -22, -2, -40); ctx.quadraticCurveTo(4, -24, 0, -4);
      ctx.fillStyle = cols[i]; ctx.fill(); A.inkStroke(ctx, 0.8, 'rgba(30,20,10,.6)');
      ctx.beginPath(); ctx.moveTo(0, -4); ctx.lineTo(-1.5, -38); A.inkStroke(ctx, 0.6, 'rgba(255,255,255,.5)');
      ctx.restore();
    }
    // 铜钱
    ctx.beginPath(); ctx.ellipse(0, 2, 8, 4, 0, 0, TAU); ctx.fillStyle = '#a77d2e'; ctx.fill(); A.inkStroke(ctx, 1);
    ctx.fillStyle = '#5a3d12'; ctx.fillRect(-2, 0.5, 4, 3);
    ctx.restore();
  };

  // ---------------- 沙燕风筝
  A.kite = (ctx, x, y, ang, s = 1, flutter = 0) => {
    ctx.save(); ctx.translate(x, y); ctx.rotate(ang); ctx.scale(s, s);
    // 尾巴飘带
    ctx.beginPath(); ctx.moveTo(-6, 26);
    for (let i = 1; i <= 6; i++) ctx.lineTo(-6 - Math.sin(flutter + i * 0.9) * 6 * i * 0.4, 26 + i * 12);
    A.inkStroke(ctx, 2, '#b3261e');
    ctx.beginPath(); ctx.moveTo(6, 26);
    for (let i = 1; i <= 6; i++) ctx.lineTo(6 - Math.sin(flutter + i * 0.9 + 1) * 6 * i * 0.4, 26 + i * 12);
    A.inkStroke(ctx, 2, '#2e5a8a');
    // 翅膀
    ctx.beginPath();
    ctx.moveTo(0, -18); ctx.quadraticCurveTo(-30, -20, -52, -6); ctx.quadraticCurveTo(-40, 4, -12, 4);
    ctx.lineTo(-14, 30); ctx.lineTo(0, 18); ctx.lineTo(14, 30); ctx.lineTo(12, 4);
    ctx.quadraticCurveTo(40, 4, 52, -6); ctx.quadraticCurveTo(30, -20, 0, -18); ctx.closePath();
    ctx.fillStyle = '#f2e6cc'; ctx.fill(); A.inkStroke(ctx, 1.6);
    // 黑色燕纹
    ctx.beginPath(); ctx.moveTo(-6, -14); ctx.quadraticCurveTo(-30, -14, -48, -5); ctx.quadraticCurveTo(-30, -6, -8, -2); ctx.closePath();
    ctx.moveTo(6, -14); ctx.quadraticCurveTo(30, -14, 48, -5); ctx.quadraticCurveTo(30, -6, 8, -2); ctx.closePath();
    ctx.fillStyle = 'rgba(30,22,16,.88)'; ctx.fill();
    // 红色蝙蝠/如意纹
    ctx.beginPath(); ctx.arc(-24, -2, 5, 0, TAU); ctx.arc(24, -2, 5, 0, TAU); ctx.fillStyle = '#b3261e'; ctx.fill();
    // 头
    ctx.beginPath(); ctx.ellipse(0, -20, 8, 9, 0, 0, TAU); ctx.fillStyle = '#2a1f15'; ctx.fill();
    ctx.beginPath(); ctx.arc(-3, -21, 2, 0, TAU); ctx.arc(3, -21, 2, 0, TAU); ctx.fillStyle = '#f2e6cc'; ctx.fill();
    // 身
    ctx.beginPath(); ctx.moveTo(-9, -10); ctx.lineTo(9, -10); ctx.lineTo(6, 16); ctx.lineTo(-6, 16); ctx.closePath();
    ctx.fillStyle = '#d9a23a'; ctx.fill(); A.inkStroke(ctx, 1.1);
    ctx.fillStyle = '#b3261e'; A.text(ctx, '福', 0, 3, 11, '#b3261e');
    ctx.restore();
  };

  // ---------------- 陀螺（斜俯视）
  A.top = (ctx, x, y, r, phase, tilt = 0, tiltDir = 0, blur = 0) => {
    ctx.save(); ctx.translate(x, y);
    // 影子
    ctx.beginPath(); ctx.ellipse(r * 0.15, r * 0.95, r * 0.9, r * 0.3, 0, 0, TAU); ctx.fillStyle = 'rgba(40,25,10,.28)'; ctx.fill();
    ctx.rotate(Math.sin(tiltDir) * tilt);
    // 锥体
    ctx.beginPath(); ctx.moveTo(-r, -r * 0.2); ctx.quadraticCurveTo(-r * 0.7, r * 0.6, 0, r * 0.95); ctx.quadraticCurveTo(r * 0.7, r * 0.6, r, -r * 0.2); ctx.closePath();
    const g = ctx.createLinearGradient(-r, 0, r, 0); g.addColorStop(0, '#6b4520'); g.addColorStop(0.5, '#c08a4a'); g.addColorStop(1, '#5a3a18');
    ctx.fillStyle = g; ctx.fill(); A.inkStroke(ctx, 1.4);
    // 旋转条纹
    const stripes = ['#b3261e', '#2e7d5b', '#d9a23a', '#2e5a8a'];
    for (let i = 0; i < 6; i++) {
      const a = phase + i * (TAU / 6); const sx = Math.sin(a), cz = Math.cos(a);
      if (cz < -0.1) continue;
      ctx.beginPath(); ctx.moveTo(sx * r * 0.98, -r * 0.18); ctx.quadraticCurveTo(sx * r * 0.62, r * 0.4, 0, r * 0.92);
      ctx.strokeStyle = stripes[i % 4]; ctx.globalAlpha = 0.4 + 0.6 * cz * (1 - blur * 0.7); ctx.lineWidth = r * 0.12; ctx.stroke();
    }
    ctx.globalAlpha = 1;
    // 顶面
    ctx.beginPath(); ctx.ellipse(0, -r * 0.2, r, r * 0.34, 0, 0, TAU);
    ctx.fillStyle = '#d6a868'; ctx.fill(); A.inkStroke(ctx, 1.3);
    for (let i = 0; i < 3; i++) {
      ctx.beginPath(); ctx.ellipse(0, -r * 0.2, r * (0.8 - i * 0.25), r * 0.34 * (0.8 - i * 0.25), 0, 0, TAU);
      ctx.strokeStyle = i % 2 ? '#2e7d5b' : '#b3261e'; ctx.lineWidth = r * 0.06; ctx.globalAlpha = 0.8; ctx.stroke();
    }
    ctx.globalAlpha = 1;
    if (blur > 0.2) { // 转速快时的残影
      ctx.beginPath(); ctx.ellipse(0, -r * 0.2, r * 1.08, r * 0.38, 0, phase, phase + 1.2);
      ctx.strokeStyle = `rgba(255,245,220,${0.5 * blur})`; ctx.lineWidth = 2; ctx.stroke();
    }
    ctx.restore();
  };

  // ---------------- 鱼
  const FISH = {
    ji: { body: '#7d7660', belly: '#c9c0a0', fin: '#5d5844', name: '鲫鱼' },
    li: { body: '#c0592b', belly: '#e9b07a', fin: '#a23a1c', name: '鲤鱼' },
    jin: { body: '#e07a2a', belly: '#f5c27a', fin: '#d04a1a', name: '金鱼', fancy: true },
    gui: { body: '#4a5a3a', belly: '#8a9a6a', fin: '#3a4a2a', name: '鳜鱼' },
    gold: { body: '#e8b830', belly: '#fff0a0', fin: '#d08a10', name: '金色锦鲤' },
  };
  A.FISH = FISH;
  A.fish = (ctx, type, x, y, len, ang, phase = 0) => {
    const f = FISH[type] || FISH.ji;
    ctx.save(); ctx.translate(x, y); ctx.rotate(ang);
    const ba = ctx.globalAlpha;
    const L = len, H = len * 0.28, sw = Math.sin(phase) * 0.25;
    // 尾
    ctx.save(); ctx.translate(-L * 0.42, 0); ctx.rotate(sw);
    ctx.beginPath(); ctx.moveTo(0, 0);
    if (f.fancy) { ctx.bezierCurveTo(-L * 0.3, -H * 1.6, -L * 0.5, -H * 0.4, -L * 0.42, 0); ctx.bezierCurveTo(-L * 0.5, H * 0.4, -L * 0.3, H * 1.6, 0, 0); }
    else { ctx.lineTo(-L * 0.22, -H * 0.75); ctx.quadraticCurveTo(-L * 0.16, 0, -L * 0.22, H * 0.75); }
    ctx.closePath(); ctx.fillStyle = f.fin; ctx.globalAlpha = ba * 0.85; ctx.fill(); ctx.globalAlpha = ba; A.inkStroke(ctx, 1);
    ctx.restore();
    // 身
    ctx.beginPath(); ctx.moveTo(L * 0.5, 0);
    ctx.bezierCurveTo(L * 0.35, -H, -L * 0.25, -H * 0.95, -L * 0.45, 0);
    ctx.bezierCurveTo(-L * 0.25, H * 0.95, L * 0.35, H, L * 0.5, 0); ctx.closePath();
    const g = ctx.createLinearGradient(0, -H, 0, H); g.addColorStop(0, f.body); g.addColorStop(0.75, f.belly);
    ctx.fillStyle = g; ctx.fill(); A.inkStroke(ctx, 1.2);
    // 鳞
    ctx.globalAlpha = ba * 0.35;
    for (let i = 0; i < 5; i++) for (let j = -1; j <= 1; j++) {
      ctx.beginPath(); ctx.arc(L * 0.2 - i * L * 0.12, j * H * 0.35, H * 0.22, -1.2, 1.2); A.inkStroke(ctx, 0.7);
    }
    ctx.globalAlpha = ba;
    // 背鳍
    ctx.beginPath(); ctx.moveTo(L * 0.15, -H * 0.85); ctx.quadraticCurveTo(-L * 0.05, -H * 1.5, -L * 0.22, -H * 0.75);
    ctx.fillStyle = f.fin; ctx.globalAlpha = ba * 0.8; ctx.fill(); ctx.globalAlpha = ba; A.inkStroke(ctx, 0.9);
    // 眼
    ctx.beginPath(); ctx.arc(L * 0.34, -H * 0.18, H * 0.13, 0, TAU); ctx.fillStyle = '#fff6e0'; ctx.fill();
    ctx.beginPath(); ctx.arc(L * 0.35, -H * 0.18, H * 0.07, 0, TAU); ctx.fillStyle = '#1a120a'; ctx.fill();
    if (type === 'li' || type === 'gold') { // 鲤须
      ctx.beginPath(); ctx.moveTo(L * 0.47, H * 0.08); ctx.quadraticCurveTo(L * 0.55, H * 0.4, L * 0.5, H * 0.6); A.inkStroke(ctx, 0.8);
    }
    ctx.restore();
  };
  A.turtle = (ctx, x, y, s, ang, phase = 0) => {
    ctx.save(); ctx.translate(x, y); ctx.rotate(ang); ctx.scale(s, s);
    const leg = Math.sin(phase) * 0.4;
    [[12, -10, -0.6 + leg], [12, 10, 0.6 - leg], [-12, -10, -2.4 - leg], [-12, 10, 2.4 + leg]].forEach(([lx, ly, a]) => {
      ctx.save(); ctx.translate(lx, ly); ctx.rotate(a); ctx.beginPath(); ctx.ellipse(6, 0, 7, 3.5, 0, 0, TAU); ctx.fillStyle = '#6a7a4a'; ctx.fill(); A.inkStroke(ctx, 0.9); ctx.restore();
    });
    ctx.beginPath(); ctx.ellipse(22, 0, 7, 5, 0, 0, TAU); ctx.fillStyle = '#7a8a5a'; ctx.fill(); A.inkStroke(ctx, 1);
    ctx.beginPath(); ctx.ellipse(0, 0, 18, 14, 0, 0, TAU); ctx.fillStyle = '#4a5a32'; ctx.fill(); A.inkStroke(ctx, 1.3);
    ctx.beginPath(); for (let i = 0; i < 6; i++) { const a = i * TAU / 6; ctx.lineTo(Math.cos(a) * 8, Math.sin(a) * 6); } ctx.closePath(); A.inkStroke(ctx, 0.9);
    ctx.restore();
  };

  // ---------------- 荷叶 / 荷花 / 莲蓬
  A.lotusLeaf = (ctx, x, y, r, squash = 0.42, rot = 0, tone = 0) => {
    ctx.save(); ctx.translate(x, y); ctx.scale(1, squash); ctx.rotate(rot);
    const ba = ctx.globalAlpha;
    ctx.beginPath(); ctx.arc(0, 0, r, 0.18, TAU - 0.05); ctx.lineTo(0, 0); ctx.closePath();
    const g = ctx.createRadialGradient(0, 0, r * 0.1, 0, 0, r);
    g.addColorStop(0, tone ? '#6d7a4a' : '#56693d'); g.addColorStop(1, tone ? '#46552e' : '#3a4a2a');
    ctx.fillStyle = g; ctx.globalAlpha = ba * 0.92; ctx.fill(); ctx.globalAlpha = ba;
    A.inkStroke(ctx, 1.4 / Math.max(0.5, squash) * 0.6, 'rgba(25,30,15,.8)');
    ctx.globalAlpha = ba * 0.45;
    for (let i = 0; i < 9; i++) { const a = 0.4 + i * 0.66; ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(Math.cos(a) * r * 0.92, Math.sin(a) * r * 0.92); A.inkStroke(ctx, 1, '#a8b07a'); }
    ctx.restore();
  };
  A.lotusFlower = (ctx, x, y, s, open = 1, sway = 0) => {
    ctx.save(); ctx.translate(x, y); ctx.rotate(sway); ctx.scale(s, s);
    const petals = [[-0.9, 0.85], [0.9, 0.85], [-0.45, 1], [0.45, 1], [0, 1.1]];
    petals.forEach(([a, l], i) => {
      ctx.save(); ctx.rotate(a * (0.4 + open * 0.6));
      ctx.beginPath(); ctx.moveTo(0, 0); ctx.bezierCurveTo(-9 * l, -10 * l, -7 * l, -24 * l, 0, -30 * l); ctx.bezierCurveTo(7 * l, -24 * l, 9 * l, -10 * l, 0, 0);
      const g = ctx.createLinearGradient(0, 0, 0, -30 * l); g.addColorStop(0, '#f6e8df'); g.addColorStop(1, i === 4 ? '#e58aa0' : '#ec9fb0');
      ctx.fillStyle = g; ctx.fill(); A.inkStroke(ctx, 0.9, 'rgba(140,60,70,.7)');
      ctx.restore();
    });
    ctx.restore();
  };
  A.seedPod = (ctx, x, y, s, rot = 0) => {
    ctx.save(); ctx.translate(x, y); ctx.rotate(rot); ctx.scale(s, s);
    ctx.beginPath(); ctx.moveTo(-14, -6); ctx.quadraticCurveTo(0, -12, 14, -6); ctx.quadraticCurveTo(10, 10, 0, 12); ctx.quadraticCurveTo(-10, 10, -14, -6); ctx.closePath();
    const g = ctx.createLinearGradient(0, -12, 0, 12); g.addColorStop(0, '#a8b45a'); g.addColorStop(1, '#6d7a34');
    ctx.fillStyle = g; ctx.fill(); A.inkStroke(ctx, 1.1);
    ctx.beginPath(); ctx.ellipse(0, -7, 13, 4, 0, 0, TAU); ctx.fillStyle = '#c3c86e'; ctx.fill(); A.inkStroke(ctx, 0.9);
    ctx.fillStyle = '#4a5220';
    [[-7, -7], [-2, -8], [3, -8], [8, -7], [-4, -5.5], [1, -5.5], [6, -5.5]].forEach(([px, py]) => { ctx.beginPath(); ctx.arc(px, py, 1.2, 0, TAU); ctx.fill(); });
    ctx.restore();
  };

  // ---------------- 祥云 / 铜钱 / 涟漪 / 蝴蝶 / 燕子 / 水鸟
  A.cloud = (ctx, x, y, s, alpha = 1) => {
    ctx.save(); ctx.translate(x, y); ctx.scale(s, s); ctx.globalAlpha *= alpha;
    ctx.beginPath();
    ctx.moveTo(-40, 8); ctx.bezierCurveTo(-46, -8, -28, -18, -18, -8); ctx.bezierCurveTo(-14, -26, 12, -26, 14, -8);
    ctx.bezierCurveTo(26, -18, 46, -6, 38, 8); ctx.closePath();
    ctx.fillStyle = 'rgba(250,243,228,.85)'; ctx.fill(); A.inkStroke(ctx, 1.4, 'rgba(60,90,120,.75)');
    ctx.beginPath(); ctx.arc(-18, -2, 6, Math.PI, TAU * 0.95); ctx.moveTo(10, -6); ctx.arc(4, -6, 6, 0, Math.PI * 1.4); A.inkStroke(ctx, 1.1, 'rgba(60,90,120,.6)');
    ctx.restore();
  };
  A.coin = (ctx, x, y, r, spin = 0, glyph = '福') => {
    ctx.save(); ctx.translate(x, y); ctx.scale(Math.max(0.15, Math.abs(Math.cos(spin))), 1);
    ctx.beginPath(); ctx.arc(0, 0, r, 0, TAU); ctx.fillStyle = '#b3261e'; ctx.fill();
    ctx.lineWidth = r * 0.12; ctx.strokeStyle = '#e9c46a'; ctx.stroke();
    ctx.restore();
    if (Math.abs(Math.cos(spin)) > 0.45) A.text(ctx, glyph, x, y + 1, r * 1.15, '#f6dcb0');
  };
  A.ripple = (ctx, x, y, r, alpha, squash = 0.36) => {
    ctx.save(); ctx.globalAlpha *= alpha;
    for (let i = 0; i < 3; i++) {
      const rr = r - i * 7; if (rr <= 0) continue;
      ctx.beginPath(); ctx.ellipse(x, y, rr, rr * squash, 0, 0, TAU);
      ctx.strokeStyle = 'rgba(60,70,60,.7)'; ctx.lineWidth = 1.2; ctx.stroke();
      ctx.beginPath(); ctx.ellipse(x, y + 1.2, rr, rr * squash, 0, 0.2, Math.PI - 0.2);
      ctx.strokeStyle = 'rgba(255,248,225,.55)'; ctx.lineWidth = 1; ctx.stroke();
    }
    ctx.restore();
  };
  A.butterfly = (ctx, x, y, s, flap, color = '#e9c46a', rot = 0) => {
    ctx.save(); ctx.translate(x, y); ctx.rotate(rot); ctx.scale(s, s);
    const w = 0.25 + Math.abs(Math.sin(flap)) * 0.75;
    [-1, 1].forEach((d) => {
      ctx.save(); ctx.scale(d * w, 1);
      ctx.beginPath(); ctx.moveTo(0, 0); ctx.bezierCurveTo(6, -12, 16, -10, 13, -1); ctx.bezierCurveTo(14, 6, 6, 9, 0, 2); ctx.closePath();
      ctx.fillStyle = color; ctx.fill(); A.inkStroke(ctx, 0.7);
      ctx.beginPath(); ctx.arc(9, -5, 2, 0, TAU); ctx.fillStyle = 'rgba(40,25,15,.75)'; ctx.fill();
      ctx.restore();
    });
    ctx.beginPath(); ctx.moveTo(0, -4); ctx.lineTo(0, 6); A.inkStroke(ctx, 1.5, '#2a1f15');
    ctx.restore();
  };
  A.dragonfly = (ctx, x, y, s, t, rot = 0) => {
    ctx.save(); ctx.translate(x, y); ctx.rotate(rot); ctx.scale(s, s);
    const f = Math.sin(t * 60) * 0.3;
    ctx.globalAlpha *= 0.75;
    [[-1, -0.3 + f], [-1, 0.3 - f], [1, -0.3 - f], [1, 0.3 + f]].forEach(([d, a]) => {
      ctx.save(); ctx.rotate(a + (d > 0 ? Math.PI : 0)); ctx.beginPath(); ctx.ellipse(-9, 0, 9, 2.6, 0, 0, TAU);
      ctx.fillStyle = 'rgba(230,240,245,.7)'; ctx.fill(); A.inkStroke(ctx, 0.5); ctx.restore();
    });
    ctx.globalAlpha = 1;
    ctx.beginPath(); ctx.moveTo(-4, 0); ctx.lineTo(16, 0); A.inkStroke(ctx, 2, '#8a2a1a');
    ctx.beginPath(); ctx.arc(-5, 0, 2.5, 0, TAU); ctx.fillStyle = '#5a1a10'; ctx.fill();
    ctx.restore();
  };
  A.swallow = (ctx, x, y, s, flap, rot = 0) => {
    ctx.save(); ctx.translate(x, y); ctx.rotate(rot); ctx.scale(s, s);
    const w = Math.sin(flap) * 9;
    ctx.beginPath(); ctx.moveTo(-14, 0); ctx.quadraticCurveTo(-4, -2 - w, 0, -1); ctx.quadraticCurveTo(4, -2 - w, 14, 0);
    ctx.moveTo(0, -1); ctx.lineTo(0, 6); ctx.moveTo(0, 5); ctx.lineTo(-3, 11); ctx.moveTo(0, 5); ctx.lineTo(3, 11);
    A.inkStroke(ctx, 2.6, 'rgba(25,20,15,.9)');
    ctx.restore();
  };
  A.egret = (ctx, x, y, s, flap, dir = -1) => {
    ctx.save(); ctx.translate(x, y); ctx.scale(s * dir, s);
    const w = Math.sin(flap);
    ctx.beginPath(); ctx.moveTo(-6, 0); ctx.quadraticCurveTo(-20, -18 * w - 4, -42, -10 * w - 6); ctx.quadraticCurveTo(-24, -2, -4, 4); ctx.closePath();
    ctx.fillStyle = '#f4efe2'; ctx.fill(); A.inkStroke(ctx, 1);
    ctx.beginPath(); ctx.ellipse(0, 2, 16, 6, -0.1, 0, TAU); ctx.fillStyle = '#f7f3e8'; ctx.fill(); A.inkStroke(ctx, 1.1);
    ctx.beginPath(); ctx.moveTo(14, 0); ctx.quadraticCurveTo(24, -8, 22, -14); A.inkStroke(ctx, 3, '#f4efe2'); ctx.beginPath(); ctx.moveTo(14, 0); ctx.quadraticCurveTo(24, -8, 22, -14); A.inkStroke(ctx, 0.8);
    ctx.beginPath(); ctx.moveTo(22, -14); ctx.lineTo(34, -12); A.inkStroke(ctx, 1.6, '#c9a030');
    ctx.beginPath(); ctx.moveTo(-14, 6); ctx.lineTo(-30, 10); ctx.moveTo(-14, 6); ctx.lineTo(-30, 13); A.inkStroke(ctx, 1, '#2a1f15');
    ctx.restore();
  };
  A.sparkle = (ctx, x, y, r, a, color = '#ffe7a8') => {
    ctx.save(); ctx.translate(x, y); ctx.globalAlpha *= a; ctx.fillStyle = color;
    ctx.beginPath(); ctx.moveTo(0, -r); ctx.quadraticCurveTo(0, 0, r, 0); ctx.quadraticCurveTo(0, 0, 0, r); ctx.quadraticCurveTo(0, 0, -r, 0); ctx.quadraticCurveTo(0, 0, 0, -r); ctx.fill();
    ctx.restore();
  };
  A.petal = (ctx, x, y, s, rot, color = '#eaa2b2') => {
    ctx.save(); ctx.translate(x, y); ctx.rotate(rot); ctx.scale(s, s);
    ctx.beginPath(); ctx.ellipse(0, 0, 5, 2.4, 0, 0, TAU); ctx.fillStyle = color; ctx.fill(); ctx.restore();
  };

  // 对话气泡
  A.bubble = (ctx, x, y, str, size = 15, alpha = 1) => {
    ctx.save(); ctx.globalAlpha *= alpha;
    ctx.font = A.font(size);
    const w = ctx.measureText(str).width + size * 1.2, h = size * 1.8;
    const bx = x - w / 2, by = y - h - 10;
    ctx.beginPath(); roundRect(ctx, bx, by, w, h, h / 2);
    ctx.moveTo(x - 6, by + h); ctx.lineTo(x, by + h + 9); ctx.lineTo(x + 6, by + h);
    ctx.fillStyle = 'rgba(252,244,226,.96)'; ctx.fill(); A.inkStroke(ctx, 1.2, 'rgba(90,60,30,.8)');
    ctx.fillStyle = '#2a1f15'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText(str, x, by + h / 2 + 1);
    ctx.restore();
  };

  // ---------------- 红衣童子（画中抠出）任意姿势：腿绕胯摆动、上身起伏
  // x,y 为脚底位置，h 为身高（像素）
  // ---------------- 主角：lovart 分件立绘骨骼（头、躯干、两臂、两腿）
  let rigParts = null;
  function rig() {
    const R = window.BAIZI_HERO_RIG;
    if (!R || !BZ.images.heroRig) return null;
    if (!rigParts) { rigParts = {}; R.parts.forEach((p) => { rigParts[p.n] = p; }); }
    return rigParts;
  }
  // 角度约定（面朝右时）：负值 = 向前摆
  function rigAngles(o) {
    const legF = o.legR || 0, legB = o.legL || 0;
    return {
      legF, legB,
      armF: o.arm != null ? o.arm : legB * 0.9,
      armB: o.armB != null ? o.armB : legF * 0.9,
      tilt: (o.tilt || 0) - (o.lift || 0) * 0.1,
      head: o.head || 0,
    };
  }
  A.heroRig = (ctx, x, y, h, o = {}) => {
    const P = rig(); if (!P) return false;
    const img = BZ.images.heroRig, a = rigAngles(o);
    ctx.save(); ctx.translate(x, y);
    if (o.shadow !== false) { ctx.beginPath(); ctx.ellipse(0, 1, h * 0.2, h * 0.045, 0, 0, Math.PI * 2); ctx.fillStyle = 'rgba(40,25,10,.25)'; ctx.fill(); }
    ctx.scale((o.facing || 1) * h, h);
    ctx.rotate(o.lean || 0);
    const bob = ((o.bob || 0) - (o.lift || 0) * 2) / h;
    const part = (n, ang, dy = 0) => {
      const p = P[n]; ctx.save(); ctx.translate(p.px, p.py + dy); if (ang) ctx.rotate(ang);
      ctx.drawImage(img, p.sx, p.sy, p.w, p.h, p.x - p.px, p.y - p.py, p.pw, p.ph); ctx.restore();
    };
    const hip = P.torso;
    const upper = (fn) => { ctx.save(); ctx.translate(hip.px, hip.py + bob); ctx.rotate(a.tilt); ctx.translate(-hip.px, -hip.py); fn(); ctx.restore(); };
    upper(() => part('arm-back', a.armB));
    part('leg-back', a.legB);
    part('leg-front', a.legF);
    upper(() => { part('torso', 0); part('head', a.head); part('arm-front', a.armF); });
    ctx.restore();
    return true;
  };
  // 前手（握线、执鞭的手）在屏幕上的位置
  A.heroHand = (x, y, h, o = {}) => {
    const P = rig(); if (!P) return { x: x + 30 * (o.facing || 1), y: y - h * 0.55 };
    const p = P['arm-front'], a = rigAngles(o), f = o.facing || 1;
    const len = (p.y + p.ph - p.py) * 0.92;
    const ang = a.armF + a.tilt;
    const hx = p.px - Math.sin(ang) * len, hy = p.py + Math.cos(ang) * len + ((o.bob || 0) - (o.lift || 0) * 2) / h;
    return { x: x + hx * h * f, y: y + hy * h };
  };

  A.heroPose = (ctx, x, y, h, o = {}) => {
    if (A.heroRig(ctx, x, y, h, o)) return;
    const sp = BZ.ASSETS.sprites.hero, img = BZ.images.hero; if (!img) return;
    const ppw = img.width / sp.w;
    const k = h / (sp.footY - sp.y + 4);
    const fx0 = sp.footX - sp.x, fy0 = sp.footY - sp.y, hip = sp.hipY - sp.y, split = sp.splitX - sp.x;
    ctx.save(); ctx.translate(x, y); ctx.scale(k * (o.facing || 1), k);
    if (o.shadow !== false) { ctx.beginPath(); ctx.ellipse(0, 1, 22, 5, 0, 0, Math.PI * 2); ctx.fillStyle = 'rgba(40,25,10,.25)'; ctx.fill(); }
    ctx.rotate(o.lean || 0);
    const piece = (sx, sy, w, hh, ang, px, py) => {
      ctx.save(); ctx.translate(px - fx0, py - fy0); ctx.rotate(ang);
      ctx.drawImage(img, sx * ppw, sy * ppw, w * ppw, hh * ppw, sx - px, sy - py, w, hh); ctx.restore();
    };
    const lift = o.lift || 0; // 抬右腿（踢）时身体略后仰
    piece(0, hip, split, sp.h - hip, o.legL || 0, split - 4, hip);
    piece(split, hip, sp.w - split, sp.h - hip, o.legR || 0, split + 4, hip);
    ctx.save(); ctx.translate(0, (o.bob || 0) - lift * 3); ctx.rotate(-lift * 0.08);
    ctx.drawImage(img, 0, 0, sp.w * ppw, (hip + 3) * ppw, -fx0, -fy0, sp.w, hip + 3);
    ctx.restore();
    ctx.restore();
  };

  // ---------------- 画中孩子缩略图（取自图集，可羽化成「贴纸」）
  const thumbCache = new Map();
  // 抠图孩子（透明背景）：返回 canvas，以及头部在其中的位置
  const cutCache = new Map();
  A.kidCut = (id) => {
    if (cutCache.has(id)) return cutCache.get(id);
    const kc = BZ.ASSETS.kidCut, img = BZ.images.kidSpr;
    if (!kc || !img) return null;
    const c = document.createElement('canvas'); c.width = kc.cw; c.height = kc.ch;
    const col = id % kc.cols, row = Math.floor(id / kc.cols);
    c.getContext('2d').drawImage(img, col * kc.cw, row * kc.ch, kc.cw, kc.ch, 0, 0, kc.cw, kc.ch);
    const foot = kc.foot && kc.foot[id] != null ? kc.foot[id] : kc.box[3]; // 脚底离格子顶的距离
    const v = { c, w: kc.box[2], h: kc.box[3], headX: -kc.box[0], headY: -kc.box[1], foot };
    cutCache.set(id, v); return v;
  };
  // 在 (x, footY) 处画一个抠图孩子，高 h（世界/屏幕单位），可做动作
  A.drawKidCut = (ctx, id, x, footY, h, o = {}) => {
    const v = A.kidCut(id); if (!v) return false;
    const s = h / v.h, w = v.w * s, drop = (v.h - v.foot) * s; // 格子底部的留白：往下挪，让脚落在 footY
    ctx.save(); ctx.translate(x + (o.dx || 0), footY + (o.dy || 0) + drop);
    if (o.rot) ctx.rotate(o.rot);
    ctx.scale((o.flip ? -1 : 1) * (o.sx || 1), o.sy || 1);
    if (o.alpha != null) ctx.globalAlpha *= o.alpha;
    if (o.shadow !== false) { ctx.beginPath(); ctx.ellipse(0, -2 - drop, w * 0.3, h * 0.035, 0, 0, Math.PI * 2); ctx.fillStyle = 'rgba(50,30,10,.22)'; ctx.fill(); }
    ctx.drawImage(v.c, -w / 2, -h, w, h);
    if (o.head) { // 点头 / 摇头
      const hx = -w / 2 + v.headX * s, hy = -h + v.headY * s;
      ctx.translate(hx, hy + 12 * s); ctx.rotate(o.head);
      ctx.beginPath(); ctx.arc(0, -13 * s, 16 * s, 0, Math.PI * 2); ctx.clip();
      ctx.drawImage(v.c, -w / 2 - hx, -h - hy - 12 * s, w, h);
    }
    ctx.restore(); return true;
  };

  A.kidCanvas = (id, feather = true) => {
    const key = id + (feather ? 'f' : '');
    if (thumbCache.has(key)) return thumbCache.get(key);
    const at = BZ.ASSETS.atlas, img = BZ.images.atlas;
    const c = document.createElement('canvas'); c.width = at.cw; c.height = at.ch;
    const g = c.getContext('2d');
    if (img) {
      const col = id % at.cols, row = Math.floor(id / at.cols);
      g.drawImage(img, col * at.cw, row * at.ch, at.cw, at.ch, 0, 0, at.cw, at.ch);
      if (feather) {
        g.globalCompositeOperation = 'destination-in';
        const gr = g.createRadialGradient(at.cw / 2, at.ch * 0.42, at.cw * 0.18, at.cw / 2, at.ch * 0.46, at.cw * 0.62);
        gr.addColorStop(0, 'rgba(0,0,0,1)'); gr.addColorStop(0.7, 'rgba(0,0,0,.9)'); gr.addColorStop(1, 'rgba(0,0,0,0)');
        g.fillStyle = gr; g.fillRect(0, 0, at.cw, at.ch);
      }
    }
    thumbCache.set(key, c);
    return c;
  };
  // 把缩略图画到一个 <canvas> 元素上
  A.paintKidInto = (canvas, id) => {
    const g = canvas.getContext('2d'); const at = BZ.ASSETS.atlas;
    canvas.width = at.cw; canvas.height = at.ch;
    g.drawImage(A.kidCanvas(id, false), 0, 0);
  };
})();
