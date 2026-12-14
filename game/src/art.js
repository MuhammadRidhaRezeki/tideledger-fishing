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
const REEDS = Array.from({ length: 52 }, () => ({ x: 380 + scenery() * 880, h: 34 + scenery() * 62, lean: scenery() * 8 - 4, ph: scenery() * 6.28 }));
const SPARKLES = Array.from({ length: 130 }, () => ({ x: scenery() * W, y: WATER_Y + 6 + scenery() * 240, ph: scenery() * 6.28, len: 8 + scenery() * 34 }));
const PINES = Array.from({ length: 64 }, () => ({ x: scenery() * W, s: 0.55 + scenery() * 0.95, tone: scenery() }));
const WEEDS = Array.from({ length: 40 }, () => ({ x: 30 + scenery() * 1220, h: 46 + scenery() * 110, ph: scenery() * 6.28, lean: scenery() * 16 - 8 }));
const ROCKS = Array.from({ length: 14 }, () => ({ x: 40 + scenery() * 1200, r: 12 + scenery() * 30 }));
const LILIES = Array.from({ length: 16 }, () => ({ x: 420 + scenery() * 800, y: WATER_Y + 22 + scenery() * 120, r: 12 + scenery() * 16, ph: scenery() * 6.28 }));
const RAIN = Array.from({ length: 130 }, () => ({ x: scenery() * W, y: scenery() * H, v: 520 + scenery() * 260 }));
const BIRDS = Array.from({ length: 5 }, () => ({ off: scenery() * 1400, y: 46 + scenery() * 80, v: 14 + scenery() * 12, ph: scenery() * 6.28 }));

