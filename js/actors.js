/* 画中“分件角色”：从原画裁出、按关节拆开的孩子（lovart 分件），在画卷里做真正的肢体动画。
 * 每个角色：一张“去掉人物、只覆盖人物周围”的羽化底图 under.png + 若干透明分件（与裁切同尺寸、同坐标）。
 * 裁切是 4 倍分辨率：裁切像素 / 4 + rect 原点 = 世界坐标。
 */
(function () {
  'use strict';
  const BZ = window.BZ;
  // 两套底本：旧版冷枚《百子图》用 v3 分件（下面手写的 OLD_DEFS）；
  // 新版《长春百子图》用 v4 分件，关节数据由 tools/build_actors.py 从 rig.json 生成到 data/actors-npm.js
  const NPM = !!(window.BAIZI_ASSETS && window.BAIZI_ASSETS.source === 'npm');
  const DIR = NPM ? 'assets/lovart/v4/' : 'assets/lovart/v3/';
  const K = 4; // 裁切倍率

  // rect: 世界坐标裁切框；kid: 对应 BAIZI_ASSETS.kids 中的编号（由本模块接管，不再走普通抠图）
  const OLD_DEFS = {
    lion: {
      kid: null, rect: [66, 112, 268, 218], foot: [418, 689], bbox: [121, 163, 902, 799],
      order: ['leg-back-a', 'leg-back-b', 'leg-front-a', 'leg-front-b', 'body', 'head'],
      pivot: { 'leg-back-a': [182, 424], 'leg-back-b': [276, 443], 'leg-front-a': [503, 568], 'leg-front-b': [590, 627], body: [390, 462], head: [572, 428] },
      parent: { 'leg-back-a': 'body', 'leg-back-b': 'body', 'leg-front-a': 'body', 'leg-front-b': 'body', head: 'body' },
      line: [],
    },
    zhuma: {
      kid: 4, rect: [200, 312, 175, 152], foot: [382, 543], bbox: [14, 40, 593, 576],
      order: ['arm-back', 'leg-back', 'horse', 'leg-front', 'body', 'arm-front'],
      pivot: { 'arm-back': [290, 154], 'leg-back': [391, 393], horse: [497, 135], 'leg-front': [296, 392], body: [320, 284], 'arm-front': [411, 137] },
      parent: { horse: 'arm-front' },
      line: ['驾！驾！竹马跑得快！', '我的马儿不吃草～', '让一让，竹马来啦！'],
    },
    dawa: {
      kid: 2, rect: [312, 172, 108, 142], foot: [298, 548], bbox: [97, 49, 381, 567],
      order: ['body', 'arm-left', 'arm-right', 'head'],
      pivot: { body: [275, 385], 'arm-left': [165, 241], 'arm-right': [286, 231], head: [206, 251] },
      parent: {},
      line: ['大头和尚戏柳翠喽～', '嘿嘿，看我这大脑袋！', '点点头，摇摇头～'],
    },
    gong: {
      kid: 27, rect: [738, 466, 116, 134], foot: [216, 478], bbox: [80, 51, 376, 514], front: true, // front.png：左下草丛（盖住补画出来的那条腿）
      order: ['body', 'arm-gong', 'arm-mallet'],
      pivot: { body: [199, 324], 'arm-gong': [216, 153], 'arm-mallet': [112, 174] },
      parent: {},
      gongC: [295, 262],
      line: ['哐——哐——锣声响！', '锣一响，好戏开场！', '听，咚锵咚锵～'],
    },
    // 踢毽子：完整腿脚版（画布加高到 660）到位后才动腿、踢毽；否则只动上半身
    jianzi: {
      kid: 41, rect: [1105, 468, 85, 165], foot: [95, 564], tallH: 660, bbox: [41, 104, 291, 566], kickFoot: [240, 510],
      order: ['leg-stand', 'leg-kick', 'arm-left', 'arm-right', 'body', 'head'],
      pivot: { 'leg-stand': [126, 413], 'leg-kick': [207, 409], 'arm-left': [111, 225], 'arm-right': [203, 197], body: [152, 337], head: [146, 207] },
      parent: { 'leg-stand': 'body', 'leg-kick': 'body', 'arm-left': 'body', 'arm-right': 'body', head: 'body' },
      line: ['看我踢个「里外拐」！', '一个毽儿，踢两半儿～', '毽子飞得比房还高！'],
    },
    // 执鞭抽陀螺：鞭杆有一段被前面孩子的头挡住，挥鞭幅度要小，免得两段鞭杆错开
    whip: {
      kid: 57, rect: [1318, 338, 118, 175], foot: [265, 605], tallH: 700, bbox: [0, 98, 386, 606], solo: [['arm-whip', 0, 188, 30, 34]],
      order: ['legs', 'body', 'head', 'arm-whip', 'arm-other'],
      pivot: { legs: [209, 481], body: [201, 392], head: [181, 224], 'arm-whip': [239, 200], 'arm-other': [179, 251] },
      parent: { legs: 'body', head: 'body', 'arm-whip': 'body', 'arm-other': 'body' },
      line: ['抽！陀螺转起来！', '杨柳儿活，抽陀螺～', '我的陀螺最能转！'],
    },
    // 栏边钓鱼：孩子伏在栏杆后，front.png（栏杆、望柱）始终盖在他上面；只有头会动
    diao: {
      kid: 72, rect: [1945, 292, 260, 132], foot: [146, 341], bbox: [69, 93, 955, 467], front: true, rodTip: [953, 465], wideW: 1040,
      order: ['body', 'head', 'arm-rod'],
      pivot: { body: [146, 341], head: [177, 157], 'arm-rod': [205, 203] },
      parent: { head: 'body', 'arm-rod': 'body' },
      line: ['嘘——鱼儿要上钩了', '别吵，鱼会吓跑的！', '钓到啦！……哎，又跑了'],
    },
    // 放风筝：檐下挂着一只小红风筝，孩子举手牵线；线由程序画（手 → 风筝），front.png 是他身前的蓝衣孩子
    kite: {
      kid: 35, rect: [1132, 266, 112, 150], foot: [206, 595], bbox: [118, 196, 336, 595], front: true,
      stringHand: [157, 270], stringKite: [139, 102],
      order: ['body', 'arm-other', 'head', 'arm-string', 'kite'],
      pivot: { body: [206, 595], 'arm-other': [283, 321], head: [233, 333], 'arm-string': [182, 322], kite: [139, 102] },
      parent: { 'arm-other': 'body', head: 'body', 'arm-string': 'body' },
      line: ['风来了，飞呀飞～', '纸鸢挂在檐下啦！', '再拽一把，它就飞上天！'],
    },
    // 戏瓶捉迷藏：扒着瓷墩往外探，时不时缩回去张望；front.png 是瓷墩，始终挡在他身前
    hidevase: {
      kid: 13, rect: [622, 203, 92, 122], foot: [122, 402], bbox: [60, 40, 270, 402], front: true,
      order: ['body', 'arm-left', 'arm-right', 'head'],
      pivot: { body: [126, 215], 'arm-left': [81, 138], 'arm-right': [164, 112], head: [125, 140] },
      parent: { 'arm-left': 'body', 'arm-right': 'body', head: 'body' },
      line: ['嘘——别说我在这儿！', '你找不着我～', '看见我了吗？'],
    },
    // 采莲船：整船随水起伏，船头孩子摇荷花，篷下四个孩子各自摇摆；front.png 是船前的荷叶荷花
    boat: {
      kids: [94, 95, 96, 97, 98], rect: [2922, 298, 350, 184], foot: [738, 700], bbox: [0, 0, 1400, 736], front: true,
      order: ['hull', 'kid-a', 'kid-b', 'kid-c', 'kid-d', 'kid-stand-body', 'kid-stand-arm', 'hull-rail', 'canopy'],
      pivot: { hull: [738, 700], 'kid-a': [636, 518], 'kid-b': [806, 554], 'kid-c': [979, 456], 'kid-d': [1130, 489], 'kid-stand-body': [273, 558], 'kid-stand-arm': [194, 383], 'hull-rail': [738, 700], canopy: [862, 129] },
      parent: { 'kid-a': 'hull', 'kid-b': 'hull', 'kid-c': 'hull', 'kid-d': 'hull', 'kid-stand-body': 'hull', 'kid-stand-arm': 'kid-stand-body', 'hull-rail': 'hull', canopy: 'hull' },
      line: ['采莲喽——', '莲蓬又大又圆！', '小船摇呀摇～', '接天莲叶无穷碧！'],
    },
  };

  const DEFS = NPM ? (window.BAIZI_ACTORS || {}) : OLD_DEFS;
  const A = { list: [], ready: false };
  const byKid = {};
  Object.entries(DEFS).forEach(([name, d]) => {
    const a = Object.assign({ name, img: {}, ok: false, poke: -99, hitT: -99, lastBeat: 0, footY: d.rect[1] + d.foot[1] / K }, d);
    A.list.push(a);
    if (d.kid != null) byKid[d.kid] = a;
    (d.kids || []).forEach((id) => { byKid[id] = a; });
  });

  A.owns = (kidId) => !!byKid[kidId];
  A.get = (name) => A.list.find((a) => a.name === name && a.ok) || null;
  A.load = () => {
    A.list.forEach((a) => {
      const names = ['under'].concat(a.order, a.front ? ['front'] : []);
      Promise.all(names.map((n) => BZ.loadImage(DIR + a.name + '/' + n + '.png').then((im) => { a.img[n] = im; })))
        .then(() => {
          // 画布尺寸以实际素材为准（分件素材可能加高过）
          a.rect = [a.rect[0], a.rect[1], a.img.under.width / K, a.img.under.height / K];
          a.legsOk = !a.tallH || a.img.under.height >= a.tallH;
          a.rodOk = !a.wideW || a.img.under.width >= a.wideW; // 整根钓竿都在分件里才能提竿
          // 单独拿出来用（小游戏）时要去掉的碎片：如鞭杆藏在别人头后的那一小截
          (a.solo || []).forEach(([part, x, y, w, h]) => {
            const src = a.img[part], cv = document.createElement('canvas');
            cv.width = src.width; cv.height = src.height;
            const cx = cv.getContext('2d'); cx.drawImage(src, 0, 0); cx.clearRect(x, y, w, h);
            a.img[part + '@solo'] = cv;
          });
          a.ok = true; A.ready = A.list.every((x) => x.ok);
        })
        .catch(() => { a.ok = false; });
    });
  };
  // 点到时：动作加快、加大，冒一句话
  A.poke = (kidId, time) => { const a = byKid[kidId]; if (!a) return null; a.poke = time; return a; };
  A.lineOf = (kidId) => { const a = byKid[kidId]; return a ? BZ.pick(a.line) : null; };
  A.headOf = (kidId) => { const a = byKid[kidId]; if (!a) return null; const k = BZ.ASSETS.kids[kidId]; return a.kids ? { x: k.x, y: k.y - 18 } : { x: k.x, y: a.rect[1] - 6 }; };

  const sat = (v) => Math.max(0, Math.min(1, v));
  // 每个分件的转角（弧度）与整体位移（裁切像素）
  // 新版通用动作：按 motion 类型驱动名为 head / body / arm-left / arm-right / leg-left / leg-right / prop-* 的分件
  // 转角都很小（≤0.2 弧度），免得露出补画的关节
  function motionPose(a, t, boost, r, g) {
    const e = Math.min(1.6, boost), ph = a.phase || 0, tt = t + ph, has = (n) => a.pivot[n] != null;
    const both = (l, rr) => { if (has('arm-left')) r['arm-left'] = l; if (has('arm-right')) r['arm-right'] = rr; };
    const legs = (l, rr) => { if (has('leg-left')) r['leg-left'] = l; if (has('leg-right')) r['leg-right'] = rr; };
    const pk = t - a.poke;
    switch (a.motion) {
      case 'run': { // 原地小跑：一步一颠，摆臂和迈腿反相
        const f = tt * 4.2 * Math.min(1.4, e), s = Math.sin(f);
        g.dy = -Math.abs(Math.cos(f)) * 7 * e; g.rot = s * 0.012;
        legs(s * 0.16, -s * 0.16); both(-s * 0.15, s * 0.15);
        r.body = s * 0.015; r.head = Math.sin(f * 0.5) * 0.04;
        break;
      }
      case 'dance': { // 跟着鼓点跳：一拍一颠，举棒的手上下挥，抬起的腿踢一踢
        const bt = tt * 2.1 * Math.min(1.3, e), u = bt % 1, k = u < 0.32 ? Math.sin((u / 0.32) * Math.PI) : 0, s = Math.sin(bt * Math.PI);
        g.dy = -k * 9 * e; g.rot = s * 0.03;
        both(-0.08 - k * 0.14 + s * 0.05, 0.06 + s * 0.12); legs(-k * 0.12, k * 0.08);
        r.body = s * 0.03; r.head = Math.sin(bt * Math.PI * 0.5) * 0.09;
        break;
      }
      case 'swat': { // 团扇扑蝶：举扇—扑下—收回，扑的时候踮一下脚
        const per = 1.6 / Math.min(1.4, e), u = (tt % per) / per;
        const m = u < 0.55 ? -0.16 * Math.sin((u / 0.55) * Math.PI / 2) : u < 0.68 ? -0.16 + 0.3 * ((u - 0.55) / 0.13) : 0.14 * (1 - (u - 0.68) / 0.32);
        const hop = u > 0.55 && u < 0.8 ? Math.sin(((u - 0.55) / 0.25) * Math.PI) : 0;
        both(m, -m * 0.4 + Math.sin(tt * 2) * 0.04); legs(-hop * 0.12, hop * 0.06);
        g.dy = -hop * 6; r.body = m * 0.12; r.head = -0.04 + Math.sin(tt * 1.3) * 0.05;
        break;
      }
      case 'walk': { // 慢慢走：轻轻起伏、小步摆臂
        const f = tt * 2.4 * Math.min(1.3, e), s = Math.sin(f);
        g.dy = -Math.abs(Math.cos(f)) * 3; g.rot = s * 0.008;
        legs(s * 0.1, -s * 0.1); both(-s * 0.1 - 0.02, s * 0.1);
        r.body = s * 0.01; r.head = Math.sin(f * 0.5 + 1) * 0.05;
        break;
      }
      case 'throw': { // 抛石片：后引—甩出—收势；石片在空中打着旋
        const per = 2.6 / Math.min(1.4, e), u = (tt % per) / per;
        const m = u < 0.5 ? 0.16 * Math.sin((u / 0.5) * Math.PI / 2) : u < 0.62 ? 0.16 - 0.34 * ((u - 0.5) / 0.12) : -0.18 * (1 - (u - 0.62) / 0.38);
        const arm = a.throwArm || 'arm-left';
        r[arm] = m; const other = arm === 'arm-left' ? 'arm-right' : 'arm-left'; if (has(other)) r[other] = -m * 0.3;
        r.body = -m * 0.12; r.head = Math.sin(tt * 1.1) * 0.04; legs(m * 0.05, -m * 0.05);
        Object.keys(a.pivot).forEach((n) => { if (n.startsWith('prop-') && !a.parent[n]) r[n] = Math.sin(tt * 6) * 0.25; });
        a.propBob = Math.sin(tt * 3) * 6;
        break;
      }
      case 'point': { // 张臂指着溪水：手臂一抬一落，转头张望
        const f = tt * 1.5 * Math.min(1.4, e), s = Math.sin(f);
        both(-0.06 + s * 0.12, 0.05 - Math.sin(f + 0.7) * 0.12);
        r.head = Math.sin(f * 0.7) * 0.07; r.body = s * 0.012; g.dy = -Math.max(0, s) * 2;
        break;
      }
      case 'peek': { // 从柱后探身张望：探出—左右看—缩回；被点到就缩回去
        const per = 6, u = (tt % per) / per;
        let hide = u > 0.66 && u < 0.88 ? Math.sin(((u - 0.66) / 0.22) * Math.PI) : 0;
        if (pk < 1.8) hide = Math.max(hide, Math.sin(Math.min(1, pk / 1.8) * Math.PI) * 1.3);
        g.dx = -hide * (a.peekDX || 24); g.rot = -hide * 0.02;
        r.head = Math.sin(tt * 1.2) * 0.08 * (1 - hide); r.body = hide * 0.02;
        both(Math.sin(tt * 1.6) * 0.03, -Math.sin(tt * 1.4 + 1) * 0.04 - hide * 0.05);
        break;
      }
      default: r.head = Math.sin(tt) * 0.04;
    }
    // 平时只保留约三分之一的幅度，像轻轻呼吸；被点到时短暂放大到七成
    const amp = 0.33 + (pk < 2.2 ? (1 - pk / 2.2) * 0.4 : 0);
    Object.keys(r).forEach((n) => { r[n] *= amp; });
    g.dx *= amp; g.dy *= amp; g.rot *= amp; if (a.propBob) a.propBob *= amp;
    return { r, g };
  }

  function pose(a, t, ex) {
    const boost = 1 + ex * 0.5 + (t - a.poke < 2.2 ? (1 - (t - a.poke) / 2.2) * 0.9 : 0);
    const r = {}, g = { dx: 0, dy: 0, rot: 0 };
    if (a.motion) return motionPose(a, t, boost, r, g);
    if (a.name === 'lion') {
      // 跟锣鼓同拍（与画中锣鼓班 2.1 拍/秒一致）：一拍一颠，四拍一甩头
      const bt = t * 2.1, u = bt % 1, k = u < 0.3 ? Math.sin((u / 0.3) * Math.PI) : 0;
      const shake = (Math.floor(bt) % 4 === 3) ? Math.sin(u * Math.PI * 4) * 0.07 : 0;
      const e = Math.min(1.6, boost);
      g.dy = -k * 10 * e; g.rot = Math.sin(bt * Math.PI) * 0.012;
      r.body = Math.sin(bt * Math.PI) * 0.02 * e;
      r.head = (Math.sin(t * 1.3) * 0.05 + shake - k * 0.04) * e;
      const step = Math.sin(bt * Math.PI);
      r['leg-front-a'] = step * 0.1; r['leg-front-b'] = -step * 0.1;
      r['leg-back-a'] = -step * 0.09; r['leg-back-b'] = step * 0.09;
    } else if (a.name === 'zhuma') {
      const f = t * 5.0 * Math.min(1.5, boost), s = Math.sin(f);
      g.dy = -Math.abs(s) * 9 * Math.min(1.4, boost); g.rot = s * 0.012;
      r['leg-front'] = s * 0.15; r['leg-back'] = -s * 0.15;
      r['arm-front'] = Math.sin(f + 0.8) * 0.022; r.horse = Math.sin(f + 1.6) * 0.014;
      r['arm-back'] = Math.sin(f * 0.5) * 0.16 - 0.04; r.body = s * 0.018;
    } else if (a.name === 'dawa') {
      const f = t * 1.7 * Math.min(1.6, boost), s = Math.sin(f);
      g.dy = -Math.abs(s) * 5; g.rot = Math.sin(t * 0.8) * 0.014;
      r.head = Math.sin(f + 0.4) * 0.075 * Math.min(1.4, boost) + Math.max(0, Math.sin(f * 2)) * 0.02;
      r['arm-left'] = s * 0.13; r['arm-right'] = -Math.sin(f + 0.5) * 0.12; r.body = s * 0.012;
    } else if (a.name === 'jianzi') {
      const per = 1.5 / Math.min(1.4, boost), u = (t % per) / per;
      const kick = a.legsOk ? (u < 0.28 ? Math.sin((u / 0.28) * Math.PI) : 0) : 0;
      a.kickU = u; a.per = per;
      r['leg-kick'] = -kick * 0.2;
      r.body = a.legsOk ? kick * 0.03 : 0;
      r['arm-left'] = -0.05 - kick * 0.12 + Math.sin(t * 2.1) * 0.03;
      r['arm-right'] = 0.04 + kick * 0.1 - Math.sin(t * 2.1) * 0.03;
      // 头随毽子上下：毽子在 0.28 之后飞起、0.95 落回
      const fly = u > 0.28 ? Math.sin(((u - 0.28) / 0.67) * Math.PI) : 0;
      r.head = a.legsOk ? -fly * 0.07 + 0.02 : Math.sin(t * 1.3) * 0.04;
      if (a.legsOk) g.dy = -kick * 3;
    } else if (a.name === 'whip') {
      const per = 1.25 / Math.min(1.5, boost), u = (t % per) / per;
      // 抬鞭（0→0.6）→ 抽下（0.6→0.72）→ 收回
      let m;
      if (u < 0.6) m = -0.06 * Math.sin(sat(u / 0.6) * Math.PI / 2);
      else if (u < 0.72) m = -0.06 + 0.1 * sat((u - 0.6) / 0.12);
      else m = 0.04 * (1 - sat((u - 0.72) / 0.28));
      r['arm-whip'] = m; r['arm-other'] = Math.sin(t * 2.4) * 0.05;
      r.head = Math.sin(t * 1.1) * 0.04 + (u > 0.6 && u < 0.8 ? 0.03 : 0);
      r.body = a.legsOk ? m * 0.25 : 0;
      if (a.legsOk) { const s = Math.sin(t * 2.5); r.legs = s * 0.02; g.dy = -Math.abs(s) * 2; }
    } else if (a.name === 'diao') {
      // 静静垂钓：浮漂一动（u 0.7~0.82）就提竿（0.82 之后）；点他也会提竿
      const per = 7.5, u = (t % per) / per, pk = t - a.poke;
      let lift = u > 0.82 ? Math.sin(((u - 0.82) / 0.18) * Math.PI) : 0;
      if (pk < 1.4) lift = Math.max(lift, Math.sin(Math.min(1, pk / 1.4) * Math.PI));
      if (!a.rodOk) lift = 0;
      a.lift = lift; a.bite = a.rodOk && u > 0.7 && u < 0.82;
      const look = pk < 2 ? Math.sin(Math.min(1, pk / 2) * Math.PI) : 0;
      r['arm-rod'] = a.rodOk ? Math.sin(t * 0.9) * 0.008 - lift * 0.11 : 0;
      r.body = a.rodOk ? -lift * 0.02 : 0;
      r.head = Math.sin(t * 0.55) * 0.04 + Math.max(0, Math.sin(t * 0.23)) * 0.03 - look * 0.08 + (a.bite ? 0.04 : 0) - lift * 0.04;
    } else if (a.name === 'kite') {
      // 风一阵阵吹：风筝绕系线点摆、上下颠；孩子随风拽线，抬头望
      const e = Math.min(1.6, boost), gust = 0.6 + 0.4 * Math.sin(t * 0.37) + 0.25 * Math.sin(t * 1.13);
      const tug = Math.max(0, Math.sin(t * 2.2)) ** 3 * e;
      r.kite = (Math.sin(t * 2.6) * 0.16 + Math.sin(t * 4.1 + 1) * 0.05) * gust * e;
      r['arm-string'] = -tug * 0.07 + Math.sin(t * 1.4) * 0.02;
      r['arm-other'] = Math.sin(t * 1.1 + 0.5) * 0.04;
      r.head = -0.03 + Math.sin(t * 0.9) * 0.035 - tug * 0.02;
      r.body = Math.sin(t * 1.1) * 0.008 - tug * 0.006;
      a.kiteBob = Math.sin(t * 2.6 + 0.8) * 5 * gust * e;
    } else if (a.name === 'hidevase') {
      // 约 6 秒一轮：探头左右张望 → 缩身躲到瓷墩后 → 再慢慢探出来；被点到就立刻缩下
      const per = 6, u = (t % per) / per, pk = t - a.poke;
      let duck = u > 0.62 && u < 0.86 ? Math.sin(((u - 0.62) / 0.24) * Math.PI) : 0;
      if (pk < 1.8) duck = Math.max(duck, Math.sin(Math.min(1, pk / 1.8) * Math.PI) * 1.4);
      g.dy = duck * 22; g.rot = -duck * 0.02;
      r.body = Math.sin(t * 0.8) * 0.015 + duck * 0.03;
      r.head = Math.sin(t * 1.3) * 0.08 * (1 - duck) - duck * 0.06;
      r['arm-left'] = -duck * 0.05 + Math.sin(t * 1.7) * 0.015;
      r['arm-right'] = -duck * 0.06 - Math.sin(t * 1.5 + 1) * 0.015;
    } else if (a.name === 'boat') {
      const e = Math.min(1.5, boost);
      g.dy = Math.sin(t * 1.2) * 6; g.dx = Math.sin(t * 0.25) * 8; g.rot = Math.sin(t * 0.8) * 0.007;
      r['kid-stand-arm'] = Math.sin(t * 1.4) * 0.1 * e; r['kid-stand-body'] = Math.sin(t * 0.9) * 0.02;
      ['kid-a', 'kid-b', 'kid-c', 'kid-d'].forEach((n, i) => { r[n] = Math.sin(t * (1.3 + i * 0.17) + i * 1.7) * 0.04 * e; });
      r.canopy = Math.sin(t * 0.8 + 0.6) * 0.004;
    } else if (a.name === 'gong') {
      const per = 1.05 / Math.min(1.6, boost), u = (t % per) / per;
      // 抬槌（0→0.62）→ 快速落槌（0.62→0.72）→ 回弹
      let m;
      if (u < 0.62) m = -0.24 * Math.sin(sat(u / 0.62) * Math.PI / 2);
      else if (u < 0.72) m = -0.24 + 0.28 * sat((u - 0.62) / 0.1);
      else m = 0.04 * (1 - sat((u - 0.72) / 0.28));
      const beat = Math.floor(t / per);
      if (u >= 0.72 && a.lastBeat !== beat) { a.lastBeat = beat; a.hitT = t; }
      const k = Math.max(0, 1 - (t - a.hitT) / 0.5);
      r['arm-mallet'] = m; r['arm-gong'] = Math.sin((t - a.hitT) * 38) * 0.035 * k; r.body = -k * 0.012;
      g.dy = -k * 3;
    }
    return { r, g };
  }

  // 分件上的一点（裁切像素）经过各级转动后的位置（仍是裁切像素）
  function partPoint(a, P, name, pt) {
    const chain = []; for (let n = name; n; n = a.parent[n]) chain.unshift(n);
    let [x, y] = pt;
    for (let i = chain.length - 1; i >= 0; i--) {
      const pv = a.pivot[chain[i]], r = P.r[chain[i]] || 0, c = Math.cos(r), s = Math.sin(r);
      const dx = x - pv[0], dy = y - pv[1]; x = pv[0] + dx * c - dy * s; y = pv[1] + dx * s + dy * c;
    }
    const f = a.foot, c = Math.cos(P.g.rot || 0), s = Math.sin(P.g.rot || 0), dx = x - f[0], dy = y - f[1];
    return [f[0] + (P.g.dx || 0) + dx * c - dy * s, f[1] + (P.g.dy || 0) + dx * s + dy * c];
  }

  function drawPart(ctx, a, P, name, solo) {
    // 从根到自己依次套上各级父件的转动
    const chain = []; for (let n = name; n; n = a.parent[n]) chain.unshift(n);
    ctx.save();
    for (const n of chain) { const pv = a.pivot[n]; ctx.translate(pv[0], pv[1]); ctx.rotate(P.r[n] || 0); ctx.translate(-pv[0], -pv[1]); }
    const bob = name === 'kite' ? (a.kiteBob || 0) : (a.propBob && name.startsWith('prop-') && !a.parent[name] ? a.propBob : 0);
    ctx.drawImage((solo && a.img[name + '@solo']) || a.img[name], 0, bob);
    ctx.restore();
  }

  // pass: 'under'（底图，最先画）| 'back' | 'front'；heroY=null 表示没有主角参与遮挡
  A.draw = (ctx, pass, t, vis, heroY, heroX) => {
    for (const a of A.list) {
      if (!a.ok) continue;
      const [x, y, w, h] = a.rect; if (!vis(x, w)) continue;
      if (pass === 'under') { ctx.drawImage(a.img.under, x, y, w, h); continue; }
      const front = heroY != null && a.footY > heroY + 1;
      if ((pass === 'front') !== front) continue;
      const ex = heroX == null ? 0 : sat(1 - Math.abs(heroX - (x + w / 2)) / 160);
      const P = pose(a, t, ex), f = a.foot;
      ctx.save();
      ctx.translate(x, y); ctx.scale(1 / K, 1 / K);
      ctx.translate(f[0] + P.g.dx, f[1] + P.g.dy); ctx.rotate(P.g.rot); ctx.translate(-f[0], -f[1]);
      for (const n of a.order) drawPart(ctx, a, P, n);
      ctx.restore();
      if (a.rodTip) { const p = partPoint(a, P, 'arm-rod', a.rodTip); a.tipW = [x + p[0] / K, y + p[1] / K]; if (!a.restTip) { const q = partPoint(a, { r: {}, g: {} }, 'arm-rod', a.rodTip); a.restTip = [x + q[0] / K, y + q[1] / K]; } }
      // 风筝线：手 → 风筝，微微下垂
      if (a.name === 'kite') {
        const hp = partPoint(a, P, 'arm-string', a.stringHand), kp = partPoint(a, P, 'kite', a.stringKite);
        const hx = x + hp[0] / K, hy = y + hp[1] / K, kx = x + kp[0] / K, ky = y + kp[1] / K + (a.kiteBob || 0) / K;
        ctx.save(); ctx.strokeStyle = 'rgba(70,50,30,.75)'; ctx.lineWidth = 0.35;
        ctx.beginPath(); ctx.moveTo(hx, hy); ctx.quadraticCurveTo((hx + kx) / 2 + 2, (hy + ky) / 2 + 3, kx, ky); ctx.stroke(); ctx.restore();
      }
      if (a.front) ctx.drawImage(a.img.front, x, y, w, h); // 栏杆、荷叶等前景，不随角色动
      // 踢毽子：毽子从脚背飞起、落回下一脚
      if (a.name === 'jianzi' && a.legsOk) {
        const rest = { r: {}, g: { dx: 0, dy: 0, rot: 0 } }, kp = partPoint(a, rest, 'leg-kick', a.kickFoot);
        const fx = x + kp[0] / K, fy = y + kp[1] / K - 3;
        const q = ((a.kickU - 0.14) % 1 + 1) % 1, H = 34;
        const sx = fx + Math.sin(q * Math.PI) * 4, sy = fy - 4 * H * q * (1 - q);
        BZ.art.shuttlecock(ctx, sx, sy, q < 0.5 ? 0 : Math.PI, 0.32, t * 6);
      }
      // 锣声：几圈淡墨波纹
      if (a.name === 'gong') {
        const age = t - a.hitT;
        if (age < 0.9) {
          const cx = x + a.gongC[0] / K, cy = y + a.gongC[1] / K;
          ctx.save(); ctx.lineWidth = 0.9;
          for (let i = 0; i < 2; i++) {
            const q = age / 0.9 - i * 0.25; if (q <= 0 || q >= 1) continue;
            ctx.strokeStyle = `rgba(150,90,30,${(1 - q) * 0.55})`;
            ctx.beginPath(); ctx.arc(cx, cy, 24 + q * 22, -0.9, 0.9); ctx.stroke();
          }
          ctx.restore();
        }
      }
    }
  };

  // 在任意位置画一个分件角色（小游戏用）：(x, y) 为脚底中心，h 为角色可见高度（像素）
  // P: { r: {分件: 弧度}, g: {dx, dy, rot} }，缺省用画卷里的动作
  // o: { shadow: true } 在脚下画一团淡影
  A.drawAt = (ctx, name, x, y, h, t, P, flip, o) => {
    const a = A.get(name); if (!a) return false;
    const bb = a.bbox || [0, 0, a.img.under.width, a.img.under.height];
    const s = h / (a.foot[1] - bb[1]);
    P = P || pose(a, t, 0);
    const f = a.foot;
    if (o && o.shadow) {
      const lift = Math.max(0, -(P.g.dy || 0) * s), sw = (bb[2] - bb[0]) * s * 0.36 * (1 - Math.min(0.4, lift / 60));
      ctx.save(); ctx.fillStyle = 'rgba(30,18,6,.28)'; ctx.beginPath(); ctx.ellipse(x, y + 2, sw, sw * 0.22, 0, 0, Math.PI * 2); ctx.fill(); ctx.restore();
    }
    ctx.save(); ctx.translate(x, y); ctx.scale(flip ? -s : s, s);
    ctx.translate(P.g.dx || 0, P.g.dy || 0); ctx.rotate(P.g.rot || 0); ctx.translate(-f[0], -f[1]);
    for (const n of a.order) drawPart(ctx, a, P, n, true);
    ctx.restore();
    return true;
  };
  // 小游戏观众：id 为数字时画抠图孩子，为字符串时画分件角色（未加载时退回该角色的抠图）
  // h 与抠图框高度同义（含头顶留白），o: { hop, rot, head, ex }
  A.drawFan = (ctx, id, x, y, h, t, o = {}) => {
    if (typeof id === 'string') {
      const a = A.get(id);
      if (a) {
        const hh = h * 0.84, s = hh / (a.foot[1] - a.bbox[1]);
        const P = pose(a, t, o.ex || 0);
        P.g.dy = (P.g.dy || 0) - (o.hop || 0) / s; P.g.rot = (P.g.rot || 0) + (o.rot || 0);
        return A.drawAt(ctx, id, x, y, hh, t, P, false, { shadow: true });
      }
      const d = DEFS[id]; id = d && d.kid; if (id == null) return false;
    }
    BZ.art.drawKidCut(ctx, id, x, y, h, { dy: -(o.hop || 0), rot: o.rot || 0, head: o.head || 0 });
    return true;
  };
  // 栏边钓鱼的竿梢（世界坐标）与提竿程度，给画卷里的钓线、浮漂用
  A.rod = () => { const a = A.get('diao'); return a && a.rodOk && a.tipW ? { tip: a.tipW, rest: a.restTip, lift: a.lift || 0, bite: !!a.bite } : null; };
  A.poseOf = (name, t, ex) => { const a = A.get(name); return a ? pose(a, t, ex || 0) : null; };
  A.widthOf = (name, h) => { const a = A.get(name); if (!a) return 0; const bb = a.bbox; return (bb[2] - bb[0]) * h / (a.foot[1] - bb[1]); };

  BZ.actors = A;
})();
