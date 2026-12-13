// Tideledger art: every pixel is drawn with canvas paths — sky, lake, pier, angler and fish.
// Colours slide through dawn -> noon -> dusk with the day clock (dayT 0..1).

import { W, H, WATER_Y, PIER_END, makeRng } from './data.js';

function lerp(a, b, t) { return a + (b - a) * t; }
function mix(c1, c2, t) {
  return [Math.round(lerp(c1[0], c2[0], t)), Math.round(lerp(c1[1], c2[1], t)), Math.round(lerp(c1[2], c2[2], t))];
}
function css(c, a = 1) { return `rgba(${c[0]},${c[1]},${c[2]},${a})`; }

// Keyframes: dawn, morning, noon, afternoon, dusk.
const SKY = [
  { t: 0.00, top: [58, 74, 120],  mid: [232, 150, 110], low: [250, 205, 150], water: [38, 84, 104],  deep: [16, 44, 62],  sun: [255, 176, 102] },
  { t: 0.22, top: [86, 150, 205], mid: [168, 212, 232], low: [232, 244, 238], water: [42, 128, 150], deep: [18, 70, 92],  sun: [255, 236, 180] },
  { t: 0.50, top: [64, 142, 214], mid: [150, 205, 238], low: [226, 244, 240], water: [34, 132, 158], deep: [14, 72, 98],  sun: [255, 248, 205] },
  { t: 0.78, top: [82, 128, 190], mid: [238, 178, 128], low: [252, 214, 160], water: [40, 106, 132], deep: [16, 56, 80],  sun: [255, 198, 120] },
  { t: 1.00, top: [44, 48, 96],   mid: [196, 96, 96],   low: [244, 156, 104], water: [30, 66, 92],   deep: [10, 34, 54],  sun: [255, 140, 84] },
];

export function palette(dayT) {
  let a = SKY[0], b = SKY[SKY.length - 1];
  for (let i = 0; i < SKY.length - 1; i++) {
    if (dayT >= SKY[i].t && dayT <= SKY[i + 1].t) { a = SKY[i]; b = SKY[i + 1]; break; }
  }
  const t = (dayT - a.t) / Math.max(0.0001, b.t - a.t);
  const out = {};
  for (const k of ['top', 'mid', 'low', 'water', 'deep', 'sun']) out[k] = mix(a[k], b[k], t);
  return out;
}

// Fixed scenery seeds so the landscape never reshuffles between frames.
const scenery = makeRng(20261213);
const CLOUDS = Array.from({ length: 9 }, () => ({ x: scenery() * W, y: 26 + scenery() * 110, s: 0.6 + scenery() * 1.1, v: 2 + scenery() * 5 }));
const REEDS = Array.from({ length: 46 }, () => ({ x: 380 + scenery() * 880, h: 26 + scenery() * 46, lean: scenery() * 8 - 4, ph: scenery() * 6.28 }));
const SPARKLES = Array.from({ length: 90 }, () => ({ x: scenery() * W, y: WATER_Y + 6 + scenery() * 150, ph: scenery() * 6.28, len: 8 + scenery() * 30 }));
const BIRDS = Array.from({ length: 5 }, () => ({ off: scenery() * 1400, y: 46 + scenery() * 80, v: 14 + scenery() * 12, ph: scenery() * 6.28 }));

