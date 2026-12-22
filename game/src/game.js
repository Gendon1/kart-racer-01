// Turbo Tiki Kart — race logic: 8 karts, 3 laps, items, drift boost.
// Player drives with WASD/arrows; AI follows the spline racing line with
// per-driver skill and gentle rubber-banding so races stay close and winnable.
'use strict';

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
const W = 1280, H = 720, LAPS = 3;

const g = {
  screen: 'menu',           // menu | countdown | race | finish
  track: null, props: null, karts: [], shells: [], particles: [],
  cam: { x: 0, y: 0, zoom: 0.92 },
  time: 0, raceTime: 0, countdown: 0, lastBeep: 9,
  selectedTrack: 0, paused: false, message: '', messageT: 0,
  finishOrder: [], best: JSON.parse(localStorage.getItem('tiki-best') || '{}')
};
const keys = {};
let lastTs = 0;

function makeKart(id, track) {
  // Grid: 2 columns behind the start line, player starts 8th for a fun climb.
  const row = Math.floor(id / 2), col = id % 2;
  const slot = id === 0 ? 7 : id - 1;
  const sRow = Math.floor(slot / 2), sCol = slot % 2;
  const p = sampleAt(track, -14 - sRow * 11, (sCol === 0 ? -1 : 1) * track.def.width * 0.24);
  return {
    id, isPlayer: id === 0, x: p.x, y: p.y, vx: 0, vy: 0, angle: p.angle,
    sampleIdx: ((-14 - sRow * 11) % track.samples.length + track.samples.length) % track.samples.length,
    progress: -14 - sRow * 11, lap: 1, finished: false, finishTime: 0,
    item: null, coins: 0, boostT: 0, shieldT: 0, magnetT: 0, spinT: 0, spinAngle: 0,
    drift: 0, driftDir: 0, offTrack: false, skill: 0.9 + ((id * 37) % 10) / 55,
    lane: (col === 0 ? -1 : 1) * (18 + (id * 13) % 26), wobble: id * 1.7
  };
}

function startRace(trackIdx) {
  g.selectedTrack = trackIdx;
  g.track = buildTrack(TRACKS[trackIdx]);
  g.props = buildProps(g.track);
  g.karts = RACERS.map((_, i) => makeKart(i, g.track));
  g.shells = []; g.particles = []; g.finishOrder = [];
  g.raceTime = 0; g.countdown = 3.6; g.lastBeep = 9; g.paused = false;
  g.screen = 'countdown';
  g.message = ''; g.messageT = 0;
  const p = g.karts[0];
  g.cam.x = p.x; g.cam.y = p.y;
}

function player() { return g.karts[0]; }

function standings() {
  return [...g.karts].sort((a, b) =>
    (b.finished - a.finished) || (a.finished ? a.finishTime - b.finishTime : b.progress - a.progress));
}
function playerPlace() { return standings().indexOf(player()) + 1; }

function giveItem(k) {
  const place = standings().indexOf(k) + 1;
  const roll = Math.random();
  if (place >= 6) k.item = roll < 0.55 ? 'rocket' : roll < 0.8 ? 'magnet' : 'shield';
  else if (place <= 2) k.item = roll < 0.5 ? 'coconut' : roll < 0.8 ? 'shield' : 'magnet';
  else k.item = ['rocket', 'coconut', 'shield', 'magnet'][Math.floor(roll * 4)];
  if (k.isPlayer) Sound.item();
}

function useItem(k) {
  if (!k.item || k.finished) return;
  const item = k.item; k.item = null;
  if (item === 'rocket') {
    k.boostT = Math.max(k.boostT, 1.6);
    if (k.isPlayer) Sound.boost();
    burst(k.x, k.y, '#ff8a00', 16, 160);
  } else if (item === 'shield') {
    k.shieldT = 6;
    if (k.isPlayer) Sound.shield();
  } else if (item === 'magnet') {
    k.magnetT = 6;
    if (k.isPlayer) Sound.item();
  } else if (item === 'coconut') {
    const back = k.angle + Math.PI;
    g.shells.push({
      x: k.x + Math.cos(back) * 44, y: k.y + Math.sin(back) * 44,
      vx: Math.cos(back) * 60 + k.vx * 0.25, vy: Math.sin(back) * 60 + k.vy * 0.25,
      owner: k.id, life: 14
    });
    if (k.isPlayer) Sound.bump();
  }
}