export function drawSky(ctx, dayT, time, weatherId = 'sunny') {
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

  // Clouds: shaded bellies, lit tops, drifting slowly; dusk turns them rose.
  const duskiness = Math.max(0, (dayT - 0.7) / 0.3, (0.14 - dayT) / 0.14);
  for (const c of CLOUDS) {
    const x = ((c.x + time * c.v) % (W + 260)) - 130;
    ctx.save(); ctx.translate(x, c.y); ctx.scale(c.s, c.s * 0.62);
    ctx.fillStyle = `rgba(${Math.round(lerp(196, 232, duskiness))},${Math.round(lerp(214, 168, duskiness))},${Math.round(lerp(228, 168, duskiness))},0.75)`;
    for (const [dx, dy, r] of [[0, 7, 34], [30, 10, 26], [-32, 12, 24], [8, -5, 24]]) {
      ctx.beginPath(); ctx.arc(dx, dy, r, 0, Math.PI * 2); ctx.fill();
    }
    ctx.fillStyle = `rgba(255,${Math.round(lerp(255, 226, duskiness))},${Math.round(lerp(255, 205, duskiness))},0.88)`;
    for (const [dx, dy, r] of [[0, 0, 34], [30, 4, 26], [-32, 6, 24], [8, -12, 24]]) {
      ctx.beginPath(); ctx.arc(dx, dy, r, 0, Math.PI * 2); ctx.fill();
    }
    ctx.restore();
  }

  // Snow-capped peaks far behind everything, left and right shoulders of the valley.
  drawPeak(ctx, 120, WATER_Y, 330, 250, p);
  drawPeak(ctx, 1150, WATER_Y, 380, 290, p);
  drawPeak(ctx, 640, WATER_Y, 460, 205, p);

  // Distant hills, two ridges, hazier behind, then a pine forest along the shore.
  ridge(ctx, 0.74, css(mix(p.top, [70, 110, 96], 0.55), 0.5), 11);
  ridge(ctx, 0.88, css(mix(p.deep, [46, 92, 74], 0.6), 0.85), 23);
  drawPineForest(ctx, p);

  // Golden hour: long light rays fanning from the sun.
  if (weatherId === 'golden' || dayT > 0.8 || dayT < 0.1) {
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    for (let i = 0; i < 7; i++) {
      const ang = -0.5 + i * 0.17 + Math.sin(time * 0.24 + i) * 0.012;
      ctx.fillStyle = `rgba(255,214,140,${0.028 + 0.012 * Math.sin(time * 0.7 + i * 2)})`;
      ctx.beginPath();
      ctx.moveTo(sunX, sunY);
      ctx.lineTo(sunX + Math.cos(ang) * 900, sunY + Math.sin(ang) * 900 - 90);
      ctx.lineTo(sunX + Math.cos(ang + 0.045) * 900, sunY + Math.sin(ang + 0.045) * 900 - 90);
      ctx.closePath(); ctx.fill();
    }
    ctx.restore();
  }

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

function drawPeak(ctx, cx, baseY, wdt, hgt, p) {
  ctx.fillStyle = css(mix(p.top, [96, 118, 148], 0.55), 0.62);
  ctx.beginPath();
  ctx.moveTo(cx - wdt / 2, baseY);
  ctx.lineTo(cx - wdt * 0.16, baseY - hgt * 0.72);
  ctx.lineTo(cx, baseY - hgt);
  ctx.lineTo(cx + wdt * 0.2, baseY - hgt * 0.66);
  ctx.lineTo(cx + wdt / 2, baseY);
  ctx.closePath(); ctx.fill();
  // Sunlit eastern facet, so the peak has a lit face and a shadow face.
  ctx.fillStyle = css(mix(p.sun, [150, 170, 196], 0.45), 0.4);
  ctx.beginPath();
  ctx.moveTo(cx, baseY - hgt);
  ctx.lineTo(cx + wdt * 0.2, baseY - hgt * 0.66);
  ctx.lineTo(cx + wdt / 2, baseY);
  ctx.lineTo(cx + wdt * 0.08, baseY);
  ctx.closePath(); ctx.fill();
  // Snow cap with a jagged lower edge.
  ctx.fillStyle = 'rgba(250,252,255,0.92)';
  ctx.beginPath();
  ctx.moveTo(cx - wdt * 0.085, baseY - hgt * 0.845);
  ctx.lineTo(cx, baseY - hgt);
  ctx.lineTo(cx + wdt * 0.095, baseY - hgt * 0.83);
  ctx.lineTo(cx + wdt * 0.04, baseY - hgt * 0.78);
  ctx.lineTo(cx + wdt * 0.005, baseY - hgt * 0.83);
  ctx.lineTo(cx - wdt * 0.04, baseY - hgt * 0.77);
  ctx.closePath(); ctx.fill();
}

function drawPineForest(ctx, p) {
  for (const pine of PINES) {
    const hgt = 44 * pine.s;
    const baseY = WATER_Y - 2 - pine.tone * 16;
    const tone = mix(p.deep, [30, 74, 52], 0.45 + pine.tone * 0.4);
    ctx.fillStyle = css(tone, 0.92);
    for (let tier = 0; tier < 3; tier++) {
      const tw = (26 - tier * 6) * pine.s;
      const ty = baseY - tier * hgt * 0.3;
      ctx.beginPath();
      ctx.moveTo(pine.x - tw / 2, ty);
      ctx.lineTo(pine.x, ty - hgt * 0.52);
      ctx.lineTo(pine.x + tw / 2, ty);
      ctx.closePath(); ctx.fill();
    }
    ctx.fillStyle = 'rgba(74,52,32,0.9)';
    ctx.fillRect(pine.x - 2, baseY - 3, 4, 6);
  }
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

export function drawWater(ctx, p, dayT, time, spotId = 'shallows', weatherId = 'sunny') {
  const grad = ctx.createLinearGradient(0, WATER_Y, 0, H);
  grad.addColorStop(0, css(mix(p.water, p.low, 0.35)));
  grad.addColorStop(0.18, css(p.water));
  grad.addColorStop(1, css(p.deep));
  ctx.fillStyle = grad;
  ctx.fillRect(0, WATER_Y, W, H - WATER_Y);

  // The lake bed: rocks and swaying weed strands, darker with depth.
  for (const rock of ROCKS) {
    ctx.fillStyle = 'rgba(24,52,64,0.55)';
    ctx.beginPath(); ctx.ellipse(rock.x, H - 8, rock.r, rock.r * 0.45, 0, Math.PI, 0); ctx.fill();
    ctx.fillStyle = 'rgba(190,220,225,0.14)';
    ctx.beginPath(); ctx.ellipse(rock.x - rock.r * 0.25, H - 8 - rock.r * 0.3, rock.r * 0.5, rock.r * 0.18, -0.3, 0, Math.PI * 2); ctx.fill();
  }
  ctx.lineCap = 'round';
  for (const weed of WEEDS) {
    const sway = Math.sin(time * 0.9 + weed.ph) * 9;
    ctx.strokeStyle = 'rgba(38,110,84,0.5)';
    ctx.lineWidth = 4.5;
    ctx.beginPath();
    ctx.moveTo(weed.x, H);
    ctx.quadraticCurveTo(weed.x + weed.lean, H - weed.h * 0.55, weed.x + weed.lean + sway, H - weed.h);
    ctx.stroke();
    ctx.strokeStyle = 'rgba(70,150,105,0.4)';
    ctx.lineWidth = 2.4;
    ctx.beginPath();
    ctx.moveTo(weed.x + 6, H);
    ctx.quadraticCurveTo(weed.x + 6 - weed.lean, H - weed.h * 0.4, weed.x + 6 - weed.lean - sway * 0.7, H - weed.h * 0.78);
    ctx.stroke();
  }
  // God-ray shafts slanting into the water.
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  for (let i = 0; i < 5; i++) {
    const gx = 480 + i * 170 + Math.sin(time * 0.3 + i * 1.7) * 22;
    ctx.fillStyle = 'rgba(200,240,235,0.05)';
    ctx.beginPath();
    ctx.moveTo(gx, WATER_Y); ctx.lineTo(gx + 54, WATER_Y);
    ctx.lineTo(gx - 30, H); ctx.lineTo(gx - 110, H);
    ctx.closePath(); ctx.fill();
  }
  ctx.restore();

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
  for (let row = 0; row < 7; row++) {
    const y = WATER_Y + 14 + row * 36;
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

  // Foam lace along the shoreline where water meets the far bank.
  ctx.strokeStyle = 'rgba(245,252,252,0.55)';
  ctx.lineWidth = 2.4;
  ctx.beginPath();
  for (let x = 0; x <= W; x += 14) {
    const yy = WATER_Y + 3 + Math.sin(x * 0.03 + time * 1.8) * 1.8;
    if (x === 0) ctx.moveTo(x, yy); else ctx.lineTo(x, yy);
  }
  ctx.stroke();

  drawSpotProps(ctx, spotId, time);
  drawBoat(ctx, time, dayT);
  if (weatherId === 'rain') drawRain(ctx, time);
  if (weatherId === 'mist' || spotId === 'cove') drawFogBanks(ctx, time, weatherId === 'mist' ? 0.5 : 0.3);
}

// What makes each spot look like itself: lily pads, lantern buoys, or cove rocks.
export function drawSpotProps(ctx, spotId, time) {
  if (spotId === 'shallows') {
    for (const lily of LILIES) {
      const bob = Math.sin(time * 1.4 + lily.ph) * 1.6;
      ctx.fillStyle = 'rgba(52,128,74,0.9)';
      ctx.beginPath(); ctx.ellipse(lily.x, lily.y + bob, lily.r, lily.r * 0.34, 0, 0.35, Math.PI * 2 - 0.35); ctx.fill();
      ctx.fillStyle = 'rgba(120,190,120,0.65)';
      ctx.beginPath(); ctx.ellipse(lily.x - lily.r * 0.25, lily.y + bob - 1.5, lily.r * 0.5, lily.r * 0.16, 0, 0, Math.PI * 2); ctx.fill();
      if (lily.r > 22) { // a lotus bloom on the big pads
        ctx.fillStyle = '#f2a7c3';
        for (let petal = -1; petal <= 1; petal++) {
          ctx.beginPath(); ctx.ellipse(lily.x + petal * 5, lily.y + bob - 5, 4, 7, petal * 0.5, 0, Math.PI * 2); ctx.fill();
        }
        ctx.fillStyle = '#ffd94d';
        ctx.beginPath(); ctx.arc(lily.x, lily.y + bob - 5, 2.6, 0, Math.PI * 2); ctx.fill();
      }
    }
    // Dragonflies stitching the shallows.
    for (let i = 0; i < 3; i++) {
      const dx = 560 + i * 240 + Math.sin(time * 0.9 + i * 2.4) * 90;
      const dy = WATER_Y - 34 + Math.sin(time * 2.7 + i * 1.9) * 14;
      ctx.strokeStyle = 'rgba(40,90,110,0.85)'; ctx.lineWidth = 2.4; ctx.lineCap = 'round';
      ctx.beginPath(); ctx.moveTo(dx - 7, dy); ctx.lineTo(dx + 8, dy + 2); ctx.stroke();
      ctx.fillStyle = 'rgba(210,240,250,0.65)';
      const flap = Math.sin(time * 40 + i) * 3;
      ctx.beginPath(); ctx.ellipse(dx, dy - 4 - flap * 0.4, 9, 2.6, -0.5, 0, Math.PI * 2); ctx.fill();
      ctx.beginPath(); ctx.ellipse(dx + 2, dy - 4 + flap * 0.4, 9, 2.6, 0.5, 0, Math.PI * 2); ctx.fill();
    }
  } else if (spotId === 'deep') {
    // Lantern buoys marking the deep channel, glowing on the dark water.
    for (const bx of [700, 900, 1090]) {
      const bob = Math.sin(time * 1.6 + bx) * 2.4;
      const glow = ctx.createRadialGradient(bx, WATER_Y + 6 + bob, 2, bx, WATER_Y + 6 + bob, 62);
      glow.addColorStop(0, 'rgba(255,214,130,0.5)');
      glow.addColorStop(1, 'rgba(255,214,130,0)');
      ctx.fillStyle = glow;
      ctx.fillRect(bx - 64, WATER_Y - 58 + bob, 128, 128);
      ctx.fillStyle = '#8a4a2c';
      ctx.beginPath(); ctx.ellipse(bx, WATER_Y + 16 + bob, 17, 6, 0, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#2c3e4a';
      ctx.fillRect(bx - 6, WATER_Y - 12 + bob, 12, 18);
      ctx.fillStyle = '#ffe0a0';
      ctx.fillRect(bx - 4, WATER_Y - 9 + bob, 8, 12);
      ctx.strokeStyle = 'rgba(255,226,170,0.35)'; ctx.lineWidth = 2;
      ctx.beginPath(); ctx.ellipse(bx, WATER_Y + 20 + bob, 30 + Math.sin(time * 2 + bx) * 4, 6, 0, 0, Math.PI * 2); ctx.stroke();
    }
  } else {
    // Cove: mossy boulders breaking the surface, gulls asleep on top.
    for (const [bx, br] of [[620, 46], [880, 62], [1120, 40]]) {
      ctx.fillStyle = '#54666a';
      ctx.beginPath(); ctx.ellipse(bx, WATER_Y + 16, br, br * 0.5, 0, Math.PI, 0); ctx.fill();
      ctx.fillStyle = '#6d8a72';
      ctx.beginPath(); ctx.ellipse(bx - br * 0.2, WATER_Y + 16 - br * 0.34, br * 0.55, br * 0.2, -0.15, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = 'rgba(255,255,255,0.4)'; ctx.lineWidth = 2.4;
      ctx.beginPath(); ctx.ellipse(bx, WATER_Y + 18, br + 12 + Math.sin(time * 1.8 + bx) * 3, 7, 0, 0, Math.PI * 2); ctx.stroke();
      // A sleeping gull.
      const gy = WATER_Y + 12 - br * 0.5;
      ctx.fillStyle = '#eef2f0';
      ctx.beginPath(); ctx.ellipse(bx + 8, gy, 13, 7, -0.15, 0, Math.PI * 2); ctx.fill();
      ctx.beginPath(); ctx.arc(bx + 19, gy - 5, 5.5, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#e9a13c';
      ctx.beginPath(); ctx.moveTo(bx + 24, gy - 5); ctx.lineTo(bx + 32, gy - 3); ctx.lineTo(bx + 24, gy - 2); ctx.closePath(); ctx.fill();
    }
  }
}

// The little rowboat tied off the pier, lantern lit, rocking at anchor.
export function drawBoat(ctx, time, dayT) {
  const x = 1146, y = WATER_Y + 96 + Math.sin(time * 1.25) * 3;
  ctx.save();
  ctx.translate(x, y); ctx.rotate(Math.sin(time * 1.25 + 0.6) * 0.028); ctx.scale(0.86, 0.86);
  ctx.strokeStyle = 'rgba(255,255,255,0.35)'; ctx.lineWidth = 2.2;
  ctx.beginPath(); ctx.ellipse(0, 26, 96, 10, 0, 0, Math.PI * 2); ctx.stroke();
  ctx.fillStyle = '#7c4a2a';
  ctx.beginPath();
  ctx.moveTo(-88, -6); ctx.lineTo(88, -6); ctx.lineTo(62, 24); ctx.quadraticCurveTo(0, 36, -62, 24);
  ctx.closePath(); ctx.fill();
  ctx.fillStyle = '#96603a';
  ctx.fillRect(-88, -12, 176, 9);
  ctx.strokeStyle = 'rgba(60,36,18,0.6)'; ctx.lineWidth = 2;
  for (const px of [-56, -18, 22, 58]) { ctx.beginPath(); ctx.moveTo(px, -3); ctx.lineTo(px - 6, 24); ctx.stroke(); }
  ctx.fillStyle = '#a97c46';
  ctx.fillRect(-52, -20, 44, 9); ctx.fillRect(18, -20, 44, 9);
  // Mast + furled sail + lantern.
  ctx.fillStyle = '#5b4128';
  ctx.fillRect(-3, -118, 6, 108);
  ctx.fillStyle = '#f0e4c8';
  ctx.beginPath();
  ctx.moveTo(3, -112); ctx.quadraticCurveTo(52, -74, 44, -26); ctx.lineTo(3, -26);
  ctx.closePath(); ctx.fill();
  ctx.strokeStyle = 'rgba(150,120,80,0.55)';
  ctx.beginPath(); ctx.moveTo(3, -112); ctx.quadraticCurveTo(40, -72, 36, -26); ctx.stroke();
  ctx.fillStyle = '#c8452c';
  ctx.beginPath(); ctx.moveTo(3, -118); ctx.lineTo(34 + Math.sin(time * 3.2) * 3, -111); ctx.lineTo(3, -104); ctx.closePath(); ctx.fill();
  const lit = dayT < 0.2 || dayT > 0.72;
  if (lit) {
    const glow = ctx.createRadialGradient(-58, -34, 2, -58, -34, 52);
    glow.addColorStop(0, 'rgba(255,214,130,0.55)');
    glow.addColorStop(1, 'rgba(255,214,130,0)');
    ctx.fillStyle = glow;
    ctx.fillRect(-112, -88, 108, 108);
  }
  ctx.fillStyle = '#2c3e4a';
  ctx.fillRect(-64, -44, 12, 16);
  ctx.fillStyle = lit ? '#ffe0a0' : '#9fc6d4';
  ctx.fillRect(-61, -41, 6, 10);
  ctx.restore();
}

export function drawRain(ctx, time) {
  ctx.strokeStyle = 'rgba(200,230,245,0.42)';
  ctx.lineWidth = 1.6; ctx.lineCap = 'round';
  ctx.beginPath();
  for (const drop of RAIN) {
    const y = (drop.y + time * drop.v) % (H + 30) - 15;
    ctx.moveTo(drop.x, y);
    ctx.lineTo(drop.x - 4, y + 15);
  }
  ctx.stroke();
  // Rain rings dimpling the surface.
  ctx.strokeStyle = 'rgba(230,248,252,0.4)';
  ctx.lineWidth = 1.6;
  for (let i = 0; i < 26; i++) {
    const rx = (i * 173 + Math.floor(time * 2.2) * 67) % W;
    const ry = WATER_Y + 12 + ((i * 89) % 210);
    const rr = 3 + ((time * 22 + i * 7) % 11);
    ctx.beginPath(); ctx.ellipse(rx, ry, rr, rr * 0.3, 0, 0, Math.PI * 2); ctx.stroke();
  }
}

export function drawFogBanks(ctx, time, strength) {
  for (let i = 0; i < 6; i++) {
    const fx = ((i * 260 + time * (7 + i * 2.2)) % (W + 420)) - 210;
    const fy = WATER_Y - 26 + (i % 3) * 34;
    const fog = ctx.createRadialGradient(fx, fy, 8, fx, fy, 190);
    fog.addColorStop(0, `rgba(232,242,246,${0.34 * strength + 0.12})`);
    fog.addColorStop(1, 'rgba(232,242,246,0)');
    ctx.fillStyle = fog;
    ctx.save(); ctx.translate(fx, fy); ctx.scale(1, 0.3); ctx.translate(-fx, -fy);
    ctx.fillRect(fx - 200, fy - 200, 400, 400);
    ctx.restore();
  }
}

// A fish leaping clear of the water in an arc (ambient life, and the hooked fish at full surge).
export function drawLeapingFish(ctx, species, x, y, len, dir, tilt) {
  drawFish(ctx, species, x, y, len, dir, 6, tilt);
}

// Little bait portraits for the bait chips.
export function drawBaitIcon(ctx, kind, x, y, time = 0) {
  ctx.save(); ctx.translate(x, y);
  if (kind === 'worm') {
    ctx.strokeStyle = '#d98a7a'; ctx.lineWidth = 5; ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(-11, 4);
    ctx.quadraticCurveTo(-4, -7 + Math.sin(time * 5) * 2, 3, 2);
    ctx.quadraticCurveTo(8, 8, 12, -2);
    ctx.stroke();
    ctx.strokeStyle = 'rgba(150,70,58,0.7)'; ctx.lineWidth = 1.6;
    for (const sx of [-6, 0, 6]) { ctx.beginPath(); ctx.moveTo(sx, -3); ctx.lineTo(sx, 4); ctx.stroke(); }
  } else if (kind === 'shrimp') {
    ctx.strokeStyle = '#f09a6a'; ctx.lineWidth = 6; ctx.lineCap = 'round';
    ctx.beginPath(); ctx.arc(0, 0, 9, -0.4, Math.PI * 1.25); ctx.stroke();
    ctx.strokeStyle = '#c96a3a'; ctx.lineWidth = 2;
    for (let i = 0; i < 4; i++) {
      const a = -0.2 + i * 0.75;
      ctx.beginPath();
      ctx.moveTo(Math.cos(a) * 5, Math.sin(a) * 5);
      ctx.lineTo(Math.cos(a) * 12, Math.sin(a) * 12);
      ctx.stroke();
    }
    ctx.fillStyle = '#7a3c1c';
    ctx.beginPath(); ctx.arc(9, -5, 2, 0, Math.PI * 2); ctx.fill();
  } else {
    // Firefly jar: glass, lid, and three lit fireflies.
    ctx.fillStyle = 'rgba(200,235,240,0.35)';
    roundRect(ctx, -9, -8, 18, 19, 4); ctx.fill();
    ctx.strokeStyle = 'rgba(230,248,252,0.8)'; ctx.lineWidth = 1.8;
    roundRect(ctx, -9, -8, 18, 19, 4); ctx.stroke();
    ctx.fillStyle = '#8a6742';
    ctx.fillRect(-8, -13, 16, 6);
    for (let i = 0; i < 3; i++) {
      const fx = Math.sin(time * 2.6 + i * 2.2) * 5;
      const fy = Math.cos(time * 3.1 + i * 1.7) * 4;
      const glow = ctx.createRadialGradient(fx, fy, 0.5, fx, fy, 8);
      glow.addColorStop(0, 'rgba(255,240,160,0.95)');
      glow.addColorStop(1, 'rgba(255,240,160,0)');
      ctx.fillStyle = glow;
      ctx.fillRect(fx - 8, fy - 8, 16, 16);
      ctx.fillStyle = '#fff3b0';
      ctx.beginPath(); ctx.arc(fx, fy, 1.8, 0, Math.PI * 2); ctx.fill();
    }
  }
  ctx.restore();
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

// Species silhouettes: each fish reads as itself at a glance — the eel is a ribbon,
// the pike is all jaw, the sturgeon wears armour, the leviathan wears a crown.
// depth = body height / length, snout = how far the nose pushes past the body,
// tail: fork | round | shark | ribbon, jaw: a toothed beak, whiskers, crown, plates.
const FISH_SHAPES = {
  minnow:    { depth: 0.34, snout: 0.00, tail: 'fork' },
  perch:     { depth: 0.48, snout: 0.00, tail: 'fork', spiny: true },
  carp:      { depth: 0.52, snout: 0.02, tail: 'round', barbels: true },
  trout:     { depth: 0.40, snout: 0.03, tail: 'fork' },
  darter:    { depth: 0.30, snout: 0.05, tail: 'fork', spiny: true },
  koi:       { depth: 0.50, snout: 0.02, tail: 'round', barbels: true, flowing: true },
  eel:       { depth: 0.22, snout: 0.04, tail: 'ribbon' },
  catfish:   { depth: 0.44, snout: 0.06, tail: 'round', whiskers: true, lantern: true },
  sturgeon:  { depth: 0.36, snout: 0.14, tail: 'shark', plates: true },
  pike:      { depth: 0.32, snout: 0.16, tail: 'fork', jaw: true },
  gar:       { depth: 0.28, snout: 0.20, tail: 'round', jaw: true },
  leviathan: { depth: 0.46, snout: 0.04, tail: 'round', crown: true, flowing: true },
};

// The hero fish drawing: species silhouette, belly, fins, pattern, eye. dir=1 faces right.
export function drawFish(ctx, species, x, y, len, dir = 1, wiggle = 0, tilt = 0) {
  const shape = FISH_SHAPES[species.id] || { depth: 0.42, snout: 0, tail: 'fork' };
  ctx.save();
  ctx.translate(x, y); ctx.rotate(tilt); ctx.scale(dir, 1);
  const hgt = len * shape.depth;
  const nose = len * (0.52 + shape.snout);
  const tailSwing = Math.sin(wiggle) * len * 0.1;
  const sway = Math.sin(wiggle * 0.9) * len * 0.02;

  if (species.pattern === 'glow' || shape.crown) {
    const glowA = (shape.crown ? 0.5 : 0.45) * Math.min(1, len / 170);
    const glow = ctx.createRadialGradient(0, 0, 2, 0, 0, len * 0.9);
    glow.addColorStop(0, shape.crown ? `rgba(255,217,77,${glowA})` : `rgba(255,236,170,${glowA})`);
    glow.addColorStop(1, 'rgba(255,236,170,0)');
    ctx.fillStyle = glow;
    ctx.fillRect(-len, -len * 0.75, len * 2.1, len * 1.5);
  }

  // Tail fin, shaped per species.
  ctx.fillStyle = species.fin;
  ctx.beginPath();
  if (shape.tail === 'ribbon') {
    ctx.moveTo(-len * 0.4, -hgt * 0.3);
    ctx.quadraticCurveTo(-len * 0.75, -hgt * 0.5 + tailSwing, -len * 0.92, tailSwing * 1.4);
    ctx.quadraticCurveTo(-len * 0.75, hgt * 0.5 + tailSwing, -len * 0.4, hgt * 0.3);
  } else if (shape.tail === 'shark') {
    ctx.moveTo(-len * 0.42, 0);
    ctx.quadraticCurveTo(-len * 0.66, -hgt * 0.95 + tailSwing, -len * 0.8, -hgt * 1.05 + tailSwing);
    ctx.quadraticCurveTo(-len * 0.6, -hgt * 0.15, -len * 0.62, hgt * 0.4 + tailSwing);
    ctx.quadraticCurveTo(-len * 0.52, hgt * 0.2, -len * 0.42, 0);
  } else if (shape.tail === 'round') {
    const flow = shape.flowing ? 1.14 : 1;
    ctx.moveTo(-len * 0.42, 0);
    ctx.quadraticCurveTo(-len * 0.78 * flow, -hgt * 0.66 + tailSwing, -len * 0.82 * flow, tailSwing);
    ctx.quadraticCurveTo(-len * 0.78 * flow, hgt * 0.66 + tailSwing, -len * 0.42, 0);
  } else {
    ctx.moveTo(-len * 0.42, 0);
    ctx.quadraticCurveTo(-len * 0.72, -hgt * 0.68 + tailSwing, -len * 0.8, -hgt * 0.62 + tailSwing);
    ctx.quadraticCurveTo(-len * 0.62, 0, -len * 0.8, hgt * 0.62 + tailSwing);
    ctx.quadraticCurveTo(-len * 0.72, hgt * 0.68 + tailSwing, -len * 0.42, 0);
  }
  ctx.closePath(); ctx.fill();

  // Dorsal fin: spiny sail, crown spikes, or a smooth sweep.
  ctx.beginPath();
  if (shape.crown) {
    for (let i = 0; i < 5; i++) {
      const fx = -len * 0.24 + i * len * 0.13;
      const fy = -hgt * (0.44 + Math.sin(i / 4 * Math.PI) * 0.2);
      ctx.moveTo(fx, fy + hgt * 0.12);
      ctx.lineTo(fx + len * 0.045, fy - len * (0.07 + Math.sin(i / 4 * Math.PI) * 0.075));
      ctx.lineTo(fx + len * 0.1, fy + hgt * 0.1);
    }
  } else if (shape.spiny) {
    ctx.moveTo(-len * 0.22, -hgt * 0.4);
    for (let i = 0; i < 6; i++) {
      const fx = -len * 0.22 + i * len * 0.085;
      ctx.lineTo(fx + len * 0.04, -hgt * (0.86 - i * 0.07));
      ctx.lineTo(fx + len * 0.085, -hgt * 0.44);
    }
    ctx.closePath();
  } else if (shape.tail !== 'ribbon') {
    ctx.moveTo(-len * 0.18, -hgt * 0.42);
    ctx.quadraticCurveTo(len * 0.05, -hgt * 0.98, len * 0.26, -hgt * 0.4);
    ctx.quadraticCurveTo(len * 0.02, -hgt * 0.3, -len * 0.18, -hgt * 0.42);
  }
  ctx.fill();

  // Body with a glossy back-to-belly gradient and a rim of light along the spine.
  const bodyGrad = ctx.createLinearGradient(0, -hgt / 2, 0, hgt / 2);
  bodyGrad.addColorStop(0, species.body);
  bodyGrad.addColorStop(0.5, species.body);
  bodyGrad.addColorStop(0.82, species.belly);
  bodyGrad.addColorStop(1, species.belly);
  ctx.fillStyle = bodyGrad;
  ctx.beginPath();
  ctx.moveTo(-len * 0.46, sway);
  ctx.quadraticCurveTo(-len * 0.12, -hgt * 0.6 + sway, len * 0.3, -hgt * 0.36);
  ctx.quadraticCurveTo(nose, -hgt * 0.14, nose, 0);
  ctx.quadraticCurveTo(nose, hgt * 0.14, len * 0.3, hgt * 0.36);
  ctx.quadraticCurveTo(-len * 0.12, hgt * 0.6 + sway, -len * 0.46, sway);
  ctx.fill();
  ctx.strokeStyle = 'rgba(255,255,255,0.35)';
  ctx.lineWidth = Math.max(1, len * 0.012);
  ctx.beginPath();
  ctx.moveTo(-len * 0.4, -hgt * 0.16 + sway);
  ctx.quadraticCurveTo(-len * 0.1, -hgt * 0.52 + sway, len * 0.32, -hgt * 0.3);
  ctx.stroke();

  // Pattern, clipped to the body outline (re-traced: the spine highlight took the path).
  ctx.save();
  ctx.beginPath();
  ctx.moveTo(-len * 0.46, sway);
  ctx.quadraticCurveTo(-len * 0.12, -hgt * 0.6 + sway, len * 0.3, -hgt * 0.36);
  ctx.quadraticCurveTo(nose, -hgt * 0.14, nose, 0);
  ctx.quadraticCurveTo(nose, hgt * 0.14, len * 0.3, hgt * 0.36);
  ctx.quadraticCurveTo(-len * 0.12, hgt * 0.6 + sway, -len * 0.46, sway);
  ctx.clip();
  // Scale sheen: two soft diagonal bands of light across the flank.
  ctx.fillStyle = 'rgba(255,255,255,0.13)';
  ctx.save(); ctx.rotate(-0.5);
  ctx.fillRect(-len * 0.3, -hgt, len * 0.16, hgt * 2);
  ctx.fillRect(len * 0.02, -hgt, len * 0.07, hgt * 2);
  ctx.restore();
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

  // Armour plates along the sturgeon's flank.
  if (shape.plates) {
    ctx.fillStyle = 'rgba(230,240,245,0.75)';
    for (let i = 0; i < 7; i++) {
      const px = -len * 0.36 + i * len * 0.11;
      ctx.beginPath();
      ctx.moveTo(px, -hgt * 0.34); ctx.lineTo(px + len * 0.045, -hgt * 0.12); ctx.lineTo(px - len * 0.01, -hgt * 0.1);
      ctx.closePath(); ctx.fill();
    }
  }

  // Gill curve, pectoral fin, eye, mouth.
  ctx.strokeStyle = 'rgba(20,34,40,0.35)'; ctx.lineWidth = Math.max(1.4, len * 0.016);
  ctx.beginPath(); ctx.arc(len * 0.3, 0, hgt * 0.36, -1.1, 1.1); ctx.stroke();
  ctx.fillStyle = species.fin; ctx.globalAlpha = 0.9;
  ctx.beginPath();
  ctx.moveTo(len * 0.14, hgt * 0.14);
  ctx.quadraticCurveTo(-len * 0.06, hgt * (shape.flowing ? 0.85 : 0.55) + tailSwing * 0.4, len * 0.2, hgt * 0.42);
  ctx.closePath(); ctx.fill();
  ctx.globalAlpha = 1;
  const eyeX = len * 0.38 + shape.snout * len * 0.35;
  ctx.fillStyle = '#fff';
  ctx.beginPath(); ctx.arc(eyeX, -hgt * 0.14, Math.max(2.6, len * 0.048), 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#16232b';
  ctx.beginPath(); ctx.arc(eyeX + len * 0.014, -hgt * 0.14, Math.max(1.5, len * 0.028), 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#fff';
  ctx.beginPath(); ctx.arc(eyeX + len * 0.026, -hgt * 0.2, Math.max(0.8, len * 0.011), 0, Math.PI * 2); ctx.fill();

  // Faces that tell the species: toothed jaw, whiskers, barbels, a harbour lantern.
  if (shape.jaw) {
    ctx.strokeStyle = 'rgba(20,34,40,0.7)'; ctx.lineWidth = Math.max(1.4, len * 0.015);
    ctx.beginPath(); ctx.moveTo(len * 0.34, hgt * 0.1); ctx.lineTo(nose - len * 0.01, hgt * 0.03); ctx.stroke();
    ctx.fillStyle = '#fff8e8';
    for (let i = 0; i < 5; i++) {
      const tx = len * 0.4 + i * (nose - len * 0.44) / 5;
      ctx.beginPath();
      ctx.moveTo(tx, hgt * 0.085); ctx.lineTo(tx + len * 0.016, hgt * 0.085); ctx.lineTo(tx + len * 0.008, hgt * 0.2);
      ctx.closePath(); ctx.fill();
    }
  } else {
    ctx.strokeStyle = 'rgba(20,34,40,0.55)'; ctx.lineWidth = Math.max(1.3, len * 0.014);
    ctx.beginPath(); ctx.arc(nose - len * 0.02, hgt * 0.05, len * 0.045, 0.4, 2.4); ctx.stroke();
  }
  if (shape.whiskers || shape.barbels) {
    const reach = shape.whiskers ? 0.3 : 0.13;
    ctx.strokeStyle = 'rgba(240,244,240,0.85)'; ctx.lineWidth = Math.max(1.2, len * 0.013); ctx.lineCap = 'round';
    for (const s of [-1, 1]) {
      ctx.beginPath();
      ctx.moveTo(nose - len * 0.04, hgt * 0.08 * s);
      ctx.quadraticCurveTo(nose + len * reach * 0.6, hgt * 0.3 * s + tailSwing * 0.3, nose + len * reach, hgt * 0.52 * s + tailSwing * 0.5);
      ctx.stroke();
    }
  }
  if (shape.lantern) {
    const lx = nose + len * 0.1, ly = -hgt * 0.72 + Math.sin(wiggle * 0.7) * len * 0.02;
    ctx.strokeStyle = 'rgba(240,244,240,0.8)'; ctx.lineWidth = Math.max(1.2, len * 0.012);
    ctx.beginPath(); ctx.moveTo(len * 0.4, -hgt * 0.4); ctx.quadraticCurveTo(len * 0.56, -hgt * 0.85, lx, ly); ctx.stroke();
    const lamp = ctx.createRadialGradient(lx, ly, 1, lx, ly, len * 0.22);
    lamp.addColorStop(0, 'rgba(255,240,180,0.95)');
    lamp.addColorStop(1, 'rgba(255,240,180,0)');
    ctx.fillStyle = lamp;
    ctx.fillRect(lx - len * 0.22, ly - len * 0.22, len * 0.44, len * 0.44);
    ctx.fillStyle = '#fff3b0';
    ctx.beginPath(); ctx.arc(lx, ly, Math.max(2.4, len * 0.035), 0, Math.PI * 2); ctx.fill();
  }
  ctx.restore();
}

// Undiscovered species in the ledger: a dark silhouette with a question in its eye.
export function drawSilhouetteFish(ctx, species, x, y, len) {
  const ghost = { ...species, body: '#22333e', belly: '#2c424f', fin: '#1a2831', pattern: 'plain' };
  ctx.save();
  ctx.globalAlpha = 0.92;
  drawFish(ctx, ghost, x, y, len, 1, 0);
  ctx.restore();
}

// Foreground framing: out-of-focus reeds and grass along the bottom corners,
// so the lake has depth in front of the pier as well as behind it.
export function drawForeground(ctx, time, dayT) {
  const dark = dayT > 0.82 || dayT < 0.08;
  ctx.save();
  ctx.lineCap = 'round';
  for (const [baseX, spread, count] of [[-10, 190, 15], [W + 10, -210, 15]]) {
    for (let i = 0; i < count; i++) {
      const seed = makeRng(i * 37 + (baseX < 0 ? 5 : 91))();
      const x = baseX + spread * seed;
      const hgt = 90 + seed * 130;
      const sway = Math.sin(time * 1.1 + i * 1.7) * 7;
      ctx.strokeStyle = dark ? 'rgba(10,26,24,0.92)' : 'rgba(22,58,48,0.88)';
      ctx.lineWidth = 5 + seed * 4;
      ctx.beginPath();
      ctx.moveTo(x, H + 6);
      ctx.quadraticCurveTo(x + sway * 0.4, H - hgt * 0.6, x + sway + (baseX < 0 ? 14 : -14), H - hgt);
      ctx.stroke();
      if (seed > 0.55) {
        ctx.fillStyle = dark ? 'rgba(16,30,26,0.95)' : 'rgba(96,66,38,0.95)';
        ctx.beginPath();
        ctx.ellipse(x + sway + (baseX < 0 ? 14 : -14), H - hgt - 8, 5, 15, sway * 0.02, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  }
  ctx.restore();
}

// Fireflies over the water at dawn and dusk — the lake's own small lanterns.
export function drawFireflies(ctx, time, dayT) {
  const strength = Math.max(0, 1 - Math.abs(dayT - 0.92) / 0.22, 1 - Math.abs(dayT - 0.04) / 0.14);
  if (strength <= 0.02) return;
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  for (let i = 0; i < 26; i++) {
    const fx = 380 + ((i * 173 + Math.sin(time * 0.4 + i * 2.3) * 60 + 900) % 860);
    const fy = WATER_Y - 30 - ((i * 61) % 120) + Math.sin(time * 1.3 + i * 1.9) * 12;
    const pulse = 0.35 + 0.65 * Math.max(0, Math.sin(time * 2.2 + i * 2.7));
    const glow = ctx.createRadialGradient(fx, fy, 0.5, fx, fy, 11);
    glow.addColorStop(0, `rgba(255,240,160,${0.8 * pulse * strength})`);
    glow.addColorStop(1, 'rgba(255,240,160,0)');
    ctx.fillStyle = glow;
    ctx.fillRect(fx - 11, fy - 11, 22, 22);
  }
  ctx.restore();
}

// A soft vignette and warm grade: the frame feels like a photograph of golden hour.
export function drawVignette(ctx, dayT) {
  const v = ctx.createRadialGradient(W / 2, H / 2 - 30, H * 0.42, W / 2, H / 2, H * 0.95);
  v.addColorStop(0, 'rgba(0,0,0,0)');
  v.addColorStop(1, 'rgba(4,16,24,0.38)');
  ctx.fillStyle = v;
  ctx.fillRect(0, 0, W, H);
  if (dayT > 0.72 || dayT < 0.14) {
    ctx.save();
    ctx.globalCompositeOperation = 'overlay';
    ctx.fillStyle = 'rgba(255,166,88,0.16)';
    ctx.fillRect(0, 0, W, H);
    ctx.restore();
  }
}

// Mini spot glyphs for the spot tabs: reeds, a lantern buoy, fog over rocks.
export function drawSpotIcon(ctx, spotId, x, y, time = 0) {
  ctx.save(); ctx.translate(x, y); ctx.lineCap = 'round';
  if (spotId === 'shallows') {
    ctx.strokeStyle = '#8fd18b'; ctx.lineWidth = 2.6;
    for (const dx of [-7, 0, 7]) {
      ctx.beginPath(); ctx.moveTo(dx, 9);
      ctx.quadraticCurveTo(dx + Math.sin(time * 1.6 + dx) * 2, -2, dx + 2, -10);
      ctx.stroke();
    }
    ctx.fillStyle = '#6d4c2f';
    ctx.beginPath(); ctx.ellipse(2, -12, 2.6, 5.5, 0.2, 0, Math.PI * 2); ctx.fill();
  } else if (spotId === 'deep') {
    const glow = ctx.createRadialGradient(0, -2, 1, 0, -2, 15);
    glow.addColorStop(0, 'rgba(255,224,150,0.9)');
    glow.addColorStop(1, 'rgba(255,224,150,0)');
    ctx.fillStyle = glow; ctx.fillRect(-15, -17, 30, 30);
    ctx.fillStyle = '#2c3e4a'; ctx.fillRect(-5, -10, 10, 14);
    ctx.fillStyle = '#ffe0a0'; ctx.fillRect(-3, -8, 6, 10);
    ctx.strokeStyle = 'rgba(180,225,240,0.8)'; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.ellipse(0, 8, 11, 3, 0, 0, Math.PI * 2); ctx.stroke();
  } else {
    ctx.fillStyle = '#8fa8b8';
    ctx.beginPath(); ctx.ellipse(0, 8, 12, 6, 0, Math.PI, 0); ctx.fill();
    ctx.strokeStyle = 'rgba(235,245,248,0.9)'; ctx.lineWidth = 2.6;
    for (const dy of [-8, -2]) {
      ctx.beginPath();
      ctx.moveTo(-12, dy);
      ctx.quadraticCurveTo(-4, dy - 4, 2, dy);
      ctx.quadraticCurveTo(8, dy + 3, 13, dy - 1);
      ctx.stroke();
    }
  }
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

  // Wooden sign at the pier root, crates and a barrel stacked behind the angler.
  ctx.fillStyle = '#5b4128';
  ctx.fillRect(52, deckY - 108, 8, 96);
  ctx.fillStyle = '#8a6742';
  roundRect(ctx, 14, deckY - 142, 150, 40, 6); ctx.fill();
  ctx.strokeStyle = 'rgba(60,36,18,0.7)'; ctx.lineWidth = 2;
  roundRect(ctx, 14, deckY - 142, 150, 40, 6); ctx.stroke();
  text(ctx, 'TIDELEDGER PIER', 89, deckY - 128, { size: 14.5, align: 'center', color: '#ffe9c4' });
  text(ctx, 'mind the cat · est. day 1', 89, deckY - 111, { size: 11.5, align: 'center', color: '#e8d3ac', weight: 'italic' });
  ctx.fillStyle = '#96603a';
  ctx.fillRect(96, deckY - 44, 38, 32);
  ctx.fillRect(104, deckY - 72, 32, 28);
  ctx.strokeStyle = 'rgba(60,36,18,0.65)'; ctx.lineWidth = 2;
  ctx.strokeRect(96, deckY - 44, 38, 32);
  ctx.strokeRect(104, deckY - 72, 32, 28);
  ctx.beginPath(); ctx.moveTo(96, deckY - 44); ctx.lineTo(134, deckY - 12); ctx.moveTo(134, deckY - 44); ctx.lineTo(96, deckY - 12); ctx.stroke();
  ctx.fillStyle = '#7c5a38';
  ctx.beginPath(); ctx.ellipse(158, deckY - 28, 15, 17, 0, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = '#4a3823'; ctx.lineWidth = 2.4;
  ctx.beginPath(); ctx.ellipse(158, deckY - 38, 14.5, 4.5, 0, 0, Math.PI); ctx.stroke();
  ctx.beginPath(); ctx.ellipse(158, deckY - 18, 14.5, 4.5, 0, 0, Math.PI); ctx.stroke();

  // Creel basket + bucket beside the angler.
  drawCreel(ctx, 196, deckY - 12);
  drawPierCat(ctx, 316, deckY - 12, time);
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
  const base = { x: 286 + armPose * 10, y: WATER_Y - 78 - armPose * 14 };
  const tip = { x: 400 - rodBend * 52 - armPose * 26, y: WATER_Y - 196 + rodBend * 40 - armPose * 24 };
  return { base, tip };
}

// The pier cat: supervisor of all fishing, paid in minnows. Tail flicks, ears track the bobber.
export function drawPierCat(ctx, x, baseY, time) {
  ctx.save(); ctx.translate(x, baseY);
  const flick = Math.sin(time * 2.1) * 6;
  ctx.strokeStyle = '#3a3f4a'; ctx.lineWidth = 6; ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(12, -4);
  ctx.quadraticCurveTo(30, -6, 32 + flick, -26);
  ctx.stroke();
  ctx.fillStyle = '#454b58';
  ctx.beginPath(); ctx.ellipse(0, -14, 16, 15, 0, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#e8e2d4';
  ctx.beginPath(); ctx.ellipse(4, -8, 8, 9, 0, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#454b58';
  ctx.beginPath(); ctx.arc(2, -34, 11, 0, Math.PI * 2); ctx.fill();
  for (const earX of [-6, 9]) {
    ctx.beginPath();
    ctx.moveTo(earX - 5, -40); ctx.lineTo(earX, -52); ctx.lineTo(earX + 6, -41);
    ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#e8a7b8';
    ctx.beginPath();
    ctx.moveTo(earX - 2.4, -41); ctx.lineTo(earX, -48); ctx.lineTo(earX + 3, -41.6);
    ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#454b58';
  }
  ctx.fillStyle = '#ffd94d';
  ctx.beginPath(); ctx.ellipse(-2, -34, 2.2, 3, 0, 0, Math.PI * 2); ctx.fill();
  ctx.beginPath(); ctx.ellipse(7, -34, 2.2, 3, 0, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#16232b';
  ctx.fillRect(-2.7, -37, 1.4, 6); ctx.fillRect(6.3, -37, 1.4, 6);
  ctx.fillStyle = '#e8a7b8';
  ctx.beginPath(); ctx.moveTo(1, -29); ctx.lineTo(4.4, -29); ctx.lineTo(2.7, -26.6); ctx.closePath(); ctx.fill();
  ctx.strokeStyle = 'rgba(240,240,240,0.75)'; ctx.lineWidth = 1.2;
  for (const side of [-1, 1]) {
    ctx.beginPath(); ctx.moveTo(2.7 + side * 5, -28); ctx.lineTo(2.7 + side * 15, -29.5); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(2.7 + side * 5, -26.4); ctx.lineTo(2.7 + side * 14, -24.6); ctx.stroke();
  }
  ctx.fillStyle = '#3a3f4a';
  ctx.beginPath(); ctx.ellipse(-6, -2, 7, 3.4, 0, 0, Math.PI * 2); ctx.fill();
  ctx.beginPath(); ctx.ellipse(9, -2, 7, 3.4, 0, 0, Math.PI * 2); ctx.fill();
  ctx.restore();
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
