// 声音：全部用 Web Audio 现场合成，无外部音频文件
(function () {
  const BZ = window.BZ;
  const PENTA = [0, 2, 4, 7, 9]; // 宫商角徵羽
  let ctx = null, master = null, sfxBus = null, ambBus = null, noiseBuf = null;
  let enabled = BZ.store.get().sound !== false;
  let suspendedByPage = false;
  const amb = { on: false, wind: null, water: null, waterGain: null, birdsTimer: 0, melodyTimer: 0 };

  function init() {
    if (ctx) { if (ctx.state === 'suspended' && enabled) ctx.resume(); return ctx; }
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return null;
    ctx = new AC();
    master = ctx.createGain();
    master.gain.value = enabled ? 0.9 : 0;
    const comp = ctx.createDynamicsCompressor();
    comp.threshold.value = -14; comp.ratio.value = 4;
    master.connect(comp).connect(ctx.destination);
    sfxBus = ctx.createGain(); sfxBus.gain.value = 0.9; sfxBus.connect(master);
    ambBus = ctx.createGain(); ambBus.gain.value = 0.5; ambBus.connect(master);
    const len = ctx.sampleRate * 2;
    noiseBuf = ctx.createBuffer(1, len, ctx.sampleRate);
    const d = noiseBuf.getChannelData(0);
    for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
    return ctx;
  }

  const ok = () => ctx && enabled && !suspendedByPage;
  const T = () => ctx.currentTime;

  function env(g, t, a, peak, dec, end = 0.0001) {
    g.gain.cancelScheduledValues(t);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(peak, t + a);
    g.gain.exponentialRampToValueAtTime(end, t + a + dec);
  }
  function osc(type, freq, t, dur, peak, dest = sfxBus, attack = 0.005) {
    const o = ctx.createOscillator(), g = ctx.createGain();
    o.type = type; o.frequency.setValueAtTime(freq, t);
    env(g, t, attack, peak, dur);
    o.connect(g).connect(dest); o.start(t); o.stop(t + attack + dur + 0.05);
    return o;
  }
  function noise(t, dur, peak, filterType, freq, q = 1, dest = sfxBus, attack = 0.003) {
    const s = ctx.createBufferSource(); s.buffer = noiseBuf;
    s.loopStart = Math.random(); s.loop = true;
    const f = ctx.createBiquadFilter(); f.type = filterType; f.frequency.setValueAtTime(freq, t); f.Q.value = q;
    const g = ctx.createGain(); env(g, t, attack, peak, dur);
    s.connect(f).connect(g).connect(dest); s.start(t, Math.random()); s.stop(t + attack + dur + 0.05);
    return { s, f, g };
  }
  const freqOf = (deg, base = 293.66) => { // D 调五声
    const oct = Math.floor(deg / 5), i = ((deg % 5) + 5) % 5;
    return base * Math.pow(2, oct + PENTA[i] / 12);
  };

  const S = {
    init, freqOf,
    get enabled() { return enabled; },
    get ctx() { return ctx; },
    now: () => (ctx ? ctx.currentTime : performance.now() / 1000),
    setEnabled(v) {
      enabled = v; BZ.store.get().sound = v; BZ.store.save();
      if (v) { init(); if (ctx && ctx.state === 'suspended') ctx.resume(); }
      if (master) master.gain.setTargetAtTime(v ? 0.9 : 0, ctx.currentTime, 0.05);
    },
    pageHidden(h) {
      suspendedByPage = h;
      if (master) master.gain.setTargetAtTime(h || !enabled ? 0 : 0.9, ctx.currentTime, 0.05);
    },

    // ---- 打击乐
    drum(v = 1, t) {
      if (!ok()) return; t = t ?? T();
      const o = ctx.createOscillator(), g = ctx.createGain();
      o.type = 'sine'; o.frequency.setValueAtTime(150, t); o.frequency.exponentialRampToValueAtTime(55, t + 0.18);
      env(g, t, 0.004, 0.9 * v, 0.32); o.connect(g).connect(sfxBus); o.start(t); o.stop(t + 0.4);
      noise(t, 0.06, 0.25 * v, 'lowpass', 900);
    },
    gong(v = 1, t) { // 锣：几组不和谐泛音 + 长衰减
      if (!ok()) return; t = t ?? T();
      [[310, 0.32], [452, 0.2], [627, 0.14], [890, 0.08], [1210, 0.05]].forEach(([f, a], i) => {
        const o = ctx.createOscillator(), g = ctx.createGain();
        o.type = 'sine'; o.frequency.setValueAtTime(f * 1.03, t); o.frequency.exponentialRampToValueAtTime(f, t + 0.25);
        env(g, t, 0.006, a * v, 1.4 - i * 0.15); o.connect(g).connect(sfxBus); o.start(t); o.stop(t + 1.6);
      });
      noise(t, 0.25, 0.12 * v, 'bandpass', 3000, 0.8);
    },
    cymbal(v = 1, t) { // 镲
      if (!ok()) return; t = t ?? T();
      noise(t, 0.45, 0.35 * v, 'highpass', 5200, 0.7);
      noise(t, 0.12, 0.25 * v, 'bandpass', 8000, 2);
    },
    wood(v = 1, t) { // 梆子
      if (!ok()) return; t = t ?? T();
      osc('sine', 1180, t, 0.07, 0.35 * v);
      osc('triangle', 2350, t, 0.03, 0.12 * v);
    },
    pluck(deg = 0, v = 1, t, dest) { // 古筝拨弦
      if (!ok()) return; t = t ?? T();
      const f = freqOf(deg);
      const o = ctx.createOscillator(), o2 = ctx.createOscillator(), g = ctx.createGain(), lp = ctx.createBiquadFilter();
      o.type = 'sawtooth'; o2.type = 'triangle'; o.frequency.value = f; o2.frequency.value = f * 2.003;
      lp.type = 'lowpass'; lp.frequency.setValueAtTime(f * 7, t); lp.frequency.exponentialRampToValueAtTime(f * 1.3, t + 0.6);
      env(g, t, 0.004, 0.22 * v, 1.2);
      o.connect(lp); o2.connect(lp); lp.connect(g).connect(dest || sfxBus);
      o.start(t); o2.start(t); o.stop(t + 1.3); o2.stop(t + 1.3);
    },
    chime(v = 1) { // 寻得孩子：一串上行五声音
      if (!ok()) return; const t = T();
      [5, 7, 9, 10].forEach((d, i) => S.pluck(d, 0.7 * v, t + i * 0.07));
      osc('sine', freqOf(15), t + 0.28, 0.9, 0.08 * v);
    },
    success() {
      if (!ok()) return; const t = T();
      [0, 2, 4, 5, 7, 9, 10].forEach((d, i) => S.pluck(d + 3, 0.8, t + i * 0.09));
      S.gong(0.5, t + 0.65);
    },
    fail() {
      if (!ok()) return; const t = T();
      [4, 2, 0, -2].forEach((d, i) => S.pluck(d, 0.6, t + i * 0.12));
    },
    stamp() {
      if (!ok()) return; const t = T();
      osc('sine', 90, t, 0.18, 0.7); noise(t, 0.05, 0.4, 'lowpass', 1500);
    },
    tick(v = 0.5) { if (!ok()) return; osc('square', 1800, T(), 0.02, 0.05 * v); },
    pop(v = 1) { if (!ok()) return; const t = T(); const o = osc('sine', 500, t, 0.12, 0.3 * v); o.frequency.exponentialRampToValueAtTime(1100, t + 0.08); },
    hop(v = 1) { if (!ok()) return; const t = T(); const o = osc('triangle', 380, t, 0.14, 0.2 * v); o.frequency.exponentialRampToValueAtTime(760, t + 0.1); },
    whoosh(v = 1, dur = 0.35) {
      if (!ok()) return; const t = T();
      const n = noise(t, dur, 0.3 * v, 'bandpass', 400, 1.2, sfxBus, dur * 0.4);
      n.f.frequency.exponentialRampToValueAtTime(2400, t + dur);
    },
    crack(v = 1) { // 鞭响
      if (!ok()) return; const t = T();
      noise(t, 0.08, 0.7 * v, 'highpass', 2500, 0.8);
      osc('square', 2200, t, 0.02, 0.1 * v);
    },
    kick(v = 1) { // 踢毽
      if (!ok()) return; const t = T();
      const o = osc('sine', 220, t, 0.09, 0.45 * v); o.frequency.exponentialRampToValueAtTime(110, t + 0.08);
      noise(t, 0.04, 0.2 * v, 'bandpass', 1800, 2);
    },
    splash(v = 1) {
      if (!ok()) return; const t = T();
      const n = noise(t, 0.4, 0.35 * v, 'bandpass', 1800, 0.9, sfxBus, 0.01);
      n.f.frequency.exponentialRampToValueAtTime(500, t + 0.4);
      osc('sine', 700, t, 0.08, 0.1 * v).frequency.exponentialRampToValueAtTime(1500, t + 0.06);
    },
    plop(v = 1) {
      if (!ok()) return; const t = T();
      const o = osc('sine', 900, t, 0.14, 0.28 * v); o.frequency.exponentialRampToValueAtTime(300, t + 0.12);
    },
    reel(v = 1) { if (!ok()) return; const t = T(); osc('square', 900 + Math.random() * 200, t, 0.015, 0.04 * v); },
    snap() { if (!ok()) return; const t = T(); noise(t, 0.1, 0.6, 'highpass', 3000, 3); osc('triangle', 1600, t, 0.1, 0.12).frequency.exponentialRampToValueAtTime(400, t + 0.1); },
    bird() {
      if (!ok()) return; const t = T();
      const n = 2 + Math.floor(Math.random() * 3), base = 2600 + Math.random() * 1400;
      for (let i = 0; i < n; i++) {
        const o = ctx.createOscillator(), g = ctx.createGain(), s = t + i * (0.09 + Math.random() * 0.05);
        o.type = 'sine'; o.frequency.setValueAtTime(base, s); o.frequency.exponentialRampToValueAtTime(base * (1.3 + Math.random() * 0.3), s + 0.05);
        o.frequency.exponentialRampToValueAtTime(base * 0.9, s + 0.08);
        env(g, s, 0.008, 0.05, 0.08); o.connect(g).connect(ambBus); o.start(s); o.stop(s + 0.12);
      }
    },

    // ---- 环境声：风 + 水 + 偶尔鸟鸣和古筝
    ambient(on) {
      init(); if (!ctx) return;
      if (on && !amb.on) {
        amb.on = true;
        const w = ctx.createBufferSource(); w.buffer = noiseBuf; w.loop = true;
        const wf = ctx.createBiquadFilter(); wf.type = 'lowpass'; wf.frequency.value = 420;
        const wg = ctx.createGain(); wg.gain.value = 0.05;
        const lfo = ctx.createOscillator(), lg = ctx.createGain(); lfo.frequency.value = 0.07; lg.gain.value = 0.035;
        lfo.connect(lg).connect(wg.gain); lfo.start();
        w.connect(wf).connect(wg).connect(ambBus); w.start();
        const wa = ctx.createBufferSource(); wa.buffer = noiseBuf; wa.loop = true;
        const waf = ctx.createBiquadFilter(); waf.type = 'bandpass'; waf.frequency.value = 900; waf.Q.value = 0.6;
        const wag = ctx.createGain(); wag.gain.value = 0;
        wa.connect(waf).connect(wag).connect(ambBus); wa.start(0, 0.7);
        amb.wind = [w, lfo]; amb.water = wa; amb.waterGain = wag;
        const birds = () => { if (!amb.on) return; if (Math.random() < 0.7) S.bird(); amb.birdsTimer = setTimeout(birds, 3000 + Math.random() * 7000); };
        amb.birdsTimer = setTimeout(birds, 2500);
        let deg = 3;
        const melody = () => {
          if (!amb.on) return;
          if (ok()) {
            const t = T(); const n = 3 + Math.floor(Math.random() * 4);
            for (let i = 0; i < n; i++) { deg = BZ.clamp(deg + BZ.pick([-2, -1, 1, 1, 2]), -2, 9); S.pluck(deg, 0.32, t + i * (0.35 + Math.random() * 0.3), ambBus); }
          }
          amb.melodyTimer = setTimeout(melody, 9000 + Math.random() * 9000);
        };
        amb.melodyTimer = setTimeout(melody, 4000);
      } else if (!on && amb.on) {
        amb.on = false;
        clearTimeout(amb.birdsTimer); clearTimeout(amb.melodyTimer);
        try { amb.wind.forEach((n) => n.stop()); amb.water.stop(); } catch (e) { /* ignore */ }
      }
    },
    setWaterMix(v) { if (amb.waterGain && ctx) amb.waterGain.gain.setTargetAtTime(v * 0.08, ctx.currentTime, 0.4); },
    setAmbientLevel(v) { if (ambBus && ctx) ambBus.gain.setTargetAtTime(v, ctx.currentTime, 0.3); },
  };
  BZ.sound = S;
})();