function burst(x, y, color, count, speed) {
  for (let i = 0; i < count; i++) {
    const a = Math.random() * 6.28, v = (0.3 + Math.random() * 0.7) * speed;
    g.particles.push({
      x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v,
      r: 3 + Math.random() * 6, color, life: 0.55, maxLife: 0.55
    });
  }
}

function showMessage(msg, dur) { g.message = msg; g.messageT = dur || 1.8; }

function updateKart(k, dt) {
  const track = g.track, half = track.def.width / 2;
  const near = nearestSample(track, k.x, k.y, k.sampleIdx);
  const m = track.samples.length;
  let delta = near.index - k.sampleIdx;
  if (delta > m / 2) delta -= m;
  if (delta < -m / 2) delta += m;
  k.progress += delta;
  k.sampleIdx = near.index;
  k.offTrack = near.dist > half - 6;
  const newLap = Math.floor(k.progress / m) + 1;
  if (newLap > k.lap && !k.finished) {
    k.lap = newLap;
    if (k.lap > LAPS) {
      k.finished = true; k.finishTime = g.raceTime;
      g.finishOrder.push(k.id);
      if (k.isPlayer) {
        Sound.fanfare();
        const prev = g.best[track.def.id];
        if (!prev || g.raceTime < prev) {
          g.best[track.def.id] = g.raceTime;
          localStorage.setItem('tiki-best', JSON.stringify(g.best));
        }
        setTimeout(() => { if (g.screen === 'race') g.screen = 'finish'; }, 1400);
      }
    } else if (k.isPlayer) {
      Sound.lap();
      showMessage(k.lap === LAPS ? 'FINAL LAP!' : `LAP ${k.lap} / ${LAPS}`, 1.6);
    }
  }

  // Steering input: player from keys, AI from the racing line.
  let throttle = 0, steer = 0, wantDrift = false;
  const speed = Math.hypot(k.vx, k.vy);
  if (k.spinT > 0) {
    k.spinT -= dt; k.spinAngle += dt * 14;
    k.vx *= Math.pow(0.12, dt); k.vy *= Math.pow(0.12, dt);
  } else if (g.screen === 'race') {
    if (k.isPlayer) {
      throttle = (keys.up ? 1 : 0) - (keys.down ? 0.65 : 0);
      steer = (keys.right ? 1 : 0) - (keys.left ? 1 : 0);
      wantDrift = keys.drift && steer !== 0 && speed > 230;
    } else if (!k.finished) {
      const look = 26 + speed * 0.055;
      const laneWobble = Math.sin(g.time * 0.35 + k.wobble) * 16;
      const target = sampleAt(track, k.sampleIdx + look, k.lane + laneWobble);
      let diff = Math.atan2(target.y - k.y, target.x - k.x) - k.angle;
      while (diff > Math.PI) diff -= 2 * Math.PI;
      while (diff < -Math.PI) diff += 2 * Math.PI;
      steer = Math.max(-1, Math.min(1, diff * 2.4));
      const curveAhead = track.samples[(k.sampleIdx + 30) % m].curve;
      throttle = curveAhead > 0.55 && speed > 330 ? 0.25 : 1;
      if (k.item && Math.random() < dt * 0.22) useItem(k);
    } else {
      throttle = 0.4;
      const target = sampleAt(track, k.sampleIdx + 30, k.lane);
      let diff = Math.atan2(target.y - k.y, target.x - k.x) - k.angle;
      while (diff > Math.PI) diff -= 2 * Math.PI;
      while (diff < -Math.PI) diff += 2 * Math.PI;
      steer = Math.max(-1, Math.min(1, diff * 2.4));
    }
  }

  // Drift: hold steer + drift to slide, release for a boost.
  if (wantDrift) {
    if (k.drift === 0) k.driftDir = steer;
    k.drift = Math.min(1.4, k.drift + dt);
  } else if (k.drift > 0) {
    if (k.drift > 0.45) {
      k.boostT = Math.max(k.boostT, 0.55 + k.drift * 0.5);
      if (k.isPlayer) Sound.boost();
      burst(k.x, k.y, '#4dd8ff', 12, 130);
    }
    k.drift = 0;
  }
  const drifting = k.drift > 0;
  if (drifting && Math.random() < 0.75)
    g.particles.push({
      x: k.x - Math.cos(k.angle) * 26, y: k.y - Math.sin(k.angle) * 26,
      vx: -k.vx * 0.15, vy: -k.vy * 0.15, r: 6 + Math.random() * 7,
      color: k.drift > 0.9 ? '#ff8a00' : '#e8f6ff', life: 0.4, maxLife: 0.4
    });

  // Physics: velocity split into forward/lateral, lateral grip bleeds off.
  const fx = Math.cos(k.angle), fy = Math.sin(k.angle);
  let fwd = k.vx * fx + k.vy * fy;
  let lat = -k.vx * fy + k.vy * fx;
  const rubber = k.isPlayer ? 1 : rubberBand(k);
  let top = (k.isPlayer ? 472 : 440 * k.skill * rubber);
  if (k.offTrack) top *= 0.52;
  if (k.boostT > 0) { top = 640; k.boostT -= dt; }
  if (throttle > 0) fwd += 430 * throttle * dt * (fwd < top ? 1 : 0.15);
  else if (throttle < 0) fwd += 520 * throttle * dt;
  fwd -= fwd * (k.offTrack ? 1.15 : 0.32) * dt;
  if (fwd > top) fwd -= (fwd - top) * 2.2 * dt;
  fwd = Math.max(-150, fwd);
  const turnRate = (drifting ? 3.15 : 2.35) * Math.min(1, Math.abs(fwd) / 190 + 0.12);
  k.angle += steer * turnRate * dt * (fwd < 0 ? -1 : 1);
  lat *= Math.pow(drifting ? 0.55 : 0.0001, dt);
  const nfx = Math.cos(k.angle), nfy = Math.sin(k.angle);
  k.vx = nfx * fwd - nfy * lat;
  k.vy = nfy * fwd + nfx * lat;
  k.x += k.vx * dt;
  k.y += k.vy * dt;
  k.speed = Math.hypot(k.vx, k.vy);
  if (k.shieldT > 0) k.shieldT -= dt;
  if (k.magnetT > 0) k.magnetT -= dt;
}

