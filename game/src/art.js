// Turbo Tiki Kart — all drawing: vivid top-down world, big readable karts,
// chunky HUD. Everything is canvas shapes, no images, so the game is offline.
'use strict';

const RACERS = [
  { name: 'YOU',   color: '#ff3355', dark: '#c2183a', skin: '#ffcf9e', hat: '#ffd94d' },
  { name: 'KIKI',  color: '#ff8a00', dark: '#cc6a00', skin: '#8a5a34', hat: '#19b8e6' },
  { name: 'BOBO',  color: '#ffd400', dark: '#d9ae00', skin: '#ffcf9e', hat: '#ff3355' },
  { name: 'MIMI',  color: '#22cc77', dark: '#159a57', skin: '#6e4525', hat: '#ffffff' },
  { name: 'TARO',  color: '#2288ff', dark: '#1565c0', skin: '#ffcf9e', hat: '#22cc77' },
  { name: 'LULU',  color: '#aa44ff', dark: '#7e2bb8', skin: '#8a5a34', hat: '#ffd94d' },
  { name: 'PIP',   color: '#ff44bb', dark: '#c2187f', skin: '#ffe0bd', hat: '#2288ff' },
  { name: 'ZED',   color: '#18c8c8', dark: '#0e9494', skin: '#6e4525', hat: '#ff8a00' }
];

const ITEMS = {
  rocket: { label: 'ROCKET BOOST', icon: '🚀', color: '#ff5533' },
  coconut: { label: 'COCONUT', icon: '🥥', color: '#8a5a34' },
  shield: { label: 'SHIELD', icon: '🛡️', color: '#2288ff' },
  magnet: { label: 'COIN MAGNET', icon: '🧲', color: '#ff3355' }
};