export function drawSky(ctx, dayT, time) {
  const p = palette(dayT);
  const grad = ctx.createLinearGradient(0, 0, 0, WATER_Y);
  grad.addColorStop(0, css(p.top));
  grad.addColorStop(0.62, css(p.mid));
  grad.addColorStop(1, css(p.low));
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, W, WATER_Y + 2);

  // Sun travelling its arc; glow first, then the disc.
  const sunX = lerp(150, 1130, dayT);
  const sunY = WATER_Y - 26 - Math.sin(dayT * Math.PI) * 196;
  const glow = ctx.createRadialGradient(sunX, sunY, 4, sunX, sunY, 150);
  glow.addColorStop(0, css(p.sun, 0.85));
  glow.addColorStop(0.25, css(p.sun, 0.32));
  glow.addColorStop(1, css(p.sun, 0));
  ctx.fillStyle = glow;
  ctx.fillRect(sunX - 160, sunY - 160, 320, 320);
  ctx.fillStyle = css(p.sun);
  ctx.beginPath(); ctx.arc(sunX, sunY, 27, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = 'rgba(255,255,255,0.75)';
  ctx.beginPath(); ctx.arc(sunX, sunY, 19, 0, Math.PI * 2); ctx.fill();

  // Clouds: soft overlapping ellipses drifting slowly.
  ctx.fillStyle = 'rgba(255,255,255,0.82)';
  for (const c of CLOUDS) {
    const x = ((c.x + time * c.v) % (W + 260)) - 130;
    ctx.save(); ctx.translate(x, c.y); ctx.scale(c.s, c.s * 0.62);
    for (const [dx, dy, r] of [[0, 0, 34], [30, 4, 26], [-32, 6, 24], [8, -12, 24]]) {
      ctx.beginPath(); ctx.arc(dx, dy, r, 0, Math.PI * 2); ctx.fill();
    }
    ctx.restore();
  }

  // Distant hills, two ridges, hazier behind.
  ridge(ctx, 0.72, css(mix(p.top, [70, 110, 96], 0.55), 0.55), 11);
  ridge(ctx, 0.86, css(mix(p.deep, [46, 92, 74], 0.6), 0.8), 23);

  // A small lighthouse on the far shore, right side.
  drawLighthouse(ctx, 1196, WATER_Y - 4, dayT);

  // Birds: simple two-stroke wings, flapping.
  ctx.strokeStyle = 'rgba(30,48,64,0.75)';
  ctx.lineWidth = 2; ctx.lineCap = 'round';
  for (const b of BIRDS) {
    const x = ((b.off + time * b.v) % (W + 160)) - 80;
    const flap = Math.sin(time * 7 + b.ph) * 5;
    ctx.beginPath();
    ctx.moveTo(x - 9, b.y + flap); ctx.quadraticCurveTo(x - 3, b.y - 3, x, b.y);
    ctx.quadraticCurveTo(x + 3, b.y - 3, x + 9, b.y + flap);
    ctx.stroke();
  }
  return p;
}

function ridge(ctx, base, color, seed) {
  const rng = makeRng(seed * 7919);
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.moveTo(0, WATER_Y);
  let x = 0;
  while (x < W) {
    const wdt = 90 + rng() * 150;
    const peak = WATER_Y * base - rng() * 52;
    ctx.quadraticCurveTo(x + wdt / 2, peak, x + wdt, WATER_Y - 8 - rng() * 22);
    x += wdt;
  }
  ctx.lineTo(W, WATER_Y);
  ctx.closePath(); ctx.fill();
}

function drawLighthouse(ctx, x, baseY, dayT) {
  ctx.save(); ctx.translate(x, baseY);
  ctx.fillStyle = '#5d6b66';
  ctx.beginPath(); ctx.ellipse(0, 2, 42, 10, 0, 0, Math.PI * 2); ctx.fill();
  for (let i = 0; i < 4; i++) {
    ctx.fillStyle = i % 2 ? '#c8452c' : '#f4ead8';
    const wdt = 17 - i * 1.6;
    ctx.fillRect(-wdt / 2, -74 + i * 17, wdt, 17);
  }
  ctx.fillStyle = '#2c3e4a';
  ctx.fillRect(-8, -86, 16, 12);
  ctx.beginPath(); ctx.moveTo(-11, -86); ctx.lineTo(0, -97); ctx.lineTo(11, -86); ctx.closePath(); ctx.fill();
  const lampOn = dayT < 0.12 || dayT > 0.82;
  ctx.fillStyle = lampOn ? '#ffe9a3' : '#9fc6d4';
  ctx.fillRect(-5, -84, 10, 8);
  if (lampOn) {
    const beam = ctx.createRadialGradient(0, -80, 2, 0, -80, 90);
    beam.addColorStop(0, 'rgba(255,233,163,0.55)');
    beam.addColorStop(1, 'rgba(255,233,163,0)');
    ctx.fillStyle = beam;
    ctx.fillRect(-95, -175, 190, 190);
  }
  ctx.restore();
}