function rubberBand(k) {
  const gap = player().progress - k.progress;   // samples; + means AI behind
  return Math.max(0.93, Math.min(1.075, 1 + gap * 0.00016));
}

function collideKarts() {
  for (let i = 0; i < g.karts.length; i++)
    for (let j = i + 1; j < g.karts.length; j++) {
      const a = g.karts[i], b = g.karts[j];
      const dx = b.x - a.x, dy = b.y - a.y, d = Math.hypot(dx, dy);
      if (d > 0 && d < 52) {
        const push = (52 - d) / 2, ux = dx / d, uy = dy / d;
        a.x -= ux * push; a.y -= uy * push;
        b.x += ux * push; b.y += uy * push;
        const rel = (b.vx - a.vx) * ux + (b.vy - a.vy) * uy;
        if (rel < 0) {
          a.vx += ux * rel * 0.55; a.vy += uy * rel * 0.55;
          b.vx -= ux * rel * 0.55; b.vy -= uy * rel * 0.55;
          if ((a.isPlayer || b.isPlayer) && Math.abs(rel) > 90) Sound.bump();
        }
      }
    }
}

function updatePickups(dt) {
  for (const box of g.props.boxes) {
    if (!box.active) { box.timer -= dt; if (box.timer <= 0) box.active = true; continue; }
    for (const k of g.karts) {
      if (k.item || k.finished) continue;
      if (Math.hypot(k.x - box.x, k.y - box.y) < 46) {
        box.active = false; box.timer = 6;
        giveItem(k);
        burst(box.x, box.y, '#4dd8ff', 10, 120);
        break;
      }
    }
  }
  for (const coin of g.props.coins) {
    if (coin.taken) continue;
    for (const k of g.karts) {
      const d = Math.hypot(k.x - coin.x, k.y - coin.y);
      if (k.magnetT > 0 && d < 190 && d > 1) {
        coin.x += (k.x - coin.x) * dt * 5;
        coin.y += (k.y - coin.y) * dt * 5;
      }
      if (d < 42) {
        coin.taken = true; k.coins++;
        if (k.isPlayer) { Sound.coin(); if (k.coins % 10 === 0) { k.boostT = Math.max(k.boostT, 0.8); showMessage('10 COINS = BOOST!', 1.4); } }
        burst(coin.x, coin.y, '#ffd400', 6, 90);
        break;
      }
    }
  }
  for (const s of g.shells) {
    s.x += s.vx * dt; s.y += s.vy * dt;
    s.vx *= Math.pow(0.35, dt); s.vy *= Math.pow(0.35, dt);
    s.life -= dt;
    for (const k of g.karts) {
      if (k.id === s.owner || k.spinT > 0 || k.finished) continue;
      if (Math.hypot(k.x - s.x, k.y - s.y) < 40) {
        s.life = 0;
        if (k.shieldT > 0) { k.shieldT = 0; burst(k.x, k.y, '#4dd8ff', 14, 150); }
        else {
          k.spinT = 1.15; k.spinAngle = 0;
          burst(k.x, k.y, '#ffffff', 14, 150);
          if (k.isPlayer) { Sound.slip(); showMessage('COCONUT HIT!', 1.4); }
        }
        break;
      }
    }
  }
  g.shells = g.shells.filter(s => s.life > 0);
}