function rr(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function text(ctx, str, x, y, size, color, align, stroke) {
  ctx.font = `900 ${size}px "Trebuchet MS", Verdana, sans-serif`;
  ctx.textAlign = align || 'center';
  ctx.textBaseline = 'middle';
  if (stroke) { ctx.lineWidth = Math.max(3, size / 7); ctx.strokeStyle = stroke; ctx.strokeText(str, x, y); }
  ctx.fillStyle = color;
  ctx.fillText(str, x, y);
}

function drawWorld(ctx, g) {
  const { track, cam } = g, def = track.def, W = 1280, H = 720;
  ctx.save();
  ctx.translate(W / 2, H / 2);
  ctx.scale(cam.zoom, cam.zoom);
  ctx.translate(-cam.x, -cam.y);

  // Ground: checker mow stripes in world space so speed is readable.
  const view = 1500 / cam.zoom;
  ctx.fillStyle = def.grass;
  ctx.fillRect(cam.x - view, cam.y - view, view * 2, view * 2);
  ctx.fillStyle = def.grassDark;
  const cell = 150;
  const x0 = Math.floor((cam.x - view) / cell), x1 = Math.ceil((cam.x + view) / cell);
  const y0 = Math.floor((cam.y - view) / cell), y1 = Math.ceil((cam.y + view) / cell);
  for (let i = x0; i <= x1; i++)
    for (let j = y0; j <= y1; j++)
      if ((i + j) % 2 === 0) ctx.fillRect(i * cell, j * cell, cell, cell);

  const samples = track.samples, m = samples.length, half = def.width / 2;
  const path = (offset) => {
    ctx.beginPath();
    for (let i = 0; i <= m; i++) {
      const s = samples[i % m];
      const x = s.x + s.nx * offset, y = s.y + s.ny * offset;
      if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
    }
    ctx.closePath();
  };
  // Sandy shoulder, kerbs, asphalt, centre dashes.
  ctx.lineJoin = 'round';
  path(0); ctx.lineWidth = def.width + 64; ctx.strokeStyle = def.sand; ctx.stroke();
  path(0); ctx.lineWidth = def.width + 26; ctx.strokeStyle = '#e63329'; ctx.stroke();
  ctx.setLineDash([46, 46]);
  path(0); ctx.lineWidth = def.width + 26; ctx.strokeStyle = '#ffffff'; ctx.stroke();
  ctx.setLineDash([]);
  path(0); ctx.lineWidth = def.width; ctx.strokeStyle = def.road; ctx.stroke();
  path(0); ctx.lineWidth = def.width - 14; ctx.strokeStyle = shade(def.road, 14); ctx.stroke();
  ctx.setLineDash([34, 40]);
  path(0); ctx.lineWidth = 7; ctx.strokeStyle = 'rgba(255,255,255,.75)'; ctx.stroke();
  ctx.setLineDash([]);
  // Glowing edge lines on the neon track.
  if (def.id === 'neon') {
    for (const off of [-half + 5, half - 5]) {
      path(off); ctx.lineWidth = 6; ctx.strokeStyle = def.roadEdge; ctx.stroke();
    }
  }

  drawStartLine(ctx, g);
  for (const d of g.props.deco) drawDeco(ctx, def, d);
  for (const c of g.props.coins) if (!c.taken) drawCoin(ctx, c, g.time);
  for (const b of g.props.boxes) if (b.active) drawItemBox(ctx, b, g.time);
  for (const s of g.shells) drawCoconut(ctx, s);
  // Karts sorted so lower ones overlap upper ones.
  const order = [...g.karts].sort((a, b) => a.y - b.y);
  for (const k of order) drawKart(ctx, k, g.time);
  for (const p of g.particles) {
    ctx.globalAlpha = Math.max(0, p.life / p.maxLife);
    ctx.fillStyle = p.color;
    ctx.beginPath(); ctx.arc(p.x, p.y, p.r, 0, 6.29); ctx.fill();
  }
  ctx.globalAlpha = 1;
  ctx.restore();
}

function shade(hex, amt) {
  const n = parseInt(hex.slice(1), 16);
  const r = Math.min(255, (n >> 16) + amt), gg = Math.min(255, ((n >> 8) & 255) + amt), b = Math.min(255, (n & 255) + amt);
  return `rgb(${r},${gg},${b})`;
}

function drawStartLine(ctx, g) {
  const s = g.track.samples[0], half = g.track.def.width / 2;
  ctx.save();
  ctx.translate(s.x, s.y);
  ctx.rotate(Math.atan2(s.ty, s.tx));
  const sq = 18;
  for (let i = 0; i < Math.floor(g.track.def.width / sq); i++)
    for (let j = 0; j < 2; j++) {
      ctx.fillStyle = (i + j) % 2 ? '#111' : '#fff';
      ctx.fillRect(-sq + j * sq, -half + i * sq, sq, sq);
    }
  // Start gantry posts + banner.
  ctx.fillStyle = '#333';
  ctx.fillRect(-10, -half - 34, 16, 30); ctx.fillRect(-10, half + 4, 16, 30);
  ctx.fillStyle = '#ff3355';
  rr(ctx, -16, -half - 40, 32, g.track.def.width + 80, 12); ctx.fill();
  ctx.save();
  ctx.rotate(Math.PI / 2);
  text(ctx, '★ START ★', 0, 0, 30, '#ffffff', 'center');
  ctx.restore();
  ctx.restore();
}

function drawDeco(ctx, def, d) {
  ctx.save();
  ctx.translate(d.x, d.y);
  ctx.scale(d.s, d.s);
  // soft shadow
  ctx.fillStyle = 'rgba(0,0,0,.18)';
  ctx.beginPath(); ctx.ellipse(8, 12, 34, 13, 0, 0, 6.29); ctx.fill();
  if (def.deco === 'lamp') {
    ctx.fillStyle = '#1b2b4a'; rr(ctx, -26, -26, 52, 52, 8); ctx.fill();
    ctx.fillStyle = ['#ff4fd8', '#19e6ff', '#ffd94d'][d.kind];
    for (let i = 0; i < 3; i++) for (let j = 0; j < 3; j++)
      if ((i + j + d.kind) % 2 === 0) ctx.fillRect(-18 + i * 14, -18 + j * 14, 9, 9);
  } else if (d.kind === 2) {
    // tiki totem / flower rock
    ctx.fillStyle = '#b07a45'; rr(ctx, -13, -30, 26, 58, 9); ctx.fill();
    ctx.fillStyle = '#8a5a34'; rr(ctx, -13, -30, 26, 14, 7); ctx.fill();
    ctx.fillStyle = '#fff';
    ctx.beginPath(); ctx.arc(-6, -8, 4.5, 0, 6.29); ctx.arc(6, -8, 4.5, 0, 6.29); ctx.fill();
    ctx.fillStyle = '#222';
    ctx.beginPath(); ctx.arc(-6, -8, 2.2, 0, 6.29); ctx.arc(6, -8, 2.2, 0, 6.29); ctx.fill();
    ctx.fillStyle = '#e63329'; rr(ctx, -8, 4, 16, 6, 3); ctx.fill();
  } else {
    // palm / jungle tree: trunk + layered fronds
    ctx.strokeStyle = '#8a5a34'; ctx.lineWidth = 9; ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(0, 16); ctx.quadraticCurveTo(6, -8, 2, -26); ctx.stroke();
    const greens = def.deco === 'palm' ? ['#12b76a', '#0e9f5a', '#17d47e'] : ['#0e8f4a', '#12b76a', '#0b7a3e'];
    for (let i = 0; i < 7; i++) {
      const a = d.rot + i * (Math.PI * 2 / 7);
      ctx.strokeStyle = greens[i % 3]; ctx.lineWidth = 8;
      ctx.beginPath();
      ctx.moveTo(2, -26);
      ctx.quadraticCurveTo(2 + Math.cos(a) * 30, -26 + Math.sin(a) * 22 - 12,
        2 + Math.cos(a) * 48, -26 + Math.sin(a) * 34 + 8);
      ctx.stroke();
    }
    ctx.fillStyle = '#6e4525';
    ctx.beginPath(); ctx.arc(-3, -22, 6, 0, 6.29); ctx.arc(8, -20, 6, 0, 6.29); ctx.fill();
  }
  ctx.restore();
}

function drawCoin(ctx, c, time) {
  const bob = Math.sin(time * 4 + c.phase) * 3;
  const squash = Math.abs(Math.cos(time * 3.4 + c.phase)) * 0.75 + 0.25;
  ctx.save();
  ctx.translate(c.x, c.y + bob);
  ctx.scale(squash, 1);
  ctx.fillStyle = '#ffd400';
  ctx.beginPath(); ctx.arc(0, 0, 15, 0, 6.29); ctx.fill();
  ctx.lineWidth = 4; ctx.strokeStyle = '#e0a800'; ctx.stroke();
  text(ctx, '★', 0, 1, 17, '#e07b00');
  ctx.restore();
}

function drawItemBox(ctx, b, time) {
  const bob = Math.sin(time * 3 + b.phase) * 6;
  const spin = Math.sin(time * 2.4 + b.phase) * 0.35;
  ctx.save();
  ctx.translate(b.x, b.y + bob);
  ctx.rotate(spin);
  ctx.fillStyle = 'rgba(0,0,0,.2)';
  ctx.beginPath(); ctx.ellipse(0, 30 - bob, 24, 8, 0, 0, 6.29); ctx.fill();
  const grad = ctx.createLinearGradient(-24, -24, 24, 24);
  grad.addColorStop(0, '#4dd8ff'); grad.addColorStop(0.5, '#2288ff'); grad.addColorStop(1, '#aa44ff');
  ctx.fillStyle = grad;
  rr(ctx, -25, -25, 50, 50, 11); ctx.fill();
  ctx.lineWidth = 4; ctx.strokeStyle = '#ffffff'; ctx.stroke();
  text(ctx, '?', 0, 2, 38, '#ffffff', 'center', 'rgba(0,40,90,.55)');
  ctx.restore();
}

function drawCoconut(ctx, s) {
  ctx.save();
  ctx.translate(s.x, s.y);
  ctx.fillStyle = 'rgba(0,0,0,.2)';
  ctx.beginPath(); ctx.ellipse(3, 8, 15, 6, 0, 0, 6.29); ctx.fill();
  ctx.fillStyle = '#7a4a22';
  ctx.beginPath(); ctx.arc(0, 0, 15, 0, 6.29); ctx.fill();
  ctx.fillStyle = '#5e3717';
  for (const [dx, dy] of [[-5, -4], [5, -4], [0, 3]]) {
    ctx.beginPath(); ctx.arc(dx, dy, 3.2, 0, 6.29); ctx.fill();
  }
  ctx.restore();
}

function drawKart(ctx, k, time) {
  const r = RACERS[k.id];
  ctx.save();
  ctx.translate(k.x, k.y);
  // shadow + shield bubble + boost flame stay unrotated-ish under the kart
  ctx.fillStyle = 'rgba(0,0,0,.25)';
  ctx.beginPath(); ctx.ellipse(4, 14, 34, 15, 0, 0, 6.29); ctx.fill();
  if (k.shieldT > 0) {
    ctx.strokeStyle = 'rgba(80,190,255,.9)'; ctx.lineWidth = 5;
    ctx.fillStyle = 'rgba(80,190,255,.18)';
    ctx.beginPath(); ctx.arc(0, 0, 46 + Math.sin(time * 6) * 3, 0, 6.29); ctx.fill(); ctx.stroke();
  }
  ctx.rotate(k.angle + (k.spinT > 0 ? k.spinAngle : 0));
  if (k.boostT > 0) {
    const fl = 34 + Math.sin(time * 40 + k.id) * 12;
    const grad = ctx.createLinearGradient(-30, 0, -30 - fl, 0);
    grad.addColorStop(0, '#fff3b0'); grad.addColorStop(0.45, '#ff8a00'); grad.addColorStop(1, 'rgba(255,51,85,0)');
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.moveTo(-28, -11); ctx.lineTo(-30 - fl, 0); ctx.lineTo(-28, 11); ctx.closePath(); ctx.fill();
  }
  // wheels
  ctx.fillStyle = '#1c1c22';
  for (const [wx, wy] of [[18, -24], [18, 24], [-20, -25], [-20, 25]]) {
    rr(ctx, wx - 10, wy - 7, 20, 14, 5); ctx.fill();
    ctx.fillStyle = '#e8e8f0';
    ctx.beginPath(); ctx.arc(wx, wy, 4.5, 0, 6.29); ctx.fill();
    ctx.fillStyle = '#1c1c22';
  }
  // body: nose, cockpit, rear wing
  ctx.fillStyle = r.dark;
  rr(ctx, -34, -26, 20, 52, 7); ctx.fill();               // rear wing base
  ctx.fillStyle = r.color;
  rr(ctx, -26, -21, 58, 42, 15); ctx.fill();              // main body
  ctx.beginPath();                                        // pointy nose
  ctx.moveTo(28, -15); ctx.lineTo(48, 0); ctx.lineTo(28, 15); ctx.closePath(); ctx.fill();
  ctx.fillStyle = '#ffffff';
  rr(ctx, 2, -7, 34, 14, 7); ctx.fill();                  // racing stripe
  ctx.fillStyle = r.dark;
  rr(ctx, -40, -30, 12, 60, 5); ctx.fill();               // rear wing
  text(ctx, String(k.id + 1), -34, 0, 17, '#ffffff');
  // driver: helmet head + visor + arms on the wheel
  ctx.fillStyle = r.skin;
  ctx.beginPath(); ctx.arc(-4, 0, 14, 0, 6.29); ctx.fill();
  ctx.fillStyle = r.hat;
  ctx.beginPath(); ctx.arc(-4, 0, 14.5, Math.PI * 0.55, Math.PI * 1.45); ctx.fill();
  ctx.fillRect(-18, -14.5, 7, 29);
  ctx.fillStyle = '#223';
  rr(ctx, 4, -9, 8, 18, 4); ctx.fill();                   // visor
  ctx.strokeStyle = r.dark; ctx.lineWidth = 6; ctx.lineCap = 'round';
  ctx.beginPath(); ctx.moveTo(-2, -13); ctx.lineTo(12, -10); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(-2, 13); ctx.lineTo(12, 10); ctx.stroke();
  ctx.restore();

  // Name plate (player gets a bouncing arrow too)
  if (k.isPlayer) {
    const bob = Math.sin(time * 5) * 5;
    ctx.fillStyle = '#ffd400';
    ctx.beginPath();
    ctx.moveTo(k.x - 13, k.y - 66 + bob); ctx.lineTo(k.x + 13, k.y - 66 + bob);
    ctx.lineTo(k.x, k.y - 46 + bob); ctx.closePath(); ctx.fill();
    ctx.lineWidth = 3; ctx.strokeStyle = '#8a5a00'; ctx.stroke();
  }
  ctx.font = '900 17px "Trebuchet MS", Verdana, sans-serif';
  const w = ctx.measureText(r.name).width + 18;
  ctx.fillStyle = k.isPlayer ? '#ffd400' : 'rgba(10,30,45,.78)';
  rr(ctx, k.x - w / 2, k.y - 44, w, 24, 12); ctx.fill();
  text(ctx, r.name, k.x, k.y - 31, 17, k.isPlayer ? '#5e3700' : '#ffffff');
}