export function drawWater(ctx, p, dayT, time) {
  const grad = ctx.createLinearGradient(0, WATER_Y, 0, H);
  grad.addColorStop(0, css(mix(p.water, p.low, 0.35)));
  grad.addColorStop(0.18, css(p.water));
  grad.addColorStop(1, css(p.deep));
  ctx.fillStyle = grad;
  ctx.fillRect(0, WATER_Y, W, H - WATER_Y);

  // Sun glitter path under the sun.
  const sunX = lerp(150, 1130, dayT);
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  for (const s of SPARKLES) {
    const tw = 0.5 + 0.5 * Math.sin(time * 2.4 + s.ph);
    const nearSun = Math.max(0, 1 - Math.abs(s.x - sunX) / 330);
    ctx.fillStyle = `rgba(255,240,200,${(0.05 + tw * 0.22) * (0.35 + nearSun)})`;
    ctx.fillRect(s.x + Math.sin(time + s.ph) * 6, s.y, s.len * (0.6 + tw * 0.7), 2);
  }
  ctx.restore();

  // Layered wave strokes rolling toward the pier.
  for (let row = 0; row < 5; row++) {
    const y = WATER_Y + 14 + row * 32;
    ctx.strokeStyle = `rgba(255,255,255,${0.16 - row * 0.022})`;
    ctx.lineWidth = 2;
    ctx.beginPath();
    for (let x = 0; x <= W; x += 16) {
      const yy = y + Math.sin(x * 0.018 + time * (1.1 + row * 0.22) + row * 2.1) * (2.4 + row);
      if (x === 0) ctx.moveTo(x, yy); else ctx.lineTo(x, yy);
    }
    ctx.stroke();
  }

  // Reeds along the far bank, swaying.
  ctx.lineCap = 'round';
  for (const r of REEDS) {
    const sway = Math.sin(time * 1.3 + r.ph) * 4;
    ctx.strokeStyle = 'rgba(52,96,62,0.85)';
    ctx.lineWidth = 2.4;
    ctx.beginPath();
    ctx.moveTo(r.x, WATER_Y + 8);
    ctx.quadraticCurveTo(r.x + r.lean, WATER_Y + 8 - r.h * 0.6, r.x + r.lean + sway, WATER_Y + 8 - r.h);
    ctx.stroke();
    ctx.fillStyle = '#6d4c2f';
    ctx.beginPath(); ctx.ellipse(r.x + r.lean + sway, WATER_Y + 4 - r.h, 3, 8, 0.2, 0, Math.PI * 2); ctx.fill();
  }
}

// A fish silhouette/shadow swimming under the surface (ambient life + the one approaching your bobber).
export function drawShadowFish(ctx, x, y, len, dir, wiggle, alpha = 0.34) {
  ctx.save();
  ctx.translate(x, y); ctx.scale(dir, 1);
  ctx.fillStyle = `rgba(10,38,52,${alpha})`;
  const tail = Math.sin(wiggle) * len * 0.16;
  ctx.beginPath();
  ctx.moveTo(-len / 2, 0);
  ctx.quadraticCurveTo(-len * 0.1, -len * 0.24, len * 0.34, -len * 0.1);
  ctx.quadraticCurveTo(len / 2, 0, len * 0.34, len * 0.1);
  ctx.quadraticCurveTo(-len * 0.1, len * 0.24, -len / 2, 0);
  ctx.fill();
  ctx.beginPath();
  ctx.moveTo(-len / 2 + 2, 0);
  ctx.lineTo(-len / 2 - len * 0.3, -len * 0.22 + tail);
  ctx.lineTo(-len / 2 - len * 0.3, len * 0.22 + tail);
  ctx.closePath(); ctx.fill();
  ctx.restore();
}