function update(dt) {
  g.time += dt;
  if (g.messageT > 0) g.messageT -= dt;
  for (const p of g.particles) { p.x += p.vx * dt; p.y += p.vy * dt; p.life -= dt; }
  g.particles = g.particles.filter(p => p.life > 0);
  if (g.screen === 'menu' || g.paused) { Sound.engine(0, false); return; }

  if (g.screen === 'countdown') {
    g.countdown -= dt;
    const c = Math.ceil(g.countdown);
    if (c !== g.lastBeep && c >= 0) { g.lastBeep = c; Sound.beep(c === 0); }
    if (g.countdown <= 0) { g.screen = 'race'; showMessage('GO!', 0.9); }
  }
  if (g.screen === 'race') g.raceTime += dt;
  for (const k of g.karts) updateKart(k, dt);
  collideKarts();
  if (g.screen === 'race') updatePickups(dt);

  const p = player();
  const lookX = p.x + p.vx * 0.32, lookY = p.y + p.vy * 0.32;
  g.cam.x += (lookX - g.cam.x) * Math.min(1, dt * 4.5);
  g.cam.y += (lookY - g.cam.y) * Math.min(1, dt * 4.5);
  Sound.engine(Math.min(1, (p.speed || 0) / 560), g.screen === 'race');
}

// ---- HUD, menus, input, main loop ----

function fmtTime(t) {
  const m = Math.floor(t / 60), s = t - m * 60;
  return `${m}:${s.toFixed(1).padStart(4, '0')}`;
}
const ORD = ['1st', '2nd', '3rd', '4th', '5th', '6th', '7th', '8th'];

function panel(x, y, w, h, fill) {
  ctx.fillStyle = fill || 'rgba(8,32,48,.82)';
  rr(ctx, x, y, w, h, 16); ctx.fill();
  ctx.lineWidth = 3; ctx.strokeStyle = 'rgba(255,255,255,.35)'; ctx.stroke();
}

