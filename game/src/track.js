// Turbo Tiki Kart — track definitions and spline geometry.
// Each track is a closed Catmull-Rom loop through control points. We sample it
// densely once; every kart's race progress is its nearest sample index, which
// gives lap counting, live positions and the AI racing line for free.
'use strict';

const TRACKS = [
  {
    id: 'lagoon', name: 'Lagoon Loop', sub: 'Palm beach · easy bends',
    grass: '#3ecf5a', grassDark: '#34b84e', sand: '#ffe3a3', water: '#19b8e6',
    road: '#4a4f5e', roadEdge: '#ffffff', deco: 'palm',
    width: 150,
    points: [
      [0, -620], [520, -560], [860, -300], [820, 60], [1020, 330], [760, 640],
      [300, 560], [60, 820], [-420, 760], [-760, 460], [-560, 80], [-880, -240], [-560, -560]
    ]
  },
  {
    id: 'jungle', name: 'Jungle Twist', sub: 'Rainforest · tight S-curves',
    grass: '#1fae54', grassDark: '#189a47', sand: '#c9e88a', water: '#0e8fbf',
    road: '#5a4632', roadEdge: '#ffd94d', deco: 'tree',
    width: 138,
    points: [
      [0, -680], [430, -620], [640, -330], [330, -90], [640, 180], [980, 120],
      [920, 520], [470, 700], [120, 470], [-180, 760], [-640, 640], [-880, 260],
      [-560, -40], [-900, -380], [-520, -680]
    ]
  },
  {
    id: 'neon', name: 'Neon Bay City', sub: 'Night city · fast straights',
    grass: '#123a5e', grassDark: '#0e3150', sand: '#1d5f8a', water: '#0a2a4a',
    road: '#2b2f45', roadEdge: '#ff4fd8', deco: 'lamp',
    width: 146,
    points: [
      [-700, -520], [0, -640], [700, -520], [980, -120], [700, 160], [980, 520],
      [420, 740], [-60, 520], [-520, 740], [-980, 420], [-760, 0], [-980, -320]
    ]
  }
];

function catmull(p0, p1, p2, p3, t) {
  const t2 = t * t, t3 = t2 * t;
  return [
    0.5 * ((2 * p1[0]) + (-p0[0] + p2[0]) * t + (2 * p0[0] - 5 * p1[0] + 4 * p2[0] - p3[0]) * t2 + (-p0[0] + 3 * p1[0] - 3 * p2[0] + p3[0]) * t3),
    0.5 * ((2 * p1[1]) + (-p0[1] + p2[1]) * t + (2 * p0[1] - 5 * p1[1] + 4 * p2[1] - p3[1]) * t2 + (-p0[1] + 3 * p1[1] - 3 * p2[1] + p3[1]) * t3)
  ];
}

// Deterministic pseudo-random so decorations/coins are identical every run.
function seededRand(seed) {
  let s = seed >>> 0;
  return () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; };
}

function buildTrack(def) {
  const pts = def.points, n = pts.length, per = 26, samples = [];
  for (let i = 0; i < n; i++) {
    const p0 = pts[(i - 1 + n) % n], p1 = pts[i], p2 = pts[(i + 1) % n], p3 = pts[(i + 2) % n];
    for (let j = 0; j < per; j++) {
      const [x, y] = catmull(p0, p1, p2, p3, j / per);
      samples.push({ x, y, tx: 0, ty: 0, nx: 0, ny: 0, curve: 0 });
    }
  }
  const m = samples.length;
  let length = 0;
  for (let i = 0; i < m; i++) {
    const a = samples[i], b = samples[(i + 1) % m], c = samples[(i - 1 + m) % m];
    let dx = b.x - c.x, dy = b.y - c.y;
    const d = Math.hypot(dx, dy) || 1; dx /= d; dy /= d;
    a.tx = dx; a.ty = dy; a.nx = -dy; a.ny = dx;
    length += Math.hypot(b.x - a.x, b.y - a.y);
  }
  for (let i = 0; i < m; i++) {
    const a = samples[i], b = samples[(i + 8) % m];
    a.curve = Math.abs(Math.atan2(b.ty, b.tx) - Math.atan2(a.ty, a.tx));
    if (a.curve > Math.PI) a.curve = 2 * Math.PI - a.curve;
  }
  // World bounds for the minimap.
  let minX = 1e9, minY = 1e9, maxX = -1e9, maxY = -1e9;
  for (const s of samples) {
    minX = Math.min(minX, s.x); maxX = Math.max(maxX, s.x);
    minY = Math.min(minY, s.y); maxY = Math.max(maxY, s.y);
  }
  return { def, samples, length, bounds: { minX, minY, maxX, maxY } };
}

// Nearest sample to (x,y), searching a window around a hint index (karts move
// continuously, so the window search is both fast and lap-safe).
function nearestSample(track, x, y, hint) {
  const m = track.samples.length;
  let best = hint, bestD = Infinity;
  for (let k = -40; k <= 60; k++) {
    const i = ((hint + k) % m + m) % m, s = track.samples[i];
    const d = (s.x - x) * (s.x - x) + (s.y - y) * (s.y - y);
    if (d < bestD) { bestD = d; best = i; }
  }
  return { index: best, dist: Math.sqrt(bestD) };
}

function sampleAt(track, index, lateral) {
  const m = track.samples.length;
  const s = track.samples[((Math.round(index) % m) + m) % m];
  return { x: s.x + s.nx * lateral, y: s.y + s.ny * lateral, angle: Math.atan2(s.ty, s.tx), sample: s };
}

// Decorations scattered off-track, plus coin rows and item-box rows on it.
function buildProps(track) {
  const rnd = seededRand(track.def.id.length * 7919 + 13);
  const m = track.samples.length, half = track.def.width / 2;
  const deco = [];
  for (let i = 0; i < 260; i++) {
    const s = track.samples[Math.floor(rnd() * m)];
    const side = rnd() < 0.5 ? -1 : 1;
    const off = half + 46 + rnd() * 330;
    const x = s.x + s.nx * side * off + (rnd() - 0.5) * 90;
    const y = s.y + s.ny * side * off + (rnd() - 0.5) * 90;
    // keep clear of every part of the road, not just the nearest control stretch
    let clear = true;
    for (let k = 0; k < m; k += 6) {
      const q = track.samples[k];
      if ((q.x - x) * (q.x - x) + (q.y - y) * (q.y - y) < (half + 34) * (half + 34)) { clear = false; break; }
    }
    if (clear) deco.push({ x, y, s: 0.75 + rnd() * 0.7, kind: Math.floor(rnd() * 3), rot: rnd() * 6.28 });
  }
  const coins = [];
  for (let row = 0; row < 9; row++) {
    const base = Math.floor((row + 0.35) * m / 9);
    const lat = (rnd() - 0.5) * half * 0.9;
    for (let j = 0; j < 5; j++) {
      const p = sampleAt(track, base + j * 4, lat);
      coins.push({ x: p.x, y: p.y, taken: false, phase: rnd() * 6.28 });
    }
  }
  const boxes = [];
  for (let row = 0; row < 5; row++) {
    const base = Math.floor((row + 0.62) * m / 5);
    for (const lat of [-half * 0.55, 0, half * 0.55]) {
      const p = sampleAt(track, base, lat);
      boxes.push({ x: p.x, y: p.y, active: true, timer: 0, phase: rnd() * 6.28 });
    }
  }
  return { deco, coins, boxes };
}
