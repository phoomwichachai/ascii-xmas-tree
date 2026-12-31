/* tree.js — an ascii christmas diorama that builds itself while the code runs.
   space = pause · R = rebuild · ← → = turn · L = lights · P = props */

(() => {
  'use strict';

  const TAU = Math.PI * 2;
  const FONT =
    'ui-monospace, "SF Mono", "Cascadia Mono", "JetBrains Mono", Menlo, Consolas, monospace';
  const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
  const lerp = (a, b, t) => a + (b - a) * t;

  const DURATION = 42;
  const TIP = 0.52;
  const BASE = -0.46;
  const RAD = 0.45;
  const PITCH = 0.52;
  const DIST = 3.2;
  const TRACK_R = 0.82;
  const TRAIN_SPEED = 0.42;
  const SANTA_ORDER = 0.8;

  function mulberry32(a) {
    return function () {
      a |= 0;
      a = (a + 0x6d2b79f5) | 0;
      let t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  // ── palette ────────────────────────────────────────────────
  const GREENS = [
    '#12492a',
    '#17613a',
    '#1f7d44',
    '#2b9c52',
    '#3cba60',
    '#59d477',
    '#8ceb95',
    '#cdf8c4',
  ];
  const ACCENTS = ['#fff8e2', '#ffd166', '#ff6b6b', '#ff9ec2', '#bfe9ff'];
  const PROPS = [
    '#e04a5f', // red
    '#f4e3c1', // cream
    '#ffc857', // gold
    '#4fc27a', // green
    '#bfe9ff', // ice
    '#a9714a', // brown
    '#5b7d96', // rail
    '#2b3a46', // dark
    '#5a3b26', // bark
    '#7a5233', // bark lit
    '#e8763a', // carrot
    '#eaf4ff', // snow
    '#f2c9a0', // skin
  ];
  const COLORS = GREENS.concat(ACCENTS, PROPS);
  const ACCENT = GREENS.length;
  const P = {
    red: 13,
    cream: 14,
    gold: 15,
    green: 16,
    ice: 17,
    brown: 18,
    rail: 19,
    dark: 20,
    bark: 21,
    bark2: 22,
    orange: 23,
    snow: 24,
    skin: 25,
  };
  const GLYPHS = Array.from('01{}[]()<>/\\*+=-:;|~^%#&?oO.');
  const GI = Object.create(null);
  GLYPHS.forEach((g, i) => {
    GI[g] = i;
  });

  const LIGHT_HEX = {
    warm: '#fff1bc',
    gold: '#ffc857',
    red: '#ff5d5d',
    mint: '#8cf0a5',
    ice: '#bfe9ff',
  };
  const LIGHT_KEYS = Object.keys(LIGHT_HEX);

  function rgba(hex, a) {
    const n = parseInt(hex.slice(1), 16);
    return `rgba(${(n >> 16) & 255},${(n >> 8) & 255},${n & 255},${a})`;
  }

  const sprites = new Map();
  function glow(color) {
    let cv = sprites.get(color);
    if (cv) return cv;
    const S = 128;
    cv = document.createElement('canvas');
    cv.width = cv.height = S;
    const c = cv.getContext('2d');
    const g = c.createRadialGradient(S / 2, S / 2, 0, S / 2, S / 2, S / 2);
    g.addColorStop(0, 'rgba(255,255,255,0.92)');
    g.addColorStop(0.12, rgba(color, 0.85));
    g.addColorStop(0.4, rgba(color, 0.22));
    g.addColorStop(1, rgba(color, 0));
    c.fillStyle = g;
    c.fillRect(0, 0, S, S);
    sprites.set(color, cv);
    return cv;
  }

  // ── canvas / glyph atlas ───────────────────────────────────
  const canvas = document.getElementById('sky');
  const stage = document.getElementById('stage');
  const ctx = canvas.getContext('2d', { alpha: false });

  let W = 1;
  let H = 1;
  let dpr = 1;
  let cw = 7;
  let ch = 13;
  let atlas = null;
  let bgGrad = null;
  let vignette = null;

  const cam = { cx: 0, cy: 0, f: 1, dist: DIST, cy_: 1, sy_: 0, cp_: 1, sp_: 0 };

  function buildAtlas() {
    const cv = document.createElement('canvas');
    cv.width = cw * GLYPHS.length * dpr;
    cv.height = ch * COLORS.length * dpr;
    const c = cv.getContext('2d');
    c.scale(dpr, dpr);
    c.font = `${Math.round(ch * 0.9)}px ${FONT}`;
    c.textAlign = 'center';
    c.textBaseline = 'middle';
    for (let ci = 0; ci < COLORS.length; ci++) {
      c.fillStyle = COLORS[ci];
      for (let gi = 0; gi < GLYPHS.length; gi++) {
        c.fillText(GLYPHS[gi], gi * cw + cw / 2, ci * ch + ch / 2 + ch * 0.03);
      }
    }
    return { cv, fw: cv.width / GLYPHS.length, fh: cv.height / COLORS.length };
  }

  function glyph(gi, ci, x, y, alpha, sc) {
    if (alpha <= 0.02) return;
    ctx.globalAlpha = alpha > 1 ? 1 : alpha;
    const w = cw * (sc || 1);
    const h = ch * (sc || 1);
    ctx.drawImage(
      atlas.cv,
      gi * atlas.fw,
      ci * atlas.fh,
      atlas.fw,
      atlas.fh,
      Math.round(x - w / 2),
      Math.round(y - h / 2),
      w,
      h
    );
  }

  function resize() {
    const rect = stage.getBoundingClientRect();
    dpr = Math.min(window.devicePixelRatio || 1, 2);
    W = Math.max(1, Math.round(rect.width));
    H = Math.max(1, Math.round(rect.height));
    canvas.width = Math.round(W * dpr);
    canvas.height = Math.round(H * dpr);
    canvas.style.width = W + 'px';
    canvas.style.height = H + 'px';
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    const cell = clamp(H / 74, 6.4, 14);
    cw = Math.max(4, Math.round(cell * 0.64));
    ch = Math.max(9, Math.round(cell * 1.1));
    atlas = buildAtlas();

    cam.cx = W / 2;
    cam.cy = H * 0.455;
    cam.f = H * 1.7;

    bgGrad = ctx.createRadialGradient(
      W / 2,
      H * 0.02,
      0,
      W / 2,
      H * 0.42,
      Math.max(W, H) * 1.15
    );
    bgGrad.addColorStop(0, '#0b1722');
    bgGrad.addColorStop(0.42, '#060c12');
    bgGrad.addColorStop(1, '#020507');

    vignette = ctx.createRadialGradient(
      W / 2,
      H * 0.46,
      Math.min(W, H) * 0.2,
      W / 2,
      H * 0.52,
      Math.max(W, H) * 0.8
    );
    vignette.addColorStop(0, 'rgba(0,0,0,0)');
    vignette.addColorStop(1, 'rgba(0,0,0,0.6)');

    if (frozen && booted) frame(performance.now());
  }

  // ── scene ──────────────────────────────────────────────────
  const cone = (h) => RAD * Math.pow(1 - h, 1.03);

  let pts = []; // the tree
  let lights = []; // garland bulbs
  let tinsel = []; // gold spiral
  let baubles = []; // hanging ornaments
  let floorPts = []; // snow field
  let trackPts = []; // the toy-train track
  let skirtPts = []; // tree skirt
  let gifts = []; // wrapped boxes
  let bells = [];
  let figures = [];
  let cars = [];
  let sky = [];
  let snow = [];
  let smoke = [];

  function addPt(arr, x, y, z, g, c) {
    arr.push({ x, y, z, g, c });
  }

  function seg(out, A, B, step, ci, gi) {
    const len = Math.hypot(B[0] - A[0], B[1] - A[1], B[2] - A[2]);
    const n = clamp(Math.round(len / step), 2, 22);
    for (let k = 0; k <= n; k++) {
      const t = k / n;
      out.push({
        x: lerp(A[0], B[0], t),
        y: lerp(A[1], B[1], t),
        z: lerp(A[2], B[2], t),
        c: ci,
        g: gi,
      });
    }
  }

  function boxPts(out, cx, cy, cz, w, h, d, ci, gi) {
    const hw = w / 2;
    const hh = h / 2;
    const hd = d / 2;
    const v = [
      [cx - hw, cy - hh, cz - hd],
      [cx - hw, cy - hh, cz + hd],
      [cx - hw, cy + hh, cz - hd],
      [cx - hw, cy + hh, cz + hd],
      [cx + hw, cy - hh, cz - hd],
      [cx + hw, cy - hh, cz + hd],
      [cx + hw, cy + hh, cz - hd],
      [cx + hw, cy + hh, cz + hd],
    ];
    const edges = [
      [0, 1], [2, 3], [4, 5], [6, 7],
      [0, 2], [1, 3], [4, 6], [5, 7],
      [0, 4], [1, 5], [2, 6], [3, 7],
    ];
    for (const [a, b] of edges) seg(out, v[a], v[b], 0.015, ci, gi);
    return v;
  }

  function faceFill(out, cx, cy, cz, w, h, d, step, ci, gi) {
    const hw = w / 2;
    const hh = h / 2;
    const hd = d / 2;
    for (let y = -hh; y <= hh + 1e-9; y += step) {
      for (let x = -hw; x <= hw + 1e-9; x += step) {
        addPt(out, cx + x, cy + y, cz - hd, gi, ci);
        addPt(out, cx + x, cy + y, cz + hd, gi, ci);
      }
    }
  }

  function bellPoints(out, ci, s) {
    const RINGS = 6;
    for (let ring = 0; ring <= RINGS; ring++) {
      const t = ring / RINGS; // 0 = crown, 1 = rim
      const rad = (0.011 + 0.036 * Math.pow(t, 1.5)) * s;
      const y = (0.048 - 0.075 * t) * s;
      for (let i = 0; i < 10; i++) {
        const a = (i / 10) * TAU;
        addPt(out, Math.cos(a) * rad, y, Math.sin(a) * rad, GI['o'], ci);
      }
    }
    for (let i = 0; i < 7; i++) {
      const a = (i / 7) * TAU;
      addPt(out, Math.cos(a) * 0.047 * s, -0.03 * s, Math.sin(a) * 0.047 * s, GI['='], P.cream);
    }
    for (let i = 0; i < 5; i++) {
      const a = (i / 5) * TAU;
      addPt(
        out,
        Math.cos(a) * 0.012 * s,
        (0.058 + Math.sin(a) * 0.009) * s,
        Math.sin(a) * 0.012 * s,
        GI['.'],
        P.cream
      );
    }
    addPt(out, 0, -0.046 * s, 0, GI['*'], P.cream);
  }

  function spherePts(out, cx, cy, cz, r, ci, gi, n) {
    const GA = Math.PI * (1 + Math.sqrt(5));
    for (let i = 0; i < n; i++) {
      const k = i + 0.5;
      const phi = Math.acos(1 - (2 * k) / n);
      const theta = GA * k;
      addPt(
        out,
        cx + Math.sin(phi) * Math.cos(theta) * r,
        cy + Math.cos(phi) * r,
        cz + Math.sin(phi) * Math.sin(theta) * r,
        gi,
        ci
      );
    }
  }

  function wheel(out, cx, cy, cz, r, ci) {
    for (let i = 0; i < 10; i++) {
      const a = (i / 10) * TAU;
      addPt(out, cx + Math.cos(a) * r, cy + Math.sin(a) * r, cz, GI['o'], ci);
    }
    addPt(out, cx, cy, cz, GI['.'], P.cream);
  }

  function buildGift(angle, radius, size, rnd) {
    const tmp = [];
    const w = size * (0.85 + 0.45 * rnd());
    const h = size * (0.55 + 0.45 * rnd());
    const d = size * (0.85 + 0.45 * rnd());
    const hw = w / 2;
    const hh = h / 2;
    const hd = d / 2;
    const bodyCi = [P.red, P.cream, P.green, P.ice, P.gold][(rnd() * 5) | 0];
    const ribCi = rnd() < 0.5 ? P.cream : P.gold;

    boxPts(tmp, 0, 0, 0, w, h, d, bodyCi, GI['#']);
    // ribbon: top cross + side strips
    seg(tmp, [-hw, hh, 0], [hw, hh, 0], 0.012, ribCi, GI['=']);
    seg(tmp, [0, hh, -hd], [0, hh, hd], 0.012, ribCi, GI['=']);
    seg(tmp, [0, -hh, hd], [0, hh, hd], 0.014, ribCi, GI['|']);
    seg(tmp, [0, -hh, -hd], [0, hh, -hd], 0.014, ribCi, GI['|']);
    seg(tmp, [hw, -hh, 0], [hw, hh, 0], 0.014, ribCi, GI['|']);
    // bow
    tmp.push({ x: -w * 0.075, y: hh + 0.012, z: 0, c: P.gold, g: GI['o'] });
    tmp.push({ x: w * 0.075, y: hh + 0.012, z: 0, c: P.gold, g: GI['o'] });
    tmp.push({ x: 0, y: hh + 0.022, z: 0, c: P.cream, g: GI['*'] });

    const cx = Math.cos(angle) * radius;
    const cz = Math.sin(angle) * radius;
    const rot = angle + (rnd() - 0.5) * 0.9;
    const cr = Math.cos(rot);
    const sr = Math.sin(rot);
    const out = [];
    for (const q of tmp) {
      out.push({
        x: cx + q.x * cr - q.z * sr,
        y: BASE - 0.02 + hh + q.y,
        z: cz + q.x * sr + q.z * cr,
        c: q.c,
        g: q.g,
      });
    }
    return { pts: out, order: 0.42 + rnd() * 0.22 };
  }

  function buildEngine() {
    const out = [];
    // wheels
    for (const wx of [-0.055, 0.055]) {
      for (const wz of [-0.045, 0.045]) wheel(out, wx, 0.021, wz, 0.02, P.dark);
    }
    // body + cab
    boxPts(out, -0.015, 0.075, 0, 0.17, 0.052, 0.086, P.red, GI['#']);
    boxPts(out, -0.058, 0.116, 0, 0.052, 0.045, 0.086, P.brown, GI['#']);
    faceFill(out, -0.015, 0.075, 0, 0.165, 0.048, 0.086, 0.017, P.red, GI['=']);
    faceFill(out, -0.058, 0.116, 0, 0.048, 0.04, 0.086, 0.017, P.brown, GI['=']);
    // boiler
    for (let i = 0; i <= 8; i++) {
      const x = -0.05 + (i / 8) * 0.105;
      for (let k = 0; k < 10; k++) {
        const a = (k / 10) * TAU;
        addPt(out, x, 0.086 + Math.sin(a) * 0.028, Math.cos(a) * 0.03, GI['o'], P.gold);
      }
    }
    // chimney
    for (let i = 0; i < 5; i++) {
      addPt(out, 0.045, 0.112 + i * 0.011, 0, GI['|'], P.dark);
    }
    addPt(out, 0.045, 0.16, 0, GI['='], P.cream);
    // windows
    addPt(out, -0.058, 0.122, 0.046, GI['*'], P.gold);
    addPt(out, -0.058, 0.122, -0.046, GI['*'], P.gold);
    addPt(out, 0.02, 0.1, 0.046, GI['o'], P.gold);
    addPt(out, 0.02, 0.1, -0.046, GI['o'], P.gold);
    return out;
  }

  function buildCarriage(ci) {
    const out = [];
    for (const wx of [-0.045, 0.045]) {
      for (const wz of [-0.042, 0.042]) wheel(out, wx, 0.019, wz, 0.018, P.dark);
    }
    boxPts(out, 0, 0.072, 0, 0.15, 0.058, 0.082, ci, GI['#']);
    boxPts(out, 0, 0.108, 0, 0.158, 0.016, 0.09, P.red, GI['=']);
    faceFill(out, 0, 0.072, 0, 0.145, 0.05, 0.082, 0.017, ci, GI['=']);
    for (const wx of [-0.032, 0.032]) {
      addPt(out, wx, 0.075, 0.044, GI['*'], P.gold);
      addPt(out, wx, 0.075, -0.044, GI['*'], P.gold);
    }
    return out;
  }

  function buildSnowman(angle, radius) {
    const out = [];
    const cx = Math.cos(angle) * radius;
    const cz = Math.sin(angle) * radius;
    const g = GI['o'];
    spherePts(out, cx, BASE + 0.072, cz, 0.072, P.snow, g, 130);
    spherePts(out, cx, BASE + 0.163, cz, 0.054, P.snow, g, 95);
    spherePts(out, cx, BASE + 0.219, cz, 0.039, P.snow, g, 70);
    // face
    addPt(out, cx - 0.013, BASE + 0.228, cz + 0.035, GI['#'], P.dark);
    addPt(out, cx + 0.013, BASE + 0.228, cz + 0.035, GI['#'], P.dark);
    for (let i = 0; i < 3; i++) {
      addPt(out, cx, BASE + 0.223 - i * 0.004, cz + 0.038 + i * 0.008, GI['>'], P.orange);
    }
    // coal buttons
    for (let i = 0; i < 3; i++) {
      addPt(out, cx, BASE + 0.152 - i * 0.032, cz + 0.05 - i * 0.004, GI['#'], P.dark);
    }
    // scarf
    for (let i = 0; i < 12; i++) {
      const a = (i / 12) * TAU;
      addPt(out, cx + Math.cos(a) * 0.056, BASE + 0.193, cz + Math.sin(a) * 0.056, GI['='], P.red);
    }
    addPt(out, cx + 0.03, BASE + 0.17, cz + 0.045, GI['|'], P.red);
    addPt(out, cx + 0.036, BASE + 0.148, cz + 0.045, GI['|'], P.red);
    // top hat
    for (let i = 0; i < 10; i++) {
      const a = (i / 10) * TAU;
      addPt(out, cx + Math.cos(a) * 0.055, BASE + 0.254, cz + Math.sin(a) * 0.055, GI['-'], P.dark);
      addPt(out, cx + Math.cos(a) * 0.035, BASE + 0.3, cz + Math.sin(a) * 0.035, GI['-'], P.dark);
    }
    addPt(out, cx, BASE + 0.305, cz, GI['.'], P.dark);
    // twig arms
    seg(out, [cx - 0.05, BASE + 0.152, cz], [cx - 0.155, BASE + 0.215, cz + 0.012], 0.02, P.bark, GI['-']);
    seg(out, [cx + 0.05, BASE + 0.152, cz], [cx + 0.15, BASE + 0.22, cz - 0.012], 0.02, P.bark, GI['-']);
    return { pts: out, order: 0.55 };
  }

  function buildSantaFigure(angle, radius) {
    const out = [];
    const cx = Math.cos(angle) * radius;
    const cz = Math.sin(angle) * radius;
    const by = BASE + 0.002;
    // body
    for (let i = 0; i <= 6; i++) {
      const t = i / 6;
      const r = lerp(0.052, 0.026, t);
      const y = by + 0.018 + t * 0.104;
      for (let k = 0; k < 10; k++) {
        const a = (k / 10) * TAU;
        addPt(out, cx + Math.cos(a) * r, y, cz + Math.sin(a) * r, GI['#'], P.red);
      }
    }
    // belt
    for (let k = 0; k < 10; k++) {
      const a = (k / 10) * TAU;
      addPt(out, cx + Math.cos(a) * 0.049, by + 0.06, cz + Math.sin(a) * 0.049, GI['='], P.gold);
    }
    // head
    spherePts(out, cx, by + 0.155, cz, 0.027, P.skin, GI['o'], 50);
    addPt(out, cx - 0.009, by + 0.16, cz + 0.025, GI['#'], P.dark);
    addPt(out, cx + 0.009, by + 0.16, cz + 0.025, GI['#'], P.dark);
    // beard
    for (let i = 0; i < 34; i++) {
      const a = -Math.PI * 0.92 + (i / 33) * Math.PI * 1.84;
      addPt(
        out,
        cx + Math.cos(a) * 0.029,
        by + 0.147 + Math.sin(a) * 0.022,
        cz + 0.016 + Math.abs(Math.cos(a)) * 0.014,
        GI['o'],
        P.snow
      );
    }
    // hat
    for (let i = 0; i <= 4; i++) {
      const t = i / 4;
      const r = lerp(0.03, 0.007, t);
      const y = by + 0.176 + t * 0.05;
      for (let k = 0; k < 8; k++) {
        const a = (k / 8) * TAU;
        addPt(out, cx + Math.cos(a) * r, y, cz + Math.sin(a) * r, GI['#'], P.red);
      }
    }
    for (let k = 0; k < 10; k++) {
      const a = (k / 10) * TAU;
      addPt(out, cx + Math.cos(a) * 0.032, by + 0.178, cz + Math.sin(a) * 0.032, GI['='], P.snow);
    }
    addPt(out, cx, by + 0.232, cz, GI['o'], P.snow);
    // boots
    addPt(out, cx - 0.02, by + 0.004, cz + 0.012, GI['#'], P.dark);
    addPt(out, cx + 0.02, by + 0.004, cz + 0.012, GI['#'], P.dark);
    // arm + sack
    seg(out, [cx - 0.042, by + 0.112, cz], [cx + 0.055, by + 0.085, cz], 0.016, P.red, GI['#']);
    spherePts(out, cx + 0.078, by + 0.045, cz - 0.012, 0.04, P.gold, GI['o'], 55);
    return { pts: out, order: 0.58 };
  }

  function buildScene() {
    const rnd = mulberry32(0x5e3d91);
    pts = [];
    lights = [];
    tinsel = [];
    baubles = [];
    floorPts = [];
    trackPts = [];
    skirtPts = [];
    gifts = [];
    bells = [];
    figures = [];
    cars = [];
    sky = [];
    snow = [];
    smoke = [];

    const TIERS = 30;

    // ── 1. the trunk climbs out of the snow ──────────────────
    const TRUNK_SEG = 24;
    for (let i = 0; i <= TRUNK_SEG; i++) {
      const t = i / TRUNK_SEG;
      const y = lerp(BASE - 0.012, BASE + 0.95 * (TIP - BASE), t);
      const r = lerp(0.072, 0.008, Math.pow(t, 0.72));
      for (let k = 0; k < 9; k++) {
        const a = (k / 9) * TAU + i * 0.45;
        pts.push({
          x: Math.cos(a) * r,
          y,
          z: Math.sin(a) * r,
          g: GI[k % 3 === 0 ? '|' : k % 3 === 1 ? '.' : '#'],
          c: i % 3 === 0 ? P.bark : P.bark2,
          lit: 0.62 + 0.38 * Math.max(0, Math.cos(a - 2.2)),
          ph: rnd() * TAU,
          h: t * 0.5,
          a,
          order: 0.02 + 0.07 * t,
        });
      }
    }
    // root flare spreading into the snow
    for (let k = 0; k < 7; k++) {
      const a = (k / 7) * TAU + 0.3;
      for (let i = 0; i < 4; i++) {
        const t = i / 3;
        pts.push({
          x: Math.cos(a) * (0.05 + t * 0.08),
          y: BASE - 0.012 - t * 0.01,
          z: Math.sin(a) * (0.05 + t * 0.08),
          g: GI['.'],
          c: P.bark2,
          lit: 0.55,
          ph: rnd() * TAU,
          h: 0,
          a,
          order: 0.02,
        });
      }
    }

    // ── 2. branches break out around the trunk ───────────────
    for (let tier = 0; tier < TIERS; tier++) {
      const h = (tier + 0.5) / TIERS; // 0 = root, 1 = star
      const y0 = BASE + h * (TIP - BASE);
      const reach = cone(h);
      const arms = Math.max(4, Math.round(5 + 16 * Math.pow(1 - h, 0.7)));

      for (let b = 0; b < arms; b++) {
        const a0 = (b / arms) * TAU + tier * 2.39996;
        const rEnd = reach * (0.8 + 0.2 * rnd());
        const droop = 0.02 + 0.03 * rnd();
        const n = 4 + Math.round(7 * (1 - h * 0.6));

        for (let i = 0; i <= n; i++) {
          const t = i / n;
          const r = lerp(0.035, rEnd, Math.pow(t, 0.82));
          const a = a0 + (rnd() - 0.5) * 0.34 * (1 - t);
          const y = y0 - droop * t * t + (rnd() - 0.5) * 0.008;
          pts.push({
            x: Math.cos(a) * r,
            y,
            z: Math.sin(a) * r,
            g: (rnd() * GLYPHS.length) | 0,
            c: clamp(
              1 + Math.round((0.28 + 0.72 * t) * 3.6 + rnd() * 1.1),
              0,
              GREENS.length - 1
            ),
            lit: 0.55 + 0.45 * Math.max(0, Math.cos(a - 2.1)),
            ph: rnd() * TAU,
            h,
            a,
            order: 0.08 + 0.62 * (h * 0.985 + 0.015 * (a / TAU)),
          });
        }

        // side tufts give each spray some volume
        for (let k = 0; k < 2; k++) {
          const t = 0.45 + rnd() * 0.55;
          const r = lerp(0.035, rEnd, t) * (0.55 + rnd() * 0.5);
          const a = a0 + (rnd() - 0.5) * 0.7;
          pts.push({
            x: Math.cos(a) * r,
            y: y0 - droop * t + (rnd() - 0.5) * 0.02,
            z: Math.sin(a) * r,
            g: (rnd() * GLYPHS.length) | 0,
            c: (rnd() * 3) | 0,
            lit: 0.42 + 0.2 * rnd(),
            ph: rnd() * TAU,
            h,
            a,
            order: 0.08 + 0.62 * (h * 0.985 + 0.015 * (a / TAU)),
          });
        }
      }

      // darker interior so the silhouette still reads as a cone
      for (let i = 0; i < 8; i++) {
        const a = rnd() * TAU;
        const r = reach * (0.12 + 0.45 * rnd());
        pts.push({
          x: Math.cos(a) * r,
          y: y0 - 0.02 * rnd(),
          z: Math.sin(a) * r,
          g: (rnd() * GLYPHS.length) | 0,
          c: rnd() < 0.5 ? 0 : 1,
          lit: 0.35,
          ph: rnd() * TAU,
          h,
          a,
          order: 0.08 + 0.62 * (h * 0.985 + 0.015 * (a / TAU)),
        });
      }
    }

    // ── tinsel spiral ────────────────────────────────────────
    for (let i = 0; i < 460; i++) {
      const h = 0.07 + 0.9 * (i / 460);
      const a = i * 0.44 + 0.6;
      const r = cone(h) * 1.035;
      tinsel.push({
        x: Math.cos(a) * r,
        y: BASE + h * (TIP - BASE),
        z: Math.sin(a) * r,
        g: GI[i % 5 === 0 ? '*' : '.'],
        c: i % 7 === 0 ? P.cream : P.gold,
        ph: rnd() * TAU,
        order: 0.22 + h * 0.46,
      });
    }

    // ── garland lights ───────────────────────────────────────
    for (let tier = 0; tier < TIERS; tier++) {
      const h = (tier + 0.5) / TIERS;
      const n = h > 0.88 ? 1 : h > 0.7 ? 2 : h > 0.45 ? 3 : 4;
      for (let k = 0; k < n; k++) {
        const a = rnd() * TAU;
        const r = cone(h) * 1.01;
        lights.push({
          x: Math.cos(a) * r,
          y: BASE + h * (TIP - BASE),
          z: Math.sin(a) * r,
          c: LIGHT_KEYS[(rnd() * LIGHT_KEYS.length) | 0],
          ph: rnd() * TAU,
          sp: 0.7 + rnd() * 1.7,
          order: 0.1 + (1 - h) * 0.58,
        });
      }
    }

    // ── baubles ──────────────────────────────────────────────
    for (let i = 0; i < 34; i++) {
      const h = 0.06 + rnd() * 0.82;
      const a = rnd() * TAU;
      const r = cone(h) * 1.02;
      const pick = [P.red, P.gold, P.ice, 11, P.cream][(rnd() * 5) | 0];
      baubles.push({
        x: Math.cos(a) * r,
        y: BASE + h * (TIP - BASE) - 0.008,
        z: Math.sin(a) * r,
        ci: pick,
        hex: COLORS[pick],
        size: 0.026 + rnd() * 0.018,
        ph: rnd() * TAU,
        order: 0.34 + rnd() * 0.32,
      });
    }

    // ── tree skirt ───────────────────────────────────────────
    for (let ring = 0; ring < 3; ring++) {
      const rr = 0.16 + ring * 0.055;
      const n = 70 + ring * 16;
      for (let i = 0; i < n; i++) {
        const a = (i / n) * TAU;
        skirtPts.push({
          x: Math.cos(a) * rr,
          y: BASE - 0.005,
          z: Math.sin(a) * rr,
          g: GI[i % 3 === 0 ? '+' : '-'],
          c: ring === 1 ? P.gold : P.red,
          order: 0.6 + ring * 0.02,
        });
      }
    }

    // ── gifts ────────────────────────────────────────────────
    const giftAngles = [0.3, 0.95, 1.85, 2.5, 3.3, 4.0, 4.75, 5.5];
    for (let i = 0; i < giftAngles.length; i++) {
      gifts.push(
        buildGift(
          giftAngles[i] + (rnd() - 0.5) * 0.2,
          0.4 + rnd() * 0.2,
          0.075 + rnd() * 0.045,
          rnd
        )
      );
    }

    // ── toy train track ──────────────────────────────────────
    for (let i = 0; i < 240; i++) {
      const a = (i / 240) * TAU;
      for (const dr of [-0.032, 0.032]) {
        const r = TRACK_R + dr;
        trackPts.push({
          x: Math.cos(a) * r,
          y: BASE - 0.03,
          z: Math.sin(a) * r,
          c: P.rail,
          g: GI['='],
        });
      }
    }
    for (let i = 0; i < 92; i++) {
      const a = (i / 92) * TAU;
      for (let k = -2; k <= 2; k++) {
        const r = TRACK_R + k * 0.017;
        trackPts.push({
          x: Math.cos(a) * r,
          y: BASE - 0.038,
          z: Math.sin(a) * r,
          c: P.dark,
          g: GI['|'],
        });
      }
    }

    // ── train ────────────────────────────────────────────────
    cars = [
      { pts: buildEngine(), off: 0 },
      { pts: buildCarriage(P.green), off: -0.26 },
      { pts: buildCarriage(P.ice), off: -0.44 },
    ];

    // ── bells ────────────────────────────────────────────────
    const bellH = [0.26, 0.4, 0.54, 0.64];
    for (let i = 0; i < bellH.length; i++) {
      const h = bellH[i] + rnd() * 0.03;
      const a = i * 1.9 + 0.7;
      const r = cone(h) * 1.02 + 0.012;
      const bp = [];
      bellPoints(bp, i % 2 ? P.gold : P.red, 0.6);
      bells.push({
        x: Math.cos(a) * r,
        y: BASE + h * (TIP - BASE) - 0.055,
        z: Math.sin(a) * r,
        pts: bp,
        ph: rnd() * TAU,
        sp: 0.9 + rnd() * 0.6,
        order: 0.56 + i * 0.035,
        drop: 0.055,
      });
    }

    // ── snowman + santa standing on the snow ────────────────
    figures.push(buildSnowman(2.35, 0.72));
    figures.push(buildSantaFigure(-0.55, 0.66));

    // ── snow field ───────────────────────────────────────────
    const STEP = 0.032;
    for (let gx = -32; gx <= 32; gx++) {
      for (let gz = -32; gz <= 32; gz++) {
        const x = gx * STEP;
        const z = gz * STEP;
        const rr = Math.hypot(x, z);
        if (rr > 0.99 || rr < 0.11) continue;
        if (rnd() < 0.42) continue;
        floorPts.push({
          x,
          y: BASE - 0.028,
          z,
          a: (0.2 + 0.6 * Math.pow(1 - rr / 0.99, 1.4)) * (0.45 + rnd() * 0.7),
          ph: rnd() * TAU,
        });
      }
    }

    for (let i = 0; i < 180; i++) {
      sky.push({
        nx: rnd(),
        ny: rnd(),
        r: rnd() < 0.86 ? 1 : 1.7,
        a: 0.15 + rnd() * 0.6,
        ph: rnd() * TAU,
        sp: 0.5 + rnd() * 1.8,
      });
    }

    for (let i = 0; i < 100; i++) {
      snow.push({
        nx: rnd(),
        ny: rnd(),
        a: 0.1 + rnd() * 0.45,
        r: rnd() < 0.7 ? 1 : 1.6,
        ph: rnd() * TAU,
        sp: 0.4 + rnd() * 1.5,
      });
    }
  }

  // ── ascii sprites (santa + bells) ──────────────────────────
  const SANTA_ROWS = [
    '  a a    a a              ___',
    '  a a    a a             /ggg\\',
    '  bbb    bbb            |fffff|',
    '  bob    bob            | w w |',
    '  bbb    bbb    rrrrr   |rrrrr|',
    '   b      b    rrrrrrr  |rrrrr|',
    '  nnn    nnn   rrrrrrr  \'kkkkk\'',
  ];
  const SANTA_LEGEND = {
    a: '#fff3d6',
    b: '#dd9d63',
    n: '#8a542f',
    o: '#222f39',
    r: '#ff5a70',
    g: '#ffd166',
    f: '#ffd7ae',
    w: '#ffffff',
    k: '#2b3a46',
  };
  const BELL_ROWS = [' ___ ', ' /ggg\\', '|ggg|', ' \\ggg/', '  \\_/', '   w  '];
  const BELL_LEGEND = { g: '#ffc857', w: '#fff6e0' };

  const SPRITES = {};

  function makeSprite(rows, legend, px) {
    const cols = rows.reduce((m, r) => Math.max(m, r.length), 0);
    const cv = document.createElement('canvas');
    cv.width = Math.max(1, Math.round(cols * px));
    cv.height = Math.max(1, Math.round(rows.length * px));
    const c = cv.getContext('2d');
    c.font = `${Math.round(px * 1.02)}px ${FONT}`;
    c.textAlign = 'center';
    c.textBaseline = 'middle';
    for (let y = 0; y < rows.length; y++) {
      const row = rows[y];
      for (let x = 0; x < row.length; x++) {
        const chr = row[x];
        if (chr === ' ') continue;
        const col = legend[chr];
        if (!col) continue;
        c.fillStyle = col;
        c.fillText(chr, x * px + px / 2, y * px + px * 0.52);
      }
    }
    return { cv, cols, rows: rows.length };
  }

  function buildSprites() {
    const px = 14 * dpr;
    SPRITES.santa = makeSprite(SANTA_ROWS, SANTA_LEGEND, px);
    SPRITES.bell = makeSprite(BELL_ROWS, BELL_LEGEND, px);
  }

  // ── projection ─────────────────────────────────────────────
  const S0 = { x: 0, y: 0, d: 1 };

  function project(x, y, z, out) {
    const o = out || S0;
    const x1 = x * cam.cy_ - z * cam.sy_;
    const z1 = x * cam.sy_ + z * cam.cy_;
    const y1 = y * cam.cp_ + z1 * cam.sp_;
    const d = z1 * cam.cp_ - y * cam.sp_ + cam.dist;
    const s = cam.f / d;
    o.x = cam.cx + x1 * s;
    o.y = cam.cy - y1 * s;
    o.d = d;
    return o;
  }

  const depthAlpha = (d) =>
    clamp(1.06 - ((d - (cam.dist - 0.72)) / 1.35) * 0.78, 0.18, 1);

  // ── draw queue ─────────────────────────────────────────────
  const recs = [];
  let rn = 0;

  function rec() {
    let r = recs[rn];
    if (!r) r = recs[rn] = {};
    rn++;
    return r;
  }

  function qGlyph(d, x, y, gi, ci, a, sc) {
    if (a <= 0.02) return;
    const r = rec();
    r.k = 0;
    r.d = d;
    r.x = x;
    r.y = y;
    r.gi = gi;
    r.ci = ci;
    r.a = a;
    r.sc = sc || 1;
  }

  function qGlow(d, x, y, sz, col, a) {
    if (a <= 0.012) return;
    const r = rec();
    r.k = 1;
    r.d = d;
    r.x = x;
    r.y = y;
    r.sz = sz;
    r.spr = glow(col);
    r.a = a;
  }

  function qDot(d, x, y, sz, col, a) {
    if (a <= 0.012) return;
    const r = rec();
    r.k = 2;
    r.d = d;
    r.x = x;
    r.y = y;
    r.sz = sz;
    r.col = col;
    r.a = a;
  }

  function qSprite(d, x, y, w, h, spr, a, rot, flip) {
    if (a <= 0.02) return;
    const r = rec();
    r.k = 3;
    r.d = d;
    r.x = x;
    r.y = y;
    r.w = w;
    r.h = h;
    r.spr = spr.cv;
    r.a = a;
    r.rot = rot || 0;
    r.flip = !!flip;
  }

  function paintRecs() {
    for (let i = 0; i < recs.length; i++) {
      const r = recs[i];
      if (r.k === 0) {
        glyph(r.gi, r.ci, r.x, r.y, r.a, r.sc);
      } else if (r.k === 1) {
        ctx.globalCompositeOperation = 'lighter';
        ctx.globalAlpha = r.a > 1 ? 1 : r.a;
        ctx.drawImage(r.spr, r.x - r.sz / 2, r.y - r.sz / 2, r.sz, r.sz);
        ctx.globalCompositeOperation = 'source-over';
      } else if (r.k === 2) {
        ctx.globalAlpha = r.a > 1 ? 1 : r.a;
        ctx.fillStyle = r.col;
        ctx.beginPath();
        ctx.arc(r.x, r.y, r.sz, 0, TAU);
        ctx.fill();
      } else if (r.rot || r.flip) {
        ctx.save();
        ctx.translate(r.x, r.y);
        if (r.rot) ctx.rotate(r.rot);
        if (r.flip) ctx.scale(-1, 1);
        ctx.globalAlpha = r.a > 1 ? 1 : r.a;
        ctx.drawImage(r.spr, -r.w / 2, -r.h / 2, r.w, r.h);
        ctx.restore();
      } else {
        ctx.globalAlpha = r.a > 1 ? 1 : r.a;
        ctx.drawImage(r.spr, r.x - r.w / 2, r.y - r.h / 2, r.w, r.h);
      }
    }
    ctx.globalAlpha = 1;
  }

  // ── object placement helpers ───────────────────────────────
  function carTransform(theta) {
    const cx = Math.cos(theta) * TRACK_R;
    const cz = Math.sin(theta) * TRACK_R;
    const yawC = theta + Math.PI / 2;
    return { cx, cz, co: Math.cos(yawC), si: Math.sin(yawC) };
  }

  function santaAt(t) {
    const a = 1.1 - t * 0.3;
    return {
      x: Math.cos(a) * 1.0,
      y: 0.28 + 0.09 * Math.sin(t * 0.42),
      z: Math.sin(a) * 1.0,
    };
  }

  // ── queue: tree ────────────────────────────────────────────
  let visCount = 0;
  let lightCount = 0;
  let propCount = 0;

  function qTree(p) {
    for (let i = 0; i < pts.length; i++) {
      const q = pts[i];
      if (q.order > p) continue;
      const s = project(q.x, q.y, q.z, S0);
      if (s.d < 0.3) continue;
      const k = p - q.order;
      let a = depthAlpha(s.d) * (q.lit === undefined ? 1 : q.lit);
      if (k < 0.03) a *= 0.22 + 26 * k;
      if (q.g % 3 === 0) a *= 0.88 + 0.12 * Math.sin(elapsed * 2.2 + q.ph);

      if (k < 0.006) {
        qGlyph(s.d, s.x, s.y, q.g, ACCENT, 0.95, 1);
        qGlow(s.d, s.x, s.y, cw * 2.4, '#d8ffe4', 0.35);
      } else {
        qGlyph(s.d, s.x, s.y, q.g, q.c, a, 1);
      }
      visCount++;
    }

    // tinsel
    for (let i = 0; i < tinsel.length; i++) {
      const q = tinsel[i];
      if (q.order > p) continue;
      const s = project(q.x, q.y, q.z, S0);
      if (s.d < 0.3) continue;
      const tw = 0.55 + 0.45 * Math.sin(elapsed * 2.6 + q.ph);
      qGlyph(s.d, s.x, s.y, q.g, q.c, depthAlpha(s.d) * tw * 0.85, 1);
    }

    // baubles
    for (let i = 0; i < baubles.length; i++) {
      const b = baubles[i];
      if (b.order > p) continue;
      const s = project(b.x, b.y, b.z, S0);
      if (s.d < 0.3) continue;
      const pulse = 0.72 + 0.28 * Math.sin(elapsed * 1.8 + b.ph);
      const size = (cam.f / s.d) * b.size;
      qGlow(s.d, s.x, s.y, size * 6.5, b.hex, 0.5 * pulse);
      qGlyph(s.d, s.x, s.y, GI['o'], b.ci, depthAlpha(s.d), 1);
      qGlyph(s.d, s.x - size * 0.18, s.y - size * 0.3, GI['.'], ACCENT, 0.7 * pulse, 0.8);
    }

    // skirt
    for (let i = 0; i < skirtPts.length; i++) {
      const q = skirtPts[i];
      if (q.order > p) continue;
      const s = project(q.x, q.y, q.z, S0);
      if (s.d < 0.3) continue;
      qGlyph(s.d, s.x, s.y, q.g, q.c, depthAlpha(s.d) * 0.75, 1);
    }

    // garland bulbs
    for (let i = 0; i < lights.length; i++) {
      const l = lights[i];
      if (l.order > p) continue;
      lightCount++;
      if (!lightsOn) continue;
      const s = project(l.x, l.y, l.z, S0);
      if (s.d < 0.3) continue;
      const pulse = 0.5 + 0.5 * Math.sin(elapsed * l.sp + l.ph);
      const size = cw * (2.6 + 2.4 * pulse) * (cam.dist / s.d);
      qGlow(s.d, s.x, s.y, size, LIGHT_HEX[l.c], depthAlpha(s.d) * (0.42 + 0.5 * pulse));
      qDot(s.d, s.x, s.y, Math.max(1.2, cw * 0.4 * (cam.dist / s.d)), LIGHT_HEX[l.c], 0.95);
      qGlyph(s.d, s.x, s.y, GI['.'], ACCENT, 0.9, 1);
    }
  }

  // ── queue: gifts, bells, train, santa ─────────────────────
  function qProps(p) {
    // gifts
    if (propsOn) {
      for (let i = 0; i < gifts.length; i++) {
        const g = gifts[i];
        if (p < g.order) continue;
        const fade = clamp((p - g.order) / 0.06, 0, 1);
        propCount++;
        for (let j = 0; j < g.pts.length; j++) {
          const q = g.pts[j];
          const s = project(q.x, q.y, q.z, S0);
          if (s.d < 0.3) continue;
          qGlyph(s.d, s.x, s.y, q.g, q.c, depthAlpha(s.d) * fade * 0.95, 1);
        }
      }

      // snowman + standing santa
      for (let i = 0; i < figures.length; i++) {
        const f = figures[i];
        if (p < f.order) continue;
        const fade = clamp((p - f.order) / 0.06, 0, 1);
        propCount++;
        for (let j = 0; j < f.pts.length; j++) {
          const q = f.pts[j];
          const s = project(q.x, q.y, q.z, S0);
          if (s.d < 0.3) continue;
          qGlyph(s.d, s.x, s.y, q.g, q.c, depthAlpha(s.d) * fade * 0.95, 1);
        }
      }

      // bells
      for (let i = 0; i < bells.length; i++) {
        const b = bells[i];
        if (p < b.order) continue;
        const fade = clamp((p - b.order) / 0.06, 0, 1);
        propCount++;
        for (let k = 0; k < 3; k++) {
          const s = project(b.x, b.y + 0.03 + b.drop * (0.3 + k * 0.4), b.z, S0);
          if (s.d < 0.3) continue;
          qGlyph(s.d, s.x, s.y, GI[':'], P.gold, depthAlpha(s.d) * fade * 0.7, 1);
        }
        const sway = Math.sin(elapsed * b.sp + b.ph) * 0.14;
        const cs = Math.cos(sway);
        const sn = Math.sin(sway);
        for (let j = 0; j < b.pts.length; j++) {
          const q = b.pts[j];
          const rx = q.x * cs - q.y * sn;
          const ry = q.x * sn + q.y * cs;
          const s = project(b.x + rx, b.y + ry, b.z + q.z, S0);
          if (s.d < 0.3) continue;
          qGlyph(s.d, s.x, s.y, q.g, q.c, depthAlpha(s.d) * fade * 0.95, 1);
        }
        const s = project(b.x, b.y - 0.01, b.z, S0);
        if (s.d > 0.3) {
          qGlow(s.d, s.x, s.y, (cam.f / s.d) * 0.11, '#ffd27a', 0.3 * fade);
        }
      }

      // train
      if (p >= 0.72 && cars.length) {
        const fade = clamp((p - 0.72) / 0.08, 0, 1);
        const base = elapsed * TRAIN_SPEED;
        for (let c = 0; c < cars.length; c++) {
          const car = cars[c];
          const t = carTransform(base + car.off);
          propCount++;
          for (let j = 0; j < car.pts.length; j++) {
            const q = car.pts[j];
            const wx = t.cx + q.x * t.co - q.z * t.si;
            const wz = t.cz + q.x * t.si + q.z * t.co;
            const s = project(wx, BASE + 0.05 + q.y, wz, S0);
            if (s.d < 0.35) continue;
            qGlyph(s.d, s.x, s.y, q.g, q.c, depthAlpha(s.d) * fade, 1);
          }
          if (c === 0) {
            // headlight + its spill on the snow
            const t2 = carTransform(base + car.off);
            const hx = t2.cx + 0.105 * t2.co;
            const hz = t2.cz + 0.105 * t2.si;
            const s = project(hx, BASE + 0.1, hz, S0);
            if (s.d > 0.35) {
              qGlow(s.d, s.x, s.y, cw * 7, '#ffe6a8', 0.55 * fade);
              const gs = project(hx * 1.06, BASE - 0.028, hz * 1.06, S0);
              qGlow(gs.d, gs.x, gs.y, cw * 10, '#ffcf7a', 0.2 * fade);
            }
          }
        }
      }

      // santa + reindeer
      if (p >= SANTA_ORDER && SPRITES.santa) {
        const fade = clamp((p - SANTA_ORDER) / 0.08, 0, 1);
        propCount++;
        const pos = santaAt(elapsed);
        const s = project(pos.x, pos.y, pos.z, S0);
        if (s.d > 0.35) {
          const px = s.x;
          const py = s.y;
          const pd = s.d;
          const ahead = santaAt(elapsed + 0.05);
          const s2 = project(ahead.x, ahead.y, ahead.z, S0);
          const flip = s2.x > px;

          const w = Math.min((cam.f / pd) * 0.85, H * 0.42);
          const h = (w * SPRITES.santa.rows) / SPRITES.santa.cols;

          // sparkle trail
          for (let k = 1; k <= 16; k++) {
            const back = santaAt(elapsed - k * 0.085);
            const ts = project(back.x, back.y, back.z, S0);
            if (ts.d < 0.35) continue;
            const f = 1 - k / 18;
                          qGlow(ts.d, ts.x, ts.y, cw * 3.2 * f, '#ffcf8a', 0.2 * f * fade);
            if (k % 3 === 0) {
              qGlyph(ts.d, ts.x, ts.y, GI['.'], P.gold, 0.5 * f * fade, 1);
            }
          }

          qGlow(pd, px, py, w * 1.35, '#ffb56b', 0.24 * fade);
          qSprite(
            pd,
            px,
            py,
            w,
            h,
            SPRITES.santa,
            fade,
            Math.sin(elapsed * 3.4) * 0.02,
            flip
          );
        }
      }
    }

    // smoke from the chimney (always sorted with the scene)
    for (let i = 0; i < smoke.length; i++) {
      const f = smoke[i];
      const life = 1 - f.age / f.life;
      if (life <= 0) continue;
      const s = project(f.x, f.y, f.z, S0);
      if (s.d < 0.35) continue;
      const size = cw * (2 + (1 - life) * 9);
      qGlow(s.d, s.x, s.y, size, '#dfe9f5', 0.26 * life * life);
      qGlyph(s.d, s.x, s.y, GI['o'], P.cream, 0.45 * life, 1);
    }
  }

  // ── backdrop ───────────────────────────────────────────────
  function drawSky(t) {
    ctx.fillStyle = '#cfe6ff';
    for (let i = 0; i < sky.length; i++) {
      const s = sky[i];
      const tw = 0.5 + 0.5 * Math.sin(t * s.sp + s.ph);
      ctx.globalAlpha = s.a * (0.35 + 0.65 * tw);
      ctx.fillRect(s.nx * W, s.ny * H * 0.86, s.r, s.r);
    }
    ctx.globalAlpha = 1;
  }

  function drawGlowAt(x, y, size, color, alpha) {
    ctx.globalCompositeOperation = 'lighter';
    ctx.globalAlpha = alpha;
    ctx.drawImage(glow(color), x - size / 2, y - size / 2, size, size);
    ctx.globalCompositeOperation = 'source-over';
    ctx.globalAlpha = 1;
  }

  function drawBackdrop(p) {
    const g = project(0, BASE - 0.02, 0);
    const size = (cam.f / g.d) * 2.2;
    drawGlowAt(g.x, g.y, size, '#2f7a4d', 0.2 * clamp(p * 1.6, 0, 1));
    drawGlowAt(g.x, g.y, size * 0.85, '#ffcf7a', 0.07 * clamp((p - 0.5) * 2, 0, 1));

    const a = project(0, (TIP + BASE) / 2, 0);
    const asz = (cam.f / a.d) * 1.25;
    drawGlowAt(a.x, a.y, asz, '#2f8a55', 0.09 * clamp(p * 2.2, 0, 1));
  }

  function drawFloor(p) {
    if (p < 0.34) return;
    const fade = clamp((p - 0.34) / 0.16, 0, 1);
    ctx.fillStyle = '#a9c8dc';
    for (let i = 0; i < floorPts.length; i++) {
      const f = floorPts[i];
      const s = project(f.x, f.y, f.z, S0);
      if (s.d < 0.3) continue;
      const a = f.a * fade * (0.62 + 0.38 * Math.sin(elapsed * 1.1 + f.ph));
      if (a < 0.012) continue;
      ctx.globalAlpha = a;
      const sz = Math.max(1, 1.8 * (cam.dist / s.d));
      ctx.fillRect(s.x, s.y, sz, sz);
    }
    ctx.globalAlpha = 1;
  }

  function drawTrack(p) {
    if (p < 0.58) return;
    const fade = clamp((p - 0.58) / 0.12, 0, 1);
    for (let i = 0; i < trackPts.length; i++) {
      const q = trackPts[i];
      const s = project(q.x, q.y, q.z, S0);
      if (s.d < 0.3) continue;
      qGlyph(s.d, s.x, s.y, q.g, q.c, depthAlpha(s.d) * fade * 0.8, 1);
    }
  }

  function drawStar(p) {
    if (p < 0.66) return;
    const k = clamp((p - 0.66) / 0.06, 0, 1);
    const s = project(0, TIP + 0.075, 0);
    const tw = 0.84 + 0.16 * Math.sin(elapsed * 2.6) + 0.05 * Math.sin(elapsed * 7.1);
    const unit = (cam.f / s.d) * 0.042;
    const spr = glow('#ffe9a8');

    ctx.globalCompositeOperation = 'lighter';

    const halo = unit * 4.6 * tw * k;
    ctx.globalAlpha = 0.72;
    ctx.drawImage(spr, s.x - halo / 2, s.y - halo / 2, halo, halo);

    ctx.strokeStyle = rgba('#fff6cf', 0.85 * k);
    ctx.lineCap = 'round';
    for (let i = 0; i < 8; i++) {
      const a = (i * Math.PI) / 4 + elapsed * 0.1;
      const long = i % 2 === 0 ? 1 : 0.54;
      const R = unit * 2.15 * tw * long;
      ctx.lineWidth = unit * 0.26 * long;
      ctx.beginPath();
      ctx.moveTo(s.x - Math.cos(a) * R, s.y - Math.sin(a) * R);
      ctx.lineTo(s.x + Math.cos(a) * R, s.y + Math.sin(a) * R);
      ctx.stroke();
    }

    ctx.globalAlpha = 1;
    ctx.fillStyle = rgba('#fffbe8', 0.96 * k);
    ctx.beginPath();
    ctx.arc(s.x, s.y, Math.max(1.3, unit * 0.7 * tw), 0, TAU);
    ctx.fill();
    ctx.globalCompositeOperation = 'source-over';
  }

  function drawPaused() {
    const txt = 'paused · space / click to play';
    const fs = Math.max(10, Math.round(ch * 0.95));
    ctx.font = `${fs}px ${FONT}`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    const bw = ctx.measureText(txt).width + fs * 2;
    const y = H - fs * 2.2;
    ctx.fillStyle = 'rgba(6,12,16,0.78)';
    ctx.fillRect(W / 2 - bw / 2, y - fs, bw, fs * 2);
    ctx.strokeStyle = 'rgba(125,240,165,0.32)';
    ctx.lineWidth = 1;
    ctx.strokeRect(W / 2 - bw / 2, y - fs, bw, fs * 2);
    ctx.fillStyle = 'rgba(200,236,216,0.9)';
    ctx.fillText(txt, W / 2, y);
    ctx.textAlign = 'start';
    ctx.textBaseline = 'alphabetic';
  }

  function drawSnow(t) {
    ctx.fillStyle = '#e6f4ff';
    for (let i = 0; i < snow.length; i++) {
      const f = snow[i];
      const ny = (f.ny + t * f.sp * 0.016) % 1;
      const nx = (f.nx + Math.sin(t * 0.25 + f.ph) * 0.012 + 1) % 1;
      ctx.globalAlpha = f.a;
      ctx.fillRect(nx * W, ny * H, f.r, f.r);
    }
    ctx.globalAlpha = 1;
  }

  // ── state ──────────────────────────────────────────────────
  let elapsed = 0;
  let prog = 0;
  let paused = false;
  let built = false;
  let builtAt = 0;
  let yaw = 0.55;
  let pitch = PITCH;
  let spin = 0.16;
  let lightsOn = true;
  let propsOn = true;
  let last = 0;
  let rafId = 0;
  let lastTick = 0;
  let typing = 0;
  let lastVis = 0;
  let frozen = false;
  let booted = false;
  let puffTimer = 0.4;

  const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  if (reduce) spin = 0.05;

  const clockEl = document.getElementById('clock');
  const rotEl = document.getElementById('rot');
  const lightsEl = document.getElementById('lights');
  const lettersEl = document.getElementById('letters');
  const propsEl = document.getElementById('props');
  const rateEl = document.getElementById('rate');
  const stateEl = document.getElementById('state');
  const pctEl = document.getElementById('pct');
  const barEl = document.getElementById('barFill');

  let hudAcc = 0;

  function updateHud(dt, force) {
    hudAcc += dt;
    if (hudAcc < 0.08 && !force) return;
    hudAcc = 0;
    clockEl.textContent = 't ' + elapsed.toFixed(2) + 's';
    const deg = (((yaw * 180) / Math.PI) % 360 + 360) % 360;
    rotEl.textContent = deg.toFixed(2) + '°';
    lettersEl.textContent = visCount.toLocaleString('en-US');
    lightsEl.textContent = lightCount;
    propsEl.textContent = propCount;
    rateEl.textContent = paused ? '0' : Math.round(clamp(typing, 0, 260));
    stateEl.textContent = built ? 'built ✓' : paused ? 'paused' : 'running';
    pctEl.textContent = Math.round(prog * 100) + '%';
    barEl.style.width = (prog * 100).toFixed(2) + '%';
  }

  // ── smoke ──────────────────────────────────────────────────
  function updateSmoke(dt) {
    if (!paused && prog > 0.7 && propsOn) {
      puffTimer -= dt;
      if (puffTimer <= 0) {
        puffTimer = 0.85;
        const t = carTransform(elapsed * TRAIN_SPEED + cars[0].off);
        smoke.push({
          x: t.cx + 0.045 * t.co,
          y: BASE + 0.05 + 0.17,
          z: t.cz + 0.045 * t.si,
          age: 0,
          life: 2.1 + Math.random() * 0.7,
          ph: Math.random() * TAU,
        });
      }
    }
    for (let i = smoke.length - 1; i >= 0; i--) {
      const f = smoke[i];
      f.age += dt;
      f.y += dt * 0.1;
      f.x += Math.sin(f.age * 2 + f.ph) * dt * 0.02;
      if (f.age > f.life) smoke.splice(i, 1);
    }
  }

  // ── frame ──────────────────────────────────────────────────
  function frame(now) {
    const dt = last ? Math.min(0.05, (now - last) / 1000) : 1 / 60;
    last = now;

    if (!paused) {
      elapsed += dt;
      yaw += dt * (spin + 0.02 * Math.sin(elapsed * 0.2));
    }
    prog = clamp(elapsed / DURATION, 0, 1);
    pitch = PITCH + 0.03 * Math.sin(elapsed * 0.13);

    if (prog >= 1 && !built) {
      built = true;
      builtAt = elapsed;
      lightCount = lights.length;
    }
    if (built && !paused && !frozen && elapsed - builtAt > 9) reset();

    cam.cy_ = Math.cos(yaw);
    cam.sy_ = Math.sin(yaw);
    cam.cp_ = Math.cos(pitch);
    cam.sp_ = Math.sin(pitch);

    visCount = 0;
    lightCount = 0;
    propCount = 0;

    updateSmoke(dt);

    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.fillStyle = bgGrad;
    ctx.fillRect(0, 0, W, H);

    drawSky(elapsed);
    drawBackdrop(prog);
    drawFloor(prog);

    rn = 0;
    drawTrack(prog);
    qTree(prog);
    qProps(prog);
    recs.length = rn;
    recs.sort((a, b) => b.d - a.d);
    paintRecs();

    drawStar(prog);

    ctx.fillStyle = vignette;
    ctx.fillRect(0, 0, W, H);
    drawSnow(elapsed);

    if (built) {
      const f = clamp((elapsed - builtAt - 6) / 2, 0, 1);
      if (f > 0) {
        ctx.fillStyle = `rgba(3,6,9,${f.toFixed(3)})`;
        ctx.fillRect(0, 0, W, H);
      }
    }

    // typing rate = new glyphs per second (smoothed)
    const inst = dt > 0 ? (visCount - lastVis) / dt : 0;
    typing += (Math.max(0, inst) - typing) * Math.min(1, dt * 2.5);
    lastVis = visCount;

    updateHud(dt, frozen);
    syncCode();
    lastTick = performance.now();
    if (paused && !frozen) drawPaused();
    if (frozen) {
      paintLines(prog);
      return;
    }
    rafId = requestAnimationFrame(frame);
  }

  function reset() {
    elapsed = 0;
    prog = 0;
    built = false;
    builtAt = 0;
    yaw = 0.55;
    typing = 0;
    lastVis = 0;
    lightCount = 0;
    propCount = 0;
    smoke.length = 0;
    puffTimer = 0.4;
    activeLine = -1;
    if (codeBody) codeBody.scrollTop = 0;
    paintLines(0);
  }

  // ── code panel ─────────────────────────────────────────────
  const CODE = String.raw`// tree.js — an ascii diorama that builds itself while the code runs
// space pause · R rebuild · ← → turn · L lights · P props

const CELL  =  9;                 // px per glyph cell
const CAM   =  3.05;              // camera distance
const FOCAL =  1.68;              // focal length × viewport height
const PITCH =  0.38;              // camera looking down at the diorama
const TIP   =  0.52;              // y of the star
const BASE  = -0.46;              // y of the snow line
const RAD   =  0.45;              // radius of the tree at the base
const TRACK =  0.90;              // radius of the toy-train circle

const TAU = Math.PI * 2;
const rnd = mulberry32(0x5e3d91);
const GLYPHS = [..."01{}[]()<>/\\*+=-:;|~^%#&?oO."];

// cone: height 0..1 → radius
const cone = (h) => RAD * Math.pow(1 - h, 1.03);

// one sprig of needles at spiral angle a
function sprig(h, a, j) {
  const r = cone(h) * (0.87 + 0.13 * Math.sqrt(j));
  return [Math.cos(a) * r, BASE + h * (TIP - BASE), Math.sin(a) * r];
}

// ── 1. trunk first, then branches ────────────────────────
const tree = [];
for (let i = 0; i <= 24; i++) {
  const t = i / 24;                       // grows out of the snow
  const r = lerp(0.055, 0.006, Math.pow(t, 0.75));
  tree.push({ ...trunkPoint(t, r), order: 0.02 + 0.13 * t });
}

for (let tier = 0; tier < 30; tier++) {
  const h = (tier + 0.5) / 30;
  const arms = 5 + 16 * Math.pow(1 - h, 0.7);
  for (let b = 0; b < arms; b++) {
    const a0 = (b / arms) * TAU + tier * 2.39996;
    for (let i = 0; i <= 8; i++) {
      const [x, y, z] = sprig(h, a0, i / 8);
      tree.push({ x, y, z, g: pick(GLYPHS), order: 0.16 + h * 0.58 });
    }
  }
}

// ── 2. tinsel + baubles ──────────────────────────────────
for (let i = 0; i < 460; i++) {
  const h = 0.07 + 0.9 * (i / 460);
  const [x, y, z] = sprig(h, i * 0.44, 1.035);   // gold spiral
  tinsel.push({ x, y, z, g: pick("..o*"), glow: h });
}

// ── 3. gifts around the base ─────────────────────────────
const GIFT = ["#e04a5f", "#f4e3c1", "#ffc857", "#4fc27a"];
for (let i = 0; i < 8; i++) {
  const a = (i / 8) * TAU + rnd() * 0.3;
  gifts.push(box(a, 0.34 + rnd() * 0.22, 0.09 + rnd() * 0.05));
}

// ── 4. the toy train ─────────────────────────────────────
for (let i = 0; i < 240; i++) {
  const a = (i / 240) * TAU;
  rails.push(ring(a, TRACK - 0.03), ring(a, TRACK + 0.03));
}

cars.forEach((car, i) => {
  const theta = elapsed * 0.42 + i * 0.24;       // ← the orbit
  const cx = Math.cos(theta) * TRACK;
  const cz = Math.sin(theta) * TRACK;
  draw(car, cx, cz, theta + Math.PI / 2);
});

// ── 5. santa + reindeer ──────────────────────────────────
const t = elapsed * 0.30;
const sleigh = {
  x: Math.cos(-t) * 1.05,
  y: 0.66 + 0.14 * Math.sin(elapsed * 0.42),
  z: Math.sin(-t) * 1.05,
};
sprite(SANTA, sleigh, 0.62);                     // ascii canvas, billboarded

// ── camera ───────────────────────────────────────────────
let yaw = 0.55;
const pitch = PITCH + 0.03 * Math.sin(elapsed * 0.13);

function project(q) {
  const cy = Math.cos(yaw), sy = Math.sin(yaw);
  const cp = Math.cos(pitch), sp = Math.sin(pitch);
  const x1 = q.x * cy - q.z * sy;
  const z1 = q.x * sy + q.z * cy;
  const y1 = q.y * cp + z1 * sp;
  const d  = z1 * cp - q.y * sp + CAM;
  const s  = FOCAL * H / d;
  return { x: W / 2 + x1 * s, y: H * 0.5 - y1 * s, d, s };
}

// far glyphs dim first → the diorama reads as a volume
const depthAlpha = (d) =>
  clamp(1.02 - ((d - (CAM - 0.62)) / 1.25) * 0.62, 0.26, 1);

// ── build loop ───────────────────────────────────────────
function frame(now) {
  const dt = Math.min(0.05, (now - last) / 1000);
  t += dt;
  yaw += dt * 0.16;
  const p = clamp(elapsed / 42, 0, 1);           // ← build progress

  ctx.fillStyle = skyGradient();
  ctx.fillRect(0, 0, W, H);
  drawSky(t);
  drawFloor(floorPts, p);
  drawTrack(p);

  // painter's algorithm: far → near
  const vis = tree.filter((q) => q.order < p);
  vis.sort((a, b) => project(b).d - project(a).d);

  for (const q of vis) {
    const s = project(q);
    glyph(ctx, q.g, s.x, s.y, depthAlpha(s.d));  // one drawImage
  }

  drawProps(p, t);                               // gifts · bells · train
  drawSleigh(t, p);                              // santa + sparkle trail
  drawStar(project(star), t, p);
  drawSnow(t);
  hud(t, p, vis.length);
  requestAnimationFrame(frame);
}`.split('\n');

  const linesEl = document.getElementById('lines');
  const codeBody = document.getElementById('codeBody');
  let lineEls = [];
  let starts = [];
  let totalW = 0;
  let activeLine = -1;

  function esc(s) {
    return s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
  }

  function highlight(line) {
    const re =
      /(\/\/.*$)|('(?:[^'\\]|\\.)*'|"(?:[^"\\]|\\.)*")|\b(const|let|for|if|else|return|function|new|of|in|while|true|false|null|typeof)\b|\b(\d+(?:\.\d+)?)\b|([A-Za-z_$][\w$]*)(?=\s*\()|(=>|[{}()[\]\];,.])/g;
    let out = '';
    let at = 0;
    let m;
    while ((m = re.exec(line))) {
      if (m.index > at) out += esc(line.slice(at, m.index));
      const cls = m[1] ? 'c' : m[2] ? 's' : m[3] ? 'k' : m[4] ? 'n' : m[5] ? 'f' : 'p';
      out += `<span class="${cls}">${esc(m[0])}</span>`;
      at = m.index + m[0].length;
      if (re.lastIndex === m.index) re.lastIndex++;
    }
    if (at < line.length) out += esc(line.slice(at));
    return out;
  }

  function weightOf(line) {
    const s = line.trim();
    if (!s) return 0.22;
    if (s.startsWith('//')) return 0.55;
    if (/\bfor \(/.test(s) || /\.push\(|\.filter\(|\.sort\(|drawStar|drawProps|drawSleigh/.test(s)) {
      return 7;
    }
    if (s === '}' || s === '};') return 0.5;
    return 1;
  }

  function renderCode() {
    const frag = document.createDocumentFragment();
    for (let i = 0; i < CODE.length; i++) {
      const li = document.createElement('li');
      const tx = document.createElement('span');
      tx.className = 'tx';
      tx.innerHTML = highlight(CODE[i]) || '&nbsp;';
      li.appendChild(tx);
      frag.appendChild(li);
    }
    linesEl.appendChild(frag);
    lineEls = Array.from(linesEl.children);
    activeLine = -1;

    starts = [];
    totalW = 0;
    for (let i = 0; i < CODE.length; i++) {
      starts.push(totalW);
      totalW += weightOf(CODE[i]);
    }
  }

  function indexFor(p) {
    const target = p * totalW;
    let lo = 0;
    let hi = starts.length - 1;
    while (lo < hi) {
      const mid = (lo + hi + 1) >> 1;
      if (starts[mid] <= target) lo = mid;
      else hi = mid - 1;
    }
    return lo;
  }

  function paintLines(p) {
    const idx = p >= 1 ? CODE.length - 1 : indexFor(p);
    if (idx === activeLine) return;
    activeLine = idx;
    for (let i = 0; i < lineEls.length; i++) {
      const el = lineEls[i];
      el.classList.toggle('done', i < idx || p >= 1);
      el.classList.toggle('now', i === idx && p < 1);
    }
    const li = lineEls[idx];
    if (li && codeBody) {
      const top = li.offsetTop - linesEl.offsetTop;
      const want = top - codeBody.clientHeight * 0.42;
      if (Math.abs(codeBody.scrollTop - want) > 18) {
        codeBody.scrollTop = Math.max(0, want);
      }
    }
  }

  let codeAcc = 0;
  function syncCode() {
    codeAcc += 1;
    if (codeAcc % 3) return; // ~20 Hz is plenty
    paintLines(prog);
  }

  // ── input ──────────────────────────────────────────────────
  window.addEventListener('keydown', (e) => {
    if (e.code === 'Space') {
      paused = !paused;
      e.preventDefault();
    } else if (e.key === 'r' || e.key === 'R') {
      reset();
    } else if (e.key === 'ArrowLeft') {
      yaw -= 0.14;
      e.preventDefault();
    } else if (e.key === 'ArrowRight') {
      yaw += 0.14;
      e.preventDefault();
    } else if (e.key === 'l' || e.key === 'L') {
      lightsOn = !lightsOn;
    } else if (e.key === 'p' || e.key === 'P') {
      propsOn = !propsOn;
    }
  });

  stage.addEventListener('pointerdown', () => {
    paused = !paused;
  });

  // small demo helper: xmas.seek(40) jumps into the build
  window.xmas = {
    seek(seconds) {
      elapsed = clamp(seconds, 0, DURATION - 0.05);
      built = false;
      lastVis = 0;
      typing = 0;
    },
    rebuild: reset,
  };

  // ── boot ───────────────────────────────────────────────────
  function boot() {
    const params = new URLSearchParams(location.search);
    const at = parseFloat(params.get('t'));
    if (!isNaN(at)) elapsed = clamp(at, 0, DURATION - 0.05);
    if (params.has('pause')) paused = true;
    if (params.has('freeze')) {
      paused = true;
      frozen = true;
    }
    resize();
    buildSprites();
    buildScene();
    renderCode();
    paintLines(0);
    booted = true;
    if (typeof ResizeObserver === 'function') {
      new ResizeObserver(() => {
        resize();
      }).observe(stage);
    } else {
      window.addEventListener('resize', resize);
    }
    if (frozen) frame(performance.now());
    else rafId = requestAnimationFrame(frame);

    // watchdog: if the browser pauses rAF (background tab, dropped frame),
    // nudge the loop back to life instead of leaving a still image
    setInterval(() => {
      if (frozen || paused || document.hidden) return;
      if (performance.now() - lastTick > 500) {
        cancelAnimationFrame(rafId);
        last = 0;
        rafId = requestAnimationFrame(frame);
      }
    }, 500);
  }

  boot();
})();