function drawHUD() {
  const p = player(), place = playerPlace();
  // Position + lap, top left, huge.
  panel(18, 16, 238, 104);
  text(ctx, ORD[place - 1], 82, 58, 58, place === 1 ? '#ffd400' : '#ffffff', 'center', 'rgba(0,0,0,.35)');
  text(ctx, 'of 8', 152, 72, 24, '#bfe9ff', 'left');
  text(ctx, `LAP ${Math.min(p.lap, LAPS)}/${LAPS}`, 137, 104, 27, '#7dffb0');
  // Time + coins, top centre.
  panel(516, 16, 248, 62);
  text(ctx, fmtTime(g.raceTime), 640, 40, 34, '#ffffff');
  text(ctx, `★ ${p.coins} coins`, 640, 66, 19, '#ffd400');
  // Item slot, top right.
  panel(1030, 16, 232, 104);
  text(ctx, 'ITEM  [SPACE]', 1146, 40, 19, '#bfe9ff');
  if (p.item) {
    text(ctx, ITEMS[p.item].icon, 1078, 86, 42, '#fff');
    text(ctx, ITEMS[p.item].label, 1178, 88, 18, ITEMS[p.item].color === '#8a5a34' ? '#ffcf9e' : ITEMS[p.item].color);
  } else {
    text(ctx, '— empty —', 1146, 86, 24, 'rgba(255,255,255,.55)');
  }
  if (p.shieldT > 0) text(ctx, '🛡️ SHIELD ON', 1146, 140, 22, '#4dd8ff', 'center', 'rgba(0,0,0,.4)');
  if (p.magnetT > 0) text(ctx, '🧲 MAGNET ON', 1146, p.shieldT > 0 ? 168 : 140, 22, '#ff8aa5', 'center', 'rgba(0,0,0,.4)');
  // Speedometer, bottom right.
  const kmh = Math.round((p.speed || 0) * 0.36);
  panel(1052, 598, 210, 104);
  text(ctx, String(kmh), 1118, 648, 56, p.boostT > 0 ? '#ff8a00' : '#ffffff', 'center', 'rgba(0,0,0,.35)');
  text(ctx, 'km/h', 1196, 664, 20, '#bfe9ff', 'left');
  if (p.drift > 0.1) {
    ctx.fillStyle = 'rgba(255,255,255,.25)'; rr(ctx, 1072, 684, 170, 10, 5); ctx.fill();
    ctx.fillStyle = p.drift > 0.45 ? '#ff8a00' : '#4dd8ff';
    rr(ctx, 1072, 684, 170 * Math.min(1, p.drift / 1.4), 10, 5); ctx.fill();
  }
  drawMinimap();
  drawStandings();
  if (g.messageT > 0)
    text(ctx, g.message, W / 2, 196, 64, '#ffd400', 'center', 'rgba(90,40,0,.85)');
  if (p.offTrack && g.screen === 'race')
    text(ctx, 'OFF TRACK!', W / 2, 640, 30, '#ff8a5c', 'center', 'rgba(0,0,0,.5)');
}