// The hero fish drawing: body, belly, fins, pattern, eye. dir=1 faces right.
export function drawFish(ctx, species, x, y, len, dir = 1, wiggle = 0, tilt = 0) {
  ctx.save();
  ctx.translate(x, y); ctx.rotate(tilt); ctx.scale(dir, 1);
  const hgt = len * 0.42;
  const tailSwing = Math.sin(wiggle) * len * 0.1;

  if (species.pattern === 'glow') {
    const glow = ctx.createRadialGradient(0, 0, 2, 0, 0, len * 0.85);
    glow.addColorStop(0, 'rgba(255,236,170,0.5)');
    glow.addColorStop(1, 'rgba(255,236,170,0)');
    ctx.fillStyle = glow;
    ctx.fillRect(-len, -len * 0.7, len * 2, len * 1.4);
  }

  // Tail fin.
  ctx.fillStyle = species.fin;
  ctx.beginPath();
  ctx.moveTo(-len * 0.42, 0);
  ctx.quadraticCurveTo(-len * 0.72, -hgt * 0.62 + tailSwing, -len * 0.78, -hgt * 0.55 + tailSwing);
  ctx.quadraticCurveTo(-len * 0.62, 0, -len * 0.78, hgt * 0.55 + tailSwing);
  ctx.quadraticCurveTo(-len * 0.72, hgt * 0.62 + tailSwing, -len * 0.42, 0);
  ctx.fill();
  // Dorsal fin.
  ctx.beginPath();
  ctx.moveTo(-len * 0.18, -hgt * 0.42);
  ctx.quadraticCurveTo(len * 0.05, -hgt * 0.95, len * 0.26, -hgt * 0.4);
  ctx.quadraticCurveTo(len * 0.02, -hgt * 0.3, -len * 0.18, -hgt * 0.42);
  ctx.fill();

  // Body.
  const bodyGrad = ctx.createLinearGradient(0, -hgt / 2, 0, hgt / 2);
  bodyGrad.addColorStop(0, species.body);
  bodyGrad.addColorStop(0.55, species.body);
  bodyGrad.addColorStop(1, species.belly);
  ctx.fillStyle = bodyGrad;
  ctx.beginPath();
  ctx.moveTo(-len * 0.46, 0);
  ctx.quadraticCurveTo(-len * 0.12, -hgt * 0.58, len * 0.3, -hgt * 0.34);
  ctx.quadraticCurveTo(len * 0.52, -hgt * 0.12, len * 0.52, 0);
  ctx.quadraticCurveTo(len * 0.52, hgt * 0.12, len * 0.3, hgt * 0.34);
  ctx.quadraticCurveTo(-len * 0.12, hgt * 0.58, -len * 0.46, 0);
  ctx.fill();

  // Pattern, clipped to the body.
  ctx.save();
  ctx.clip();
  ctx.fillStyle = species.fin;
  ctx.globalAlpha = 0.55;
  if (species.pattern === 'bands' || species.pattern === 'stripes') {
    const n = species.pattern === 'bands' ? 4 : 6;
    for (let i = 0; i < n; i++) {
      const bx = -len * 0.34 + i * (len * 0.72 / n);
      ctx.beginPath();
      ctx.ellipse(bx, 0, len * 0.045, hgt * 0.62, 0.25, 0, Math.PI * 2);
      ctx.fill();
    }
  } else if (species.pattern === 'spots' || species.pattern === 'stars') {
    const rng = makeRng(species.id.length * 131 + len | 0);
    ctx.fillStyle = species.pattern === 'stars' ? '#ffeeb0' : species.fin;
    ctx.globalAlpha = species.pattern === 'stars' ? 0.95 : 0.5;
    for (let i = 0; i < 16; i++) {
      const sx = -len * 0.4 + rng() * len * 0.8;
      const sy = -hgt * 0.42 + rng() * hgt * 0.7;
      const r = 1.6 + rng() * (species.pattern === 'stars' ? 2.6 : 3.6);
      if (species.pattern === 'stars') star(ctx, sx, sy, r * 1.7);
      else { ctx.beginPath(); ctx.arc(sx, sy, r, 0, Math.PI * 2); ctx.fill(); }
    }
  } else if (species.pattern === 'glow') {
    ctx.fillStyle = '#ffe9a3'; ctx.globalAlpha = 0.9;
    for (let i = 0; i < 7; i++) {
      ctx.beginPath(); ctx.arc(-len * 0.34 + i * len * 0.12, hgt * 0.16, 2.6, 0, Math.PI * 2); ctx.fill();
    }
  }
  ctx.restore();

  // Gill curve, pectoral fin, eye, mouth.
  ctx.strokeStyle = 'rgba(20,34,40,0.35)'; ctx.lineWidth = Math.max(1.4, len * 0.016);
  ctx.beginPath(); ctx.arc(len * 0.3, 0, hgt * 0.36, -1.1, 1.1); ctx.stroke();
  ctx.fillStyle = species.fin; ctx.globalAlpha = 0.9;
  ctx.beginPath();
  ctx.moveTo(len * 0.14, hgt * 0.14);
  ctx.quadraticCurveTo(-len * 0.04, hgt * 0.52 + tailSwing * 0.4, len * 0.2, hgt * 0.42);
  ctx.closePath(); ctx.fill();
  ctx.globalAlpha = 1;
  ctx.fillStyle = '#fff';
  ctx.beginPath(); ctx.arc(len * 0.38, -hgt * 0.13, Math.max(2.6, len * 0.045), 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#16232b';
  ctx.beginPath(); ctx.arc(len * 0.395, -hgt * 0.13, Math.max(1.5, len * 0.026), 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = 'rgba(20,34,40,0.55)'; ctx.lineWidth = Math.max(1.3, len * 0.014);
  ctx.beginPath(); ctx.arc(len * 0.5, hgt * 0.05, len * 0.045, 0.4, 2.4); ctx.stroke();
  ctx.restore();
}

function star(ctx, x, y, r) {
  ctx.beginPath();
  for (let i = 0; i < 8; i++) {
    const ang = (i / 8) * Math.PI * 2;
    const rad = i % 2 ? r * 0.42 : r;
    const px = x + Math.cos(ang) * rad, py = y + Math.sin(ang) * rad;
    if (i === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
  }
  ctx.closePath(); ctx.fill();
}

// The pier, posts, lantern, creel basket, bucket and the angler with rod.
// rodBend 0..1 flexes the rod; armPose shifts the hands while casting/reeling.
export function drawPier(ctx, time, rodBend, armPose) {
  const deckY = WATER_Y - 6;
  // Posts going into the water, with ripple rings.
  for (const px of [36, 128, 222, 322]) {
    ctx.fillStyle = '#5b4128';
    ctx.fillRect(px, deckY, 13, H - deckY - 26);
    ctx.fillStyle = 'rgba(255,255,255,0.18)';
    ctx.beginPath();
    ctx.ellipse(px + 6, WATER_Y + 16 + Math.sin(time * 1.6 + px) * 1.5, 20 + Math.sin(time * 2 + px) * 3, 4, 0, 0, Math.PI * 2);
    ctx.fill();
  }
  // Deck planks.
  for (let x = -6; x < PIER_END; x += 34) {
    ctx.fillStyle = (x / 34) % 2 ? '#8a6742' : '#7c5a38';
    ctx.fillRect(x, deckY - 12, 32, 14);
    ctx.fillStyle = 'rgba(0,0,0,0.22)';
    ctx.fillRect(x, deckY + 0, 32, 2);
    ctx.fillStyle = 'rgba(255,235,200,0.16)';
    ctx.fillRect(x + 3, deckY - 10, 26, 2);
  }
  ctx.fillStyle = '#6b4d2e';
  ctx.fillRect(0, deckY + 2, PIER_END, 8);

  // Lantern post at the pier end.
  ctx.fillStyle = '#4a3823';
  ctx.fillRect(336, deckY - 96, 7, 96);
  ctx.fillRect(322, deckY - 100, 34, 6);
  const flicker = 0.85 + Math.sin(time * 9) * 0.08 + Math.sin(time * 23) * 0.05;
  const lampGlow = ctx.createRadialGradient(339, deckY - 82, 2, 339, deckY - 82, 54);
  lampGlow.addColorStop(0, `rgba(255,214,130,${0.55 * flicker})`);
  lampGlow.addColorStop(1, 'rgba(255,214,130,0)');
  ctx.fillStyle = lampGlow;
  ctx.fillRect(280, deckY - 140, 118, 118);
  ctx.fillStyle = '#2c3e4a';
  ctx.fillRect(330, deckY - 94, 18, 22);
  ctx.fillStyle = `rgba(255,224,150,${flicker})`;
  ctx.fillRect(333, deckY - 91, 12, 16);

  // Creel basket + bucket beside the angler.
  drawCreel(ctx, 196, deckY - 12);
  ctx.fillStyle = '#7d8b91';
  ctx.beginPath();
  ctx.moveTo(238, deckY - 26); ctx.lineTo(262, deckY - 26); ctx.lineTo(258, deckY - 12); ctx.lineTo(242, deckY - 12);
  ctx.closePath(); ctx.fill();
  ctx.fillStyle = '#a9c8d4';
  ctx.beginPath(); ctx.ellipse(250, deckY - 26, 12, 3.4, 0, 0, Math.PI * 2); ctx.fill();

  drawAngler(ctx, time, rodBend, armPose);
  return rodTip(rodBend, armPose);
}

function drawCreel(ctx, x, baseY) {
  ctx.save(); ctx.translate(x, baseY);
  ctx.fillStyle = '#a97c46';
  ctx.beginPath();
  ctx.moveTo(-24, -30); ctx.lineTo(24, -30); ctx.lineTo(18, 0); ctx.lineTo(-18, 0);
  ctx.closePath(); ctx.fill();
  ctx.strokeStyle = 'rgba(90,60,28,0.65)'; ctx.lineWidth = 2;
  for (let i = 1; i < 4; i++) { ctx.beginPath(); ctx.moveTo(-24 + i * 1.6, -30 + i * 8); ctx.lineTo(24 - i * 1.6, -30 + i * 8); ctx.stroke(); }
  for (let i = -2; i <= 2; i++) { ctx.beginPath(); ctx.moveTo(i * 10, -30); ctx.lineTo(i * 8, 0); ctx.stroke(); }
  ctx.strokeStyle = '#7c5a2e'; ctx.lineWidth = 3;
  ctx.beginPath(); ctx.arc(0, -30, 17, Math.PI, 0); ctx.stroke();
  // A tail poking out of the creel — yesterday's luck.
  ctx.fillStyle = '#e08a3c';
  ctx.beginPath();
  ctx.moveTo(6, -30); ctx.lineTo(20, -44); ctx.lineTo(13, -29); ctx.lineTo(24, -32);
  ctx.closePath(); ctx.fill();
  ctx.restore();
}

export function rodTip(rodBend, armPose) {
  const base = { x: 286 + armPose * 10, y: 224 - armPose * 14 };
  const tip = { x: 392 - rodBend * 46 - armPose * 26, y: 138 + rodBend * 34 - armPose * 22 };
  return { base, tip };
}

function drawAngler(ctx, time, rodBend, armPose) {
  const feetY = WATER_Y - 18;
  const bob = Math.sin(time * 1.7) * 1.4;
  ctx.save();
  ctx.translate(262, feetY + bob);
  // Legs and boots.
  ctx.fillStyle = '#3d4e5c';
  ctx.fillRect(-11, -52, 9, 46); ctx.fillRect(3, -52, 9, 46);
  ctx.fillStyle = '#2c2118';
  ctx.fillRect(-13, -8, 15, 8); ctx.fillRect(2, -8, 16, 8);
  // Coat with a warm scarf.
  ctx.fillStyle = '#b8502f';
  ctx.beginPath();
  ctx.moveTo(-15, -52); ctx.lineTo(-13, -98); ctx.quadraticCurveTo(0, -106, 13, -98);
  ctx.lineTo(16, -52); ctx.quadraticCurveTo(0, -46, -15, -52);
  ctx.fill();
  ctx.fillStyle = '#e9b44c';
  ctx.fillRect(-11, -104, 22, 8);
  ctx.beginPath(); ctx.moveTo(8, -97); ctx.lineTo(16 + Math.sin(time * 2.2) * 3, -76); ctx.lineTo(6, -78); ctx.closePath(); ctx.fill();
  // Head + hat.
  ctx.fillStyle = '#e8b58c';
  ctx.beginPath(); ctx.arc(2, -114, 12, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#5d7a4a';
  ctx.beginPath(); ctx.ellipse(2, -122, 20, 5, -0.06, 0, Math.PI * 2); ctx.fill();
  ctx.beginPath(); ctx.arc(2, -123, 12, Math.PI, 0); ctx.fill();
  ctx.fillStyle = '#16232b';
  ctx.beginPath(); ctx.arc(9, -114, 1.8, 0, Math.PI * 2); ctx.fill();
  // Arms reaching to the rod grip.
  const hand = { x: 24 + armPose * 10, y: -62 - armPose * 14 };
  ctx.strokeStyle = '#a04426'; ctx.lineWidth = 9; ctx.lineCap = 'round';
  ctx.beginPath(); ctx.moveTo(8, -94); ctx.quadraticCurveTo(22, -84, hand.x, hand.y); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(6, -88); ctx.quadraticCurveTo(16, -72, hand.x - 7, hand.y + 9); ctx.stroke();
  ctx.fillStyle = '#e8b58c';
  ctx.beginPath(); ctx.arc(hand.x, hand.y, 5, 0, Math.PI * 2); ctx.fill();
  ctx.restore();

  // The rod itself: a tapered curve that bends under load.
  const { base, tip } = rodTip(rodBend, armPose);
  const ctrl = { x: (base.x + tip.x) / 2 + 16 - rodBend * 30, y: (base.y + tip.y) / 2 - 26 + rodBend * 22 };
  ctx.strokeStyle = '#6b4d2e'; ctx.lineWidth = 4.6; ctx.lineCap = 'round';
  ctx.beginPath(); ctx.moveTo(base.x - 14, base.y + 12); ctx.quadraticCurveTo(ctrl.x, ctrl.y, tip.x, tip.y); ctx.stroke();
  ctx.strokeStyle = '#8a6742'; ctx.lineWidth = 2;
  ctx.beginPath(); ctx.moveTo(base.x, base.y); ctx.quadraticCurveTo(ctrl.x, ctrl.y, tip.x, tip.y); ctx.stroke();
  // Reel.
  ctx.fillStyle = '#2c3e4a';
  ctx.beginPath(); ctx.arc(base.x + 2, base.y + 9, 7, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#c9d6dc';
  ctx.beginPath(); ctx.arc(base.x + 2, base.y + 9, 3, 0, Math.PI * 2); ctx.fill();
}

export function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

export function panel(ctx, x, y, w, h, alpha = 0.92) {
  ctx.save();
  ctx.shadowColor = 'rgba(0,0,0,0.45)';
  ctx.shadowBlur = 24; ctx.shadowOffsetY = 8;
  ctx.fillStyle = `rgba(16,38,50,${alpha})`;
  roundRect(ctx, x, y, w, h, 16); ctx.fill();
  ctx.shadowBlur = 0; ctx.shadowOffsetY = 0;
  ctx.strokeStyle = 'rgba(255,226,170,0.55)'; ctx.lineWidth = 2;
  roundRect(ctx, x + 1, y + 1, w - 2, h - 2, 15); ctx.stroke();
  ctx.restore();
}

export function text(ctx, str, x, y, { size = 18, color = '#f4ead8', align = 'left', weight = 'bold', font = 'Georgia, serif', shadow = true } = {}) {
  ctx.save();
  ctx.font = `${weight} ${size}px ${font}`;
  ctx.textAlign = align; ctx.textBaseline = 'middle';
  if (shadow) { ctx.fillStyle = 'rgba(6,20,28,0.65)'; ctx.fillText(str, x + 1.5, y + 2); }
  ctx.fillStyle = color;
  ctx.fillText(str, x, y);
  ctx.restore();
}

export function coinIcon(ctx, x, y, r = 9) {
  ctx.save();
  ctx.fillStyle = '#f2c14e';
  ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = '#b8860b'; ctx.lineWidth = 2;
  ctx.beginPath(); ctx.arc(x, y, r - 2.5, 0, Math.PI * 2); ctx.stroke();
  ctx.fillStyle = '#8a6208';
  ctx.font = `bold ${r * 1.15}px Georgia, serif`;
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.fillText('c', x, y + 0.5);
  ctx.restore();
}