function drawMinimap() {
  const b = g.track.bounds, mw = 196, mh = 168, x = 18, y = H - mh - 18;
  panel(x, y, mw, mh, 'rgba(8,32,48,.72)');
  const sx = (mw - 28) / (b.maxX - b.minX), sy = (mh - 28) / (b.maxY - b.minY);
  const sc = Math.min(sx, sy);
  const ox = x + mw / 2 - (b.minX + b.maxX) / 2 * sc;
  const oy = y + mh / 2 - (b.minY + b.maxY) / 2 * sc;
  ctx.beginPath();
  g.track.samples.forEach((s, i) => {
    const px = ox + s.x * sc, py = oy + s.y * sc;
    if (i === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
  });
  ctx.closePath();
  ctx.lineWidth = 9; ctx.strokeStyle = 'rgba(255,255,255,.85)'; ctx.stroke();
  ctx.lineWidth = 5; ctx.strokeStyle = '#33475e'; ctx.stroke();
  for (const k of g.karts) {
    ctx.fillStyle = RACERS[k.id].color;
    ctx.beginPath(); ctx.arc(ox + k.x * sc, oy + k.y * sc, k.isPlayer ? 8 : 6, 0, 6.29); ctx.fill();
    ctx.lineWidth = 2.5; ctx.strokeStyle = '#fff'; ctx.stroke();
  }
}

function drawStandings() {
  const order = standings();
  panel(18, 134, 168, 8 * 27 + 14, 'rgba(8,32,48,.62)');
  order.forEach((k, i) => {
    const y = 158 + i * 27;
    ctx.fillStyle = RACERS[k.id].color;
    ctx.beginPath(); ctx.arc(44, y, 9, 0, 6.29); ctx.fill();
    ctx.lineWidth = 2; ctx.strokeStyle = '#fff'; ctx.stroke();
    text(ctx, `${i + 1}. ${RACERS[k.id].name}`, 62, y + 1, 19,
      k.isPlayer ? '#ffd400' : '#ffffff', 'left');
    if (k.finished) text(ctx, '🏁', 162, y + 1, 17, '#fff');
  });
}

function drawCountdown() {
  const c = Math.ceil(g.countdown);
  const label = g.countdown > 0.6 ? String(Math.min(3, c)) : 'GO!';
  const frac = 1 - (g.countdown % 1);
  ctx.save();
  ctx.translate(W / 2, 300);
  ctx.scale(1 + frac * 0.25, 1 + frac * 0.25);
  text(ctx, label, 0, 0, label === 'GO!' ? 130 : 170,
    label === 'GO!' ? '#37e05a' : '#ffd400', 'center', 'rgba(0,0,0,.55)');
  ctx.restore();
  text(ctx, `${g.track.def.name} — ${LAPS} laps · finish 1st!`, W / 2, 120, 36, '#ffffff', 'center', 'rgba(0,0,0,.5)');
}

function drawMenu() {
  // Animated backdrop: the selected track from above, slowly panning.
  if (!g.track || g.track.def !== TRACKS[g.selectedTrack]) {
    g.track = buildTrack(TRACKS[g.selectedTrack]);
    g.props = buildProps(g.track);
    g.karts = RACERS.map((_, i) => makeKart(i, g.track));
    g.shells = []; g.particles = [];
  }
  const t = g.time * 0.05;
  const s = g.track.samples[Math.floor((t % 1) * g.track.samples.length)];
  g.cam.x = s.x; g.cam.y = s.y; g.cam.zoom = 0.62;
  drawWorld(ctx, g);
  ctx.fillStyle = 'rgba(4,26,40,.45)';
  ctx.fillRect(0, 0, W, H);

  text(ctx, '🏝️ TURBO TIKI KART 🏁', W / 2, 92, 74, '#ffd400', 'center', 'rgba(120,50,0,.9)');
  text(ctx, '8 karts · 3 laps · items, drift boosts and coconut chaos!', W / 2, 148, 27, '#ffffff', 'center', 'rgba(0,0,0,.6)');

  TRACKS.forEach((def, i) => {
    const x = 150 + i * 340, y = 216, w = 300, h = 252;
    const sel = i === g.selectedTrack;
    ctx.fillStyle = sel ? 'rgba(255,212,0,.95)' : 'rgba(8,32,48,.88)';
    rr(ctx, x, y, w, h, 22); ctx.fill();
    ctx.lineWidth = sel ? 6 : 3;
    ctx.strokeStyle = sel ? '#ffffff' : 'rgba(255,255,255,.4)'; ctx.stroke();
    // mini track outline
    const tr = buildTrack(def), b = tr.bounds;
    const sc = Math.min(210 / (b.maxX - b.minX), 118 / (b.maxY - b.minY));
    const ox = x + w / 2 - (b.minX + b.maxX) / 2 * sc, oy = y + 84 - (b.minY + b.maxY) / 2 * sc;
    ctx.beginPath();
    tr.samples.forEach((p, j) => {
      const px = ox + p.x * sc, py = oy + p.y * sc;
      if (j === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
    });
    ctx.closePath();
    ctx.lineWidth = 15; ctx.strokeStyle = '#ffffff'; ctx.stroke();
    ctx.lineWidth = 11; ctx.strokeStyle = def.grass; ctx.stroke();
    ctx.lineWidth = 7; ctx.strokeStyle = def.id === 'neon' ? '#ff4fd8' : def.road; ctx.stroke();
    const ink = sel ? '#5e3700' : '#ffffff';
    text(ctx, def.name, x + w / 2, y + 172, 31, ink);
    text(ctx, def.sub, x + w / 2, y + 204, 19, sel ? '#8a5a00' : '#bfe9ff');
    const best = g.best[def.id];
    text(ctx, best ? `Best: ${fmtTime(best)}` : 'No finish yet', x + w / 2, y + 232, 19,
      sel ? '#8a5a00' : '#7dffb0');
    text(ctx, String(i + 1), x + 30, y + 34, 30, ink);
  });

  const pulse = 1 + Math.sin(g.time * 5) * 0.04;
  ctx.save(); ctx.translate(W / 2, 548); ctx.scale(pulse, pulse);
  ctx.fillStyle = '#37e05a'; rr(ctx, -230, -42, 460, 84, 42); ctx.fill();
  ctx.lineWidth = 5; ctx.strokeStyle = '#ffffff'; ctx.stroke();
  text(ctx, '▶  START RACE  (ENTER)', 0, 2, 38, '#073d17');
  ctx.restore();
  text(ctx, 'Pick a track with 1 / 2 / 3 or click · WASD drive · SHIFT drift · SPACE item',
    W / 2, 632, 23, '#ffffff', 'center', 'rgba(0,0,0,.65)');
  text(ctx, 'Grab ? boxes for rocket boosts, coconuts, shields and coin magnets. First across the line wins!',
    W / 2, 666, 21, '#bfe9ff', 'center', 'rgba(0,0,0,.65)');
}

function drawFinish() {
  drawWorld(ctx, g);
  ctx.fillStyle = 'rgba(4,26,40,.55)';
  ctx.fillRect(0, 0, W, H);
  const order = standings();
  const place = playerPlace();
  text(ctx, place === 1 ? '🏆 YOU WIN!' : `🏁 YOU FINISHED ${ORD[place - 1].toUpperCase()}`,
    W / 2, 86, 68, place === 1 ? '#ffd400' : '#ffffff', 'center', 'rgba(0,0,0,.6)');
  text(ctx, `${g.track.def.name} · your time ${fmtTime(player().finishTime || g.raceTime)} · ★ ${player().coins} coins`,
    W / 2, 140, 27, '#bfe9ff', 'center', 'rgba(0,0,0,.6)');

  // Podium blocks for the top 3 with their karts on top.
  const podium = [[1, 0], [0, 1], [2, 2]]; // draw order: 2nd, 1st, 3rd
  const heights = [196, 140, 104], xs = [W / 2, W / 2 - 252, W / 2 + 252];
  const medals = ['🥇', '🥈', '🥉'];
  podium.forEach(([rankIdx]) => {
    const k = order[rankIdx], h = heights[rankIdx], x = xs[rankIdx];
    ctx.fillStyle = ['#ffd400', '#cfd8e3', '#e09a52'][rankIdx];
    rr(ctx, x - 105, 520 - h, 210, h, 10); ctx.fill();
    text(ctx, String(rankIdx + 1), x, 520 - h / 2, 74, 'rgba(0,0,0,.45)');
    const saved = { x: k.x, y: k.y, angle: k.angle, spinT: k.spinT };
    k.x = x; k.y = 520 - h - 52; k.angle = -Math.PI / 2; k.spinT = 0;
    drawKart(ctx, k, g.time);
    Object.assign(k, saved);
    text(ctx, `${medals[rankIdx]} ${RACERS[k.id].name}`, x, 552, 30,
      k.isPlayer ? '#ffd400' : '#ffffff', 'center', 'rgba(0,0,0,.6)');
  });

  // Full results strip.
  panel(240, 584, 800, 56);
  order.forEach((k, i) => {
    text(ctx, `${i + 1} ${RACERS[k.id].name}`, 300 + i * 98, 613, 21,
      k.isPlayer ? '#ffd400' : '#ffffff');
  });
  text(ctx, 'ENTER race again · M menu', W / 2, 682, 25, '#ffffff', 'center', 'rgba(0,0,0,.65)');
}

function draw() {
  ctx.clearRect(0, 0, W, H);
  if (g.screen === 'menu') { drawMenu(); return; }
  g.cam.zoom += ((g.screen === 'countdown' ? 0.68 : 0.92) - g.cam.zoom) * 0.06;
  drawWorld(ctx, g);
  drawHUD();
  if (g.screen === 'countdown') drawCountdown();
  if (g.screen === 'finish') drawFinish();
  if (g.paused) {
    ctx.fillStyle = 'rgba(4,26,40,.6)'; ctx.fillRect(0, 0, W, H);
    text(ctx, '⏸ PAUSED', W / 2, 320, 72, '#ffffff', 'center', 'rgba(0,0,0,.6)');
    text(ctx, 'P resume · R restart · M menu', W / 2, 392, 28, '#bfe9ff');
  }
}

// ---- input ----
const KEYMAP = {
  ArrowUp: 'up', KeyW: 'up', ArrowDown: 'down', KeyS: 'down',
  ArrowLeft: 'left', KeyA: 'left', ArrowRight: 'right', KeyD: 'right',
  ShiftLeft: 'drift', ShiftRight: 'drift'
};
window.addEventListener('keydown', (e) => {
  Sound.unlock();
  if (KEYMAP[e.code]) { keys[KEYMAP[e.code]] = true; e.preventDefault(); }
  if (e.code === 'Space') {
    e.preventDefault();
    if (g.screen === 'race' && !g.paused) useItem(player());
    else if (g.screen === 'menu') startRace(g.selectedTrack);
  }
  if (e.code === 'Enter') {
    if (g.screen === 'menu' || g.screen === 'finish') startRace(g.selectedTrack);
  }
  if (['Digit1', 'Digit2', 'Digit3'].includes(e.code) && g.screen === 'menu')
    g.selectedTrack = Number(e.code.slice(-1)) - 1;
  if (e.code === 'KeyP' && (g.screen === 'race' || g.screen === 'countdown')) g.paused = !g.paused;
  if (e.code === 'KeyR' && g.screen !== 'menu') startRace(g.selectedTrack);
  if (e.code === 'KeyM' && g.screen !== 'menu') { g.screen = 'menu'; g.paused = false; }
  if (e.code === 'KeyN') Sound.toggleMute();
});
window.addEventListener('keyup', (e) => { if (KEYMAP[e.code]) keys[KEYMAP[e.code]] = false; });
canvas.addEventListener('pointerdown', (e) => {
  Sound.unlock();
  const rect = canvas.getBoundingClientRect();
  const x = (e.clientX - rect.left) * W / rect.width;
  const y = (e.clientY - rect.top) * H / rect.height;
  if (g.screen === 'menu') {
    for (let i = 0; i < 3; i++) {
      const cx = 150 + i * 340;
      if (x > cx && x < cx + 300 && y > 216 && y < 468) {
        if (g.selectedTrack === i) startRace(i); else g.selectedTrack = i;
        return;
      }
    }
    if (x > W / 2 - 230 && x < W / 2 + 230 && y > 506 && y < 590) startRace(g.selectedTrack);
  } else if (g.screen === 'finish') {
    startRace(g.selectedTrack);
  } else if (g.screen === 'race') {
    useItem(player());
  }
});

function frame(ts) {
  const dt = Math.min(0.05, (ts - lastTs) / 1000 || 0.016);
  lastTs = ts;
  update(dt);
  draw();
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);

// Test hook: lets the headless playthrough drive/inspect the race honestly.
window.__tiki = { g, startRace, playerPlace, useItem, keys };
