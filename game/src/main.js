// Tideledger — One Day on the Pier.
// Aim with the mouse, hold to charge a cast, wait for the bite, then work the reel:
// hold to wind in, ease off when the fish surges or the line will snap. Every catch is
// written into the ledger; sell the creel and buy better gear before dusk closes the day.

import { W, H, WATER_Y, SPECIES, RARITY, UPGRADES, DAY_SECONDS, makeRng, pickSpecies, rollCatch } from './data.js';
import { drawSky, drawWater, drawPier, drawFish, drawShadowFish, panel, roundRect, text, coinIcon, rodTip } from './art.js';
import { sfx, setSound, soundOn, startAmbient } from './audio.js';

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
document.getElementById('fallback').style.display = 'none';

const params = new URLSearchParams(location.search);
const SHOT = params.get('shot'); // staged screenshot scenes: cast | hook | catch | shop
const rng = makeRng(SHOT ? 424242 : (Date.now() % 2147483647));

// ---------- persistent progress ----------
const SAVE_KEY = 'tideledger-save-v1';
function freshSave() {
  return { day: 1, coins: 25, gear: { rod: 0, line: 0, lure: 0, creel: 0 }, log: {}, bestDay: 0, totalCaught: 0 };
}
function loadSave() {
  if (SHOT) return freshSave();
  try {
    const raw = localStorage.getItem(SAVE_KEY);
    if (raw) return { ...freshSave(), ...JSON.parse(raw) };
  } catch { /* private mode etc. — play unsaved */ }
  return freshSave();
}
const save = loadSave();
function persist() {
  if (SHOT) return;
  try { localStorage.setItem(SAVE_KEY, JSON.stringify(save)); } catch { /* ignore */ }
}

// ---------- run state ----------
const G = {
  mode: 'title',          // title | aim | charge | cast | wait | bite | reel | catch | shop | dayend
  time: 0,                // animation clock
  dayT: 0.06,             // 0 dawn .. 1 dusk
  aimX: 820,              // where the player wants the bobber to land
  charge: 0, chargeDir: 1,
  castT: 0, castFrom: null, castTo: null,
  bobber: null,           // {x, y}
  waitT: 0, biteAt: 0, biteWindow: 0,
  hooked: null,           // rollCatch result + fight state
  distance: 1, tension: 0, slackT: 0, surgeT: 0, surging: false,
  creel: [],              // catches waiting to be sold
  dayCaught: 0, dayEarned: 0, dayBest: null,
  message: '', messageT: 0,
  particles: [], ripples: [],
  shadows: [],
  buttons: [],
  mouse: { x: 820, y: 340, down: false },
  holding: false,
  rodBend: 0, armPose: 0,
  shopFrom: 'aim',
  newSpecies: false,
  shake: 0,
};

const TENSION_CAP = [100, 115, 135, 160];
const CREEL_BONUS = [1, 1.15, 1.35, 1.6];
const CAST_RANGE = [880, 980, 1080, 1180];

function say(msg, secs = 2.6) { G.message = msg; G.messageT = secs; }
function creelValue() {
  const base = G.creel.reduce((s, c) => s + c.value, 0);
  return Math.round(base * CREEL_BONUS[save.gear.creel]);
}

for (let i = 0; i < 7; i++) {
  G.shadows.push({
    x: 430 + rng() * 760, y: WATER_Y + 34 + rng() * 110,
    len: 34 + rng() * 60, dir: rng() < 0.5 ? -1 : 1,
    speed: 12 + rng() * 26, ph: rng() * 6.28,
  });
}

// ---------- particles & ripples ----------
function splash(x, y, n = 26, spread = 130) {
  for (let i = 0; i < n; i++) {
    const a = -Math.PI / 2 + (rng() - 0.5) * 1.5;
    const v = 60 + rng() * spread;
    G.particles.push({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, life: 0.55 + rng() * 0.5, t: 0, r: 1.6 + rng() * 2.6, color: 'rgba(225,246,252,' });
  }
  G.ripples.push({ x, y: y + 3, r: 6, t: 0 });
}
function sparkle(x, y, n = 22) {
  for (let i = 0; i < n; i++) {
    const a = rng() * Math.PI * 2, v = 26 + rng() * 90;
    G.particles.push({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v - 40, life: 0.7 + rng() * 0.6, t: 0, r: 1.8 + rng() * 2.4, color: 'rgba(255,224,138,' });
  }
}

// ---------- flow ----------
function startDay() {
  G.dayT = 0.04;
  G.dayCaught = 0; G.dayEarned = 0; G.dayBest = null;
  G.mode = 'aim';
  say(`Day ${save.day} — the lake is waking up. Cast when ready.`, 3.4);
}

function beginCharge() {
  if (G.mode !== 'aim') return;
  G.mode = 'charge';
  G.charge = 0; G.chargeDir = 1;
}

function releaseCast() {
  if (G.mode !== 'charge') return;
  const power = G.charge;
  const reach = 430 + (CAST_RANGE[save.gear.rod] - 430) * power;
  const targetX = Math.min(G.aimX, reach);
  const tip = rodTip(0, 1).tip;
  G.castFrom = { x: tip.x, y: tip.y };
  G.castTo = { x: Math.max(430, targetX), y: WATER_Y + 8 + power * 26 };
  G.castT = 0;
  G.mode = 'cast';
  G.armPose = 1;
  sfx.cast();
}

function landBobber() {
  G.bobber = { ...G.castTo };
  G.mode = 'wait';
  G.waitT = 0;
  const lure = save.gear.lure;
  G.biteAt = 1.6 + rng() * Math.max(1.2, 4.6 - lure * 0.9);
  splash(G.bobber.x, WATER_Y + 6, 22, 110);
  sfx.splash();
}

function startBite() {
  G.mode = 'bite';
  G.biteWindow = 0.95;
  splash(G.bobber.x, WATER_Y + 4, 16, 90);
  sfx.bite();
}

function hookFish() {
  const depth = Math.max(0, Math.min(1, (G.bobber.x - 500) / 640));
  const species = pickSpecies(rng, save.gear.lure, depth);
  G.hooked = rollCatch(rng, species);
  G.distance = 0.55 + depth * 0.45;
  G.tension = 26;
  G.slackT = 0;
  G.surgeT = 1.1 + rng() * 1.4;
  G.surging = false;
  G.mode = 'reel';
  splash(G.bobber.x, WATER_Y + 4, 30, 150);
  sfx.hook();
  say('Hooked! Hold to reel — ease off when it surges!', 2.2);
}

function loseFish(reason) {
  if (reason === 'snap') { sfx.snap(); say('The line snapped! A stronger line would hold that one.', 3); }
  else if (reason === 'slack') { sfx.escape(); say('Too much slack — it shook the hook free.', 3); }
  else { sfx.escape(); say('It slipped away at the last moment…', 2.6); }
  if (G.bobber) splash(G.bobber.x, WATER_Y + 6, 24, 130);
  G.hooked = null; G.bobber = null; G.rodBend = 0;
  G.mode = 'aim';
}

function landCatch() {
  const c = G.hooked;
  G.creel.push(c);
  G.dayCaught++;
  save.totalCaught++;
  const entry = save.log[c.species.id] || { count: 0, bestKg: 0 };
  G.newSpecies = entry.count === 0;
  entry.count++;
  entry.bestKg = Math.max(entry.bestKg, c.kg);
  save.log[c.species.id] = entry;
  if (!G.dayBest || c.value > G.dayBest.value) G.dayBest = c;
  persist();
  G.mode = 'catch';
  G.rodBend = 0;
  sparkle(640, 210, c.species.rarity >= 2 ? 40 : 22);
  sfx.catchJingle(c.species.rarity >= 2);
}

function sellCreel() {
  if (!G.creel.length) { sfx.denied(); say('The creel is empty — catch something first.', 2.2); return; }
  const got = creelValue();
  save.coins += got;
  G.dayEarned += got;
  G.creel = [];
  persist();
  sfx.coin();
  say(`Sold the day's catch for ${got} coins.`, 2.8);
}

function buyUpgrade(up) {
  const tier = save.gear[up.id];
  if (tier >= 3) { sfx.denied(); return; }
  const price = up.tiers[tier];
  if (save.coins < price) { sfx.denied(); say(`Not enough coins — ${up.name} costs ${price}.`, 2.4); return; }
  save.coins -= price;
  save.gear[up.id]++;
  persist();
  sfx.buy();
  say(`${up.name} upgraded to tier ${save.gear[up.id]}.`, 2.6);
}

function endDay() {
  if (G.creel.length) {
    const got = creelValue();
    save.coins += got;
    G.dayEarned += got;
    G.creel = [];
  }
  save.bestDay = Math.max(save.bestDay, G.dayEarned);
  persist();
  G.mode = 'dayend';
  sfx.dusk();
}

function nextDay() {
  save.day++;
  persist();
  startDay();
}

// ---------- update ----------
function update(dt) {
  G.time += dt;
  if (G.messageT > 0) G.messageT -= dt;
  G.shake = Math.max(0, G.shake - dt * 3);

  // Ambient shadow fish drift and turn at the edges.
  for (const s of G.shadows) {
    s.x += s.dir * s.speed * dt;
    s.y += Math.sin(G.time * 0.8 + s.ph) * 6 * dt;
    if (s.x < 400) s.dir = 1;
    if (s.x > 1230) s.dir = -1;
  }
  // Particles & ripples.
  for (const p of G.particles) { p.t += dt; p.x += p.vx * dt; p.y += p.vy * dt; p.vy += 420 * dt; }
  G.particles = G.particles.filter((p) => p.t < p.life);
  for (const r of G.ripples) { r.t += dt; r.r += 46 * dt; }
  G.ripples = G.ripples.filter((r) => r.t < 1.5);

  const fishing = ['aim', 'charge', 'cast', 'wait', 'bite', 'reel'].includes(G.mode);
  if (fishing) {
    G.dayT += dt / DAY_SECONDS;
    if (G.dayT >= 1) { G.dayT = 1; if (G.mode === 'aim') { endDay(); return; } }
  }

  switch (G.mode) {
    case 'aim':
      G.rodBend = Math.max(0, G.rodBend - dt * 2);
      G.armPose = Math.max(0, G.armPose - dt * 2.4);
      break;
    case 'charge': {
      const speed = 1.25 - save.gear.rod * 0.14;
      G.charge += G.chargeDir * speed * dt;
      if (G.charge > 1) { G.charge = 1; G.chargeDir = -1; }
      if (G.charge < 0) { G.charge = 0; G.chargeDir = 1; }
      G.armPose = Math.min(1, G.armPose + dt * 3);
      G.rodBend = G.charge * 0.35;
      break;
    }
    case 'cast': {
      G.castT += dt / 0.85;
      G.armPose = Math.max(0, 1 - G.castT * 1.6);
      G.rodBend = Math.max(0, 0.35 - G.castT * 0.5);
      if (G.castT >= 1) landBobber();
      break;
    }
    case 'wait': {
      G.waitT += dt;
      // A curious shadow circles the bobber as the bite nears.
      if (G.waitT > G.biteAt - 1.1 && rng() < dt * 2.2) {
        G.ripples.push({ x: G.bobber.x + (rng() - 0.5) * 70, y: WATER_Y + 10 + rng() * 14, r: 4, t: 0 });
      }
      if (G.waitT >= G.biteAt) startBite();
      break;
    }
    case 'bite':
      G.biteWindow -= dt;
      if (G.biteWindow <= 0) {
        say('Too slow — it took the bait and left.', 2.4);
        sfx.escape();
        G.bobber = null;
        G.mode = 'aim';
      }
      break;
    case 'reel': {
      const cap = TENSION_CAP[save.gear.line];
      const strength = G.hooked.species.strength;
      G.surgeT -= dt;
      if (G.surgeT <= 0) {
        G.surging = !G.surging;
        G.surgeT = G.surging ? 0.7 + rng() * 0.9 : 1.0 + rng() * 1.5;
        if (G.surging) { splash(fishX(), WATER_Y + 4, 14, 100); }
      }
      if (G.holding) {
        G.distance -= dt * (0.16 / (0.55 + strength * 0.45)) * (G.surging ? 0.35 : 1);
        G.tension += dt * (G.surging ? 46 * strength : 17 * strength);
        if (rng() < dt * 14) sfx.reelTick();
        if (G.tension > cap * 0.78 && rng() < dt * 3) sfx.strain();
      } else {
        G.tension -= dt * 34;
        if (G.surging) G.distance += dt * 0.05 * strength;
      }
      G.tension = Math.max(0, G.tension);
      G.rodBend = Math.min(1, G.tension / cap);
      G.shake = G.surging ? 0.5 : Math.max(0, G.shake - dt * 2);
      if (G.tension < 7) { G.slackT += dt; if (G.slackT > 2.6) { loseFish('slack'); break; } }
      else G.slackT = 0;
      if (G.tension >= cap) { loseFish('snap'); break; }
      if (G.distance <= 0.02) { landCatch(); break; }
      G.distance = Math.min(1, G.distance);
      break;
    }
    default:
      break;
  }
}

function fishX() {
  // Where the hooked fish is, between the pier and where it was hooked.
  const startX = G.bobber ? G.bobber.x : 900;
  return 392 + (startX - 392) * G.distance;
}

// ---------- rendering ----------
function drawLine(toX, toY, sag) {
  const tip = rodTip(G.rodBend, G.armPose).tip;
  ctx.strokeStyle = 'rgba(245,250,252,0.9)';
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  ctx.moveTo(tip.x, tip.y);
  ctx.quadraticCurveTo((tip.x + toX) / 2, Math.max(tip.y, toY) + sag, toX, toY);
  ctx.stroke();
}

function drawBobber(x, y, dip = 0) {
  ctx.save();
  ctx.translate(x, y + dip + Math.sin(G.time * 2.6 + x) * 1.6);
  ctx.fillStyle = '#f4ead8';
  ctx.beginPath(); ctx.arc(0, 0, 7, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#d23c2a';
  ctx.beginPath(); ctx.arc(0, 0, 7, Math.PI, 0); ctx.fill();
  ctx.fillRect(-1.4, -15, 2.8, 9);
  ctx.fillStyle = '#ffd94d';
  ctx.beginPath(); ctx.arc(0, -16, 3.2, 0, Math.PI * 2); ctx.fill();
  ctx.restore();
}

function button(x, y, w, h, label, action, { fill = 'rgba(20,52,68,0.88)', color = '#f4ead8', size = 16 } = {}) {
  const hover = G.mouse.x >= x && G.mouse.x <= x + w && G.mouse.y >= y && G.mouse.y <= y + h;
  ctx.fillStyle = hover ? 'rgba(38,92,116,0.95)' : fill;
  roundRect(ctx, x, y, w, h, 9); ctx.fill();
  ctx.strokeStyle = 'rgba(255,226,170,0.6)'; ctx.lineWidth = 1.6;
  roundRect(ctx, x, y, w, h, 9); ctx.stroke();
  text(ctx, label, x + w / 2, y + h / 2 + 1, { size, color, align: 'center' });
  G.buttons.push({ x, y, w, h, action });
}

function drawHUD() {
  // Top-left: title, day, sun-clock.
  panel(ctx, 14, 12, 330, 58, 0.82);
  text(ctx, 'TIDELEDGER', 30, 32, { size: 21, color: '#ffe2aa' });
  text(ctx, `Day ${save.day}`, 30, 54, { size: 15, color: '#bfe0ea' });
  // Day progress as a sun track.
  ctx.strokeStyle = 'rgba(255,226,170,0.5)'; ctx.lineWidth = 2;
  ctx.beginPath(); ctx.arc(268, 62, 44, Math.PI, 0); ctx.stroke();
  const ang = Math.PI - G.dayT * Math.PI;
  ctx.fillStyle = '#ffd94d';
  ctx.beginPath(); ctx.arc(268 + Math.cos(ang) * 44, 62 - Math.sin(ang) * 44, 6, 0, Math.PI * 2); ctx.fill();
  const hour = 6 + G.dayT * 13;
  const hh = Math.floor(hour), mm = Math.floor((hour - hh) * 60);
  text(ctx, `${String(hh).padStart(2, '0')}:${String(mm).padStart(2, '0')}`, 268, 56, { size: 14, align: 'center', color: '#ffe2aa' });

  // Top-right: coins, creel, buttons.
  panel(ctx, 884, 12, 382, 58, 0.82);
  coinIcon(ctx, 908, 32, 10);
  text(ctx, `${save.coins}`, 926, 32, { size: 20, color: '#ffd94d' });
  text(ctx, `Creel ${G.creel.length} fish · ${creelValue()}c`, 926, 55, { size: 14.5, color: '#bfe0ea' });
  button(1096, 22, 76, 38, 'Ledger', () => openShop());
  button(1180, 22, 72, 38, soundOn() ? 'Sound' : 'Muted', () => { setSound(!soundOn()); if (soundOn()) startAmbient(); });
}

function hintBar(msg) {
  ctx.fillStyle = 'rgba(8,26,36,0.78)';
  roundRect(ctx, W / 2 - 430, H - 44, 860, 34, 10); ctx.fill();
  text(ctx, msg, W / 2, H - 27, { size: 16.5, align: 'center', color: '#eaf4f2' });
}

function drawScene() {
  const p = drawSky(ctx, G.dayT, G.time);
  drawWater(ctx, p, G.dayT, G.time);

  // Ambient shadow fish under the surface.
  for (const s of G.shadows) drawShadowFish(ctx, s.x, s.y, s.len, s.dir, G.time * 6 + s.ph, 0.3);

  // Ripples.
  for (const r of G.ripples) {
    ctx.strokeStyle = `rgba(235,250,252,${0.55 * (1 - r.t / 1.5)})`;
    ctx.lineWidth = 2;
    ctx.beginPath(); ctx.ellipse(r.x, r.y, r.r, r.r * 0.26, 0, 0, Math.PI * 2); ctx.stroke();
  }

  const { tip } = drawPier(ctx, G.time, G.rodBend, G.armPose);

  // Aim marker + dotted cast arc preview.
  if (G.mode === 'aim' || G.mode === 'charge') {
    const reach = G.mode === 'charge'
      ? Math.min(G.aimX, 430 + (CAST_RANGE[save.gear.rod] - 430) * G.charge)
      : G.aimX;
    const ty = WATER_Y + 14;
    ctx.save();
    ctx.strokeStyle = 'rgba(255,226,170,0.85)';
    ctx.setLineDash([5, 7]); ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(tip.x, tip.y);
    ctx.quadraticCurveTo((tip.x + reach) / 2, Math.min(tip.y, ty) - 120, reach, ty);
    ctx.stroke();
    ctx.setLineDash([]);
    const pulse = 13 + Math.sin(G.time * 4) * 2.5;
    ctx.strokeStyle = '#ffd94d'; ctx.lineWidth = 2.6;
    ctx.beginPath(); ctx.ellipse(reach, ty + 2, pulse + 12, 7, 0, 0, Math.PI * 2); ctx.stroke();
    ctx.beginPath(); ctx.ellipse(reach, ty + 2, 5, 2.6, 0, 0, Math.PI * 2); ctx.stroke();
    ctx.restore();
    const depthLabel = reach > 980 ? 'deep water — rare fish' : reach > 720 ? 'mid water' : 'shallows — quick bites';
    text(ctx, depthLabel, reach, ty + 26, { size: 14, align: 'center', color: '#ffe2aa' });
  }

  if (G.mode === 'cast') {
    const t = G.castT;
    const x = G.castFrom.x + (G.castTo.x - G.castFrom.x) * t;
    const y = G.castFrom.y + (G.castTo.y - G.castFrom.y) * t - Math.sin(t * Math.PI) * 150;
    drawLine(x, y, 26 * (1 - t));
    drawBobber(x, y);
  }

  if ((G.mode === 'wait' || G.mode === 'bite') && G.bobber) {
    drawLine(G.bobber.x, WATER_Y + 2, 34);
    // The approaching fish, circling in as the bite nears.
    if (G.mode === 'wait' && G.waitT > G.biteAt - 1.4) {
      const a = G.time * 2.4;
      drawShadowFish(ctx, G.bobber.x + Math.cos(a) * 56, WATER_Y + 30 + Math.sin(a) * 10, 74, Math.cos(a) > 0 ? -1 : 1, G.time * 8, 0.42);
    }
    drawBobber(G.bobber.x, WATER_Y + 4, G.mode === 'bite' ? 7 : 0);
    if (G.mode === 'bite') {
      const bounce = Math.abs(Math.sin(G.time * 10)) * 10;
      text(ctx, '!', G.bobber.x, WATER_Y - 44 - bounce, { size: 54, align: 'center', color: '#ffd94d' });
      text(ctx, 'STRIKE!', G.bobber.x, WATER_Y - 78 - bounce, { size: 21, align: 'center', color: '#fff3c4' });
    }
  }

  if (G.mode === 'reel' && G.hooked) {
    const fx = fishX();
    const leap = G.surging ? Math.abs(Math.sin(G.time * 5.2)) * 46 : Math.abs(Math.sin(G.time * 2.6)) * 10;
    const fy = WATER_Y + 16 - leap;
    drawLine(fx + 30, fy - 6, G.tension > 40 ? 2 : 16);
    drawShadowFish(ctx, fx, WATER_Y + 34, 96, -1, G.time * 11, 0.4);
    drawFish(ctx, G.hooked.species, fx, fy, 92 + G.hooked.species.rarity * 9, -1, G.time * 13, -0.35 + Math.sin(G.time * 7) * 0.22);
    if (G.surging) text(ctx, 'SURGE — ease off!', fx, fy - 74, { size: 22, align: 'center', color: '#ff9d7a' });
    drawReelMeters();
  }

  // Particles on top.
  for (const pt of G.particles) {
    ctx.fillStyle = `${pt.color}${Math.max(0, 1 - pt.t / pt.life)})`;
    ctx.beginPath(); ctx.arc(pt.x, pt.y, pt.r, 0, Math.PI * 2); ctx.fill();
  }
}

function drawReelMeters() {
  const cap = TENSION_CAP[save.gear.line];
  const x = 440, y = 92, w = 560;
  panel(ctx, x - 18, y - 34, w + 36, 104, 0.85);
  text(ctx, 'LINE TENSION', x, y - 14, { size: 14, color: '#bfe0ea' });
  text(ctx, G.surging ? 'it is running!' : G.holding ? 'reeling…' : 'hold SPACE / mouse to reel', x + w, y - 14, { size: 14, align: 'right', color: G.surging ? '#ff9d7a' : '#ffe2aa' });
  // Tension bar with danger zone.
  ctx.fillStyle = 'rgba(255,255,255,0.14)';
  roundRect(ctx, x, y, w, 20, 8); ctx.fill();
  const frac = Math.min(1, G.tension / cap);
  const grad = ctx.createLinearGradient(x, 0, x + w, 0);
  grad.addColorStop(0, '#7fd18b'); grad.addColorStop(0.62, '#ffd94d'); grad.addColorStop(0.85, '#ff8a5c'); grad.addColorStop(1, '#e23c2a');
  ctx.fillStyle = grad;
  if (frac > 0.01) { roundRect(ctx, x, y, w * frac, 20, 8); ctx.fill(); }
  ctx.fillStyle = 'rgba(226,60,42,0.85)';
  ctx.fillRect(x + w * 0.88, y - 3, 3, 26);
  text(ctx, 'SNAP', x + w * 0.94, y + 10, { size: 12, align: 'center', color: '#ffb3a3' });
  // Distance bar.
  text(ctx, 'DISTANCE TO PIER', x, y + 40, { size: 14, color: '#bfe0ea' });
  ctx.fillStyle = 'rgba(255,255,255,0.14)';
  roundRect(ctx, x, y + 50, w, 14, 7); ctx.fill();
  ctx.fillStyle = '#6db7e8';
  if (G.distance > 0.01) { roundRect(ctx, x, y + 50, w * G.distance, 14, 7); ctx.fill(); }
  drawFish(ctx, G.hooked.species, x + w * G.distance, y + 57, 34, -1, G.time * 10);
  text(ctx, 'pier', x + 2, y + 57, { size: 12, color: '#dff2f8' });
}

function drawCharge() {
  const x = 440, y = 96, w = 560;
  panel(ctx, x - 18, y - 36, w + 36, 84, 0.85);
  text(ctx, 'CAST POWER', x, y - 16, { size: 15, color: '#bfe0ea' });
  text(ctx, 'release to cast!', x + w, y - 16, { size: 15, align: 'right', color: '#ffe2aa' });
  ctx.fillStyle = 'rgba(255,255,255,0.14)';
  roundRect(ctx, x, y, w, 24, 9); ctx.fill();
  const grad = ctx.createLinearGradient(x, 0, x + w, 0);
  grad.addColorStop(0, '#7fd18b'); grad.addColorStop(0.7, '#ffd94d'); grad.addColorStop(1, '#ff8a5c');
  ctx.fillStyle = grad;
  if (G.charge > 0.01) { roundRect(ctx, x, y, w * G.charge, 24, 9); ctx.fill(); }
  // Sweet spot marker at full-but-controlled power.
  ctx.fillStyle = '#fff3c4';
  ctx.fillRect(x + w * 0.86, y - 4, 3, 32);
  text(ctx, 'deep water', x + w * 0.86, y + 40, { size: 13, align: 'center', color: '#ffe2aa' });
}

function drawCatchCard() {
  const c = G.hooked;
  if (!c) return;
  ctx.fillStyle = 'rgba(6,20,28,0.45)';
  ctx.fillRect(0, 0, W, H);
  const x = 390, y = 66, w = 500, h = 348;
  panel(ctx, x, y, w, h, 0.96);
  const rarity = RARITY[c.species.rarity];
  text(ctx, c.trophy ? '★ TROPHY CATCH ★' : 'CAUGHT!', x + w / 2, y + 36, { size: 27, align: 'center', color: '#ffe2aa' });
  // Fish portrait over a little water disc.
  const disc = ctx.createRadialGradient(x + w / 2, y + 132, 8, x + w / 2, y + 132, 128);
  disc.addColorStop(0, 'rgba(109,183,232,0.5)');
  disc.addColorStop(1, 'rgba(109,183,232,0.04)');
  ctx.fillStyle = disc;
  ctx.beginPath(); ctx.ellipse(x + w / 2, y + 132, 190, 72, 0, 0, Math.PI * 2); ctx.fill();
  drawFish(ctx, c.species, x + w / 2, y + 130, 250, 1, G.time * 6, Math.sin(G.time * 2.4) * 0.05);
  text(ctx, c.species.name, x + w / 2, y + 216, { size: 30, align: 'center' });
  text(ctx, `${'★'.repeat(c.species.rarity + 1)} ${rarity.label}`, x + w / 2, y + 244, { size: 17, align: 'center', color: rarity.color });
  text(ctx, `${c.kg.toFixed(2)} kg · ${c.cm} cm`, x + w / 2, y + 272, { size: 19, align: 'center', color: '#bfe0ea' });
  text(ctx, `“${c.species.blurb}”`, x + w / 2, y + 298, { size: 15.5, align: 'center', color: '#d8e6e2', weight: 'italic' });
  const count = save.log[c.species.id]?.count || 1;
  text(ctx, G.newSpecies ? 'NEW species — first page in your ledger!' : `Ledger: ${count} caught · best ${(save.log[c.species.id]?.bestKg || c.kg).toFixed(2)} kg`,
    x + w / 2 - 70, y + 326, { size: 15, align: 'center', color: G.newSpecies ? '#ffd94d' : '#bfe0ea' });
  coinIcon(ctx, x + w / 2 + 118, y + 326, 10);
  text(ctx, `worth ${c.value}`, x + w / 2 + 134, y + 326, { size: 17, color: '#ffd94d' });
  button(x + w / 2 - 110, y + h - 4, 220, 0, '', () => {}); // spacer keeps button list tidy
  G.buttons.pop();
  button(540, 428, 200, 40, 'Into the creel', () => { G.hooked = null; G.bobber = null; G.mode = G.dayT >= 1 ? 'aim' : 'aim'; if (G.dayT >= 1) endDay(); });
}

function openShop() {
  if (G.mode === 'shop') return;
  G.shopFrom = ['aim', 'title'].includes(G.mode) ? G.mode : 'aim';
  G.mode = 'shop';
  sfx.page();
}
function closeShop() {
  G.mode = G.shopFrom === 'title' ? 'title' : 'aim';
  sfx.page();
}

function drawShop() {
  ctx.fillStyle = 'rgba(6,20,28,0.55)';
  ctx.fillRect(0, 0, W, H);
  const x = 56, y = 40, w = 1168, h = 400;
  panel(ctx, x, y, w, h, 0.97);
  text(ctx, 'THE TIDELEDGER', x + 34, y + 38, { size: 27, color: '#ffe2aa' });
  text(ctx, `Day ${save.day} · ${save.totalCaught} fish all-time · best day ${save.bestDay}c`, x + 34, y + 66, { size: 15.5, color: '#bfe0ea' });
  coinIcon(ctx, x + w - 300, y + 38, 11);
  text(ctx, `${save.coins} coins`, x + w - 282, y + 38, { size: 21, color: '#ffd94d' });
  button(x + w - 128, y + 18, 96, 40, 'Close ✕', () => closeShop());

  // Left: species log, two columns of five.
  text(ctx, 'SPECIES LOG', x + 34, y + 100, { size: 16, color: '#8fd0e8' });
  SPECIES.forEach((s, i) => {
    const col = Math.floor(i / 5), row = i % 5;
    const lx = x + 30 + col * 318, ly = y + 122 + row * 52;
    const entry = save.log[s.id];
    ctx.fillStyle = entry ? 'rgba(255,255,255,0.07)' : 'rgba(255,255,255,0.03)';
    roundRect(ctx, lx, ly, 302, 44, 9); ctx.fill();
    if (entry) drawFish(ctx, s, lx + 44, ly + 22, 66, 1, G.time * 5 + i);
    else text(ctx, '?', lx + 44, ly + 22, { size: 26, align: 'center', color: '#5d7a86' });
    text(ctx, entry ? s.name : 'Undiscovered', lx + 92, ly + 15, { size: 16.5, color: entry ? '#f4ead8' : '#7d97a1' });
    text(ctx, entry
      ? `${'★'.repeat(s.rarity + 1)} ${RARITY[s.rarity].label} · ×${entry.count} · best ${entry.bestKg.toFixed(2)} kg`
      : `${'★'.repeat(s.rarity + 1)} ${RARITY[s.rarity].label} · not yet caught`,
      lx + 92, ly + 33, { size: 13.5, color: RARITY[s.rarity].color });
  });

  // Right: sell + upgrades.
  const rx = x + 696;
  text(ctx, 'MARKET & GEAR', rx, y + 100, { size: 16, color: '#8fd0e8' });
  ctx.fillStyle = 'rgba(255,226,170,0.1)';
  roundRect(ctx, rx, y + 116, 404, 54, 10); ctx.fill();
  text(ctx, `Creel: ${G.creel.length} fish`, rx + 16, y + 134, { size: 17 });
  text(ctx, G.creel.length ? `sells for ${creelValue()} coins (creel bonus included)` : 'empty — go catch dinner', rx + 16, y + 155, { size: 14, color: '#bfe0ea' });
  button(rx + 272, y + 124, 118, 38, 'Sell all', () => sellCreel(), { fill: 'rgba(122,84,16,0.9)', color: '#ffe9a3' });

  UPGRADES.forEach((up, i) => {
    const uy = y + 180 + i * 50;
    const tier = save.gear[up.id];
    ctx.fillStyle = 'rgba(255,255,255,0.06)';
    roundRect(ctx, rx, uy, 404, 46, 10); ctx.fill();
    text(ctx, `${i + 1}. ${up.name}`, rx + 16, uy + 16, { size: 16.5 });
    text(ctx, tier >= 3 ? 'fully upgraded' : up.desc[tier], rx + 16, uy + 34, { size: 13.5, color: '#bfe0ea' });
    // Tier pips.
    for (let t = 0; t < 3; t++) {
      ctx.fillStyle = t < tier ? '#ffd94d' : 'rgba(255,255,255,0.2)';
      ctx.beginPath(); ctx.arc(rx + 238 + t * 20, uy + 23, 6, 0, Math.PI * 2); ctx.fill();
    }
    if (tier < 3) {
      const price = up.tiers[tier];
      button(rx + 304, uy + 5, 88, 36, `${price}c`, () => buyUpgrade(up),
        { fill: save.coins >= price ? 'rgba(38,92,68,0.92)' : 'rgba(70,70,70,0.8)', color: save.coins >= price ? '#d8ffd8' : '#b9b9b9' });
    } else {
      text(ctx, 'MAX', rx + 348, uy + 23, { size: 16, align: 'center', color: '#ffd94d' });
    }
  });
  text(ctx, 'Keys 1–4 buy gear · S sells the creel · L / Esc closes', rx, y + h - 16, { size: 13.5, color: '#8fb4c2' });
}

function drawTitle() {
  ctx.fillStyle = 'rgba(6,20,28,0.34)';
  ctx.fillRect(0, 0, W, H);
  text(ctx, 'TIDELEDGER', W / 2, 104, { size: 76, align: 'center', color: '#fff3c4' });
  text(ctx, 'One Day on the Pier', W / 2, 150, { size: 27, align: 'center', color: '#ffe2aa', weight: 'italic' });
  panel(ctx, 340, 182, 600, 128, 0.88);
  text(ctx, 'Aim with the mouse · hold SPACE to charge · release to cast', W / 2, 212, { size: 18, align: 'center' });
  text(ctx, 'When the bobber strikes — ! — press fast to hook the fish', W / 2, 240, { size: 18, align: 'center' });
  text(ctx, 'Hold to reel, ease off on the surge, sell before dusk', W / 2, 268, { size: 18, align: 'center' });
  text(ctx, 'L opens your ledger & gear shop · M mutes', W / 2, 294, { size: 15.5, align: 'center', color: '#bfe0ea' });
  button(520, 332, 240, 54, save.day > 1 || save.totalCaught ? `Continue — Day ${save.day}` : 'Start fishing', () => { startAmbient(); startDay(); }, { size: 20 });
  if (save.totalCaught) text(ctx, `${save.totalCaught} fish caught all-time · ${save.coins} coins in the purse`, W / 2, 410, { size: 15.5, align: 'center', color: '#dff2f8' });
}

function drawDayEnd() {
  ctx.fillStyle = 'rgba(6,20,28,0.5)';
  ctx.fillRect(0, 0, W, H);
  const x = 390, y = 62, w = 500, h = 330;
  panel(ctx, x, y, w, h, 0.96);
  text(ctx, `DAY ${save.day} — LEDGER CLOSED`, x + w / 2, y + 42, { size: 27, align: 'center', color: '#ffe2aa' });
  text(ctx, 'The lantern is lit and the lake goes quiet.', x + w / 2, y + 74, { size: 16, align: 'center', color: '#bfe0ea', weight: 'italic' });
  const rows = [
    ['Fish caught today', `${G.dayCaught}`],
    ['Coins earned today', `${G.dayEarned}c`],
    ['Best day ever', `${save.bestDay}c`],
    ['Purse', `${save.coins}c`],
    ['Species in the ledger', `${Object.keys(save.log).length} / ${SPECIES.length}`],
  ];
  rows.forEach(([label, value], i) => {
    const ry = y + 116 + i * 34;
    text(ctx, label, x + 56, ry, { size: 18, color: '#d8e6e2' });
    text(ctx, value, x + w - 56, ry, { size: 19, align: 'right', color: '#ffd94d' });
  });
  if (G.dayBest) {
    drawFish(ctx, G.dayBest.species, x + 110, y + h - 44, 110, 1, G.time * 6);
    text(ctx, `Best of the day: ${G.dayBest.species.name}, ${G.dayBest.kg.toFixed(2)} kg (${G.dayBest.value}c)`,
      x + 190, y + h - 44, { size: 16.5, color: '#ffe2aa' });
  }
  button(520, 408, 240, 50, `Sleep — start Day ${save.day + 1}`, () => nextDay(), { size: 18 });
}

function render() {
  G.buttons = [];
  ctx.save();
  if (G.shake > 0.02) ctx.translate((rng() - 0.5) * G.shake * 5, (rng() - 0.5) * G.shake * 4);
  drawScene();
  ctx.restore();

  if (G.mode === 'charge') drawCharge();
  if (G.mode !== 'title') drawHUD();
  if (G.messageT > 0 && G.mode !== 'shop') {
    ctx.fillStyle = 'rgba(8,26,36,0.82)';
    const wdt = Math.min(980, 60 + G.message.length * 9.4);
    roundRect(ctx, W / 2 - wdt / 2, 82, wdt, 38, 11); ctx.fill();
    text(ctx, G.message, W / 2, 101, { size: 18, align: 'center', color: '#fff3c4' });
  }

  switch (G.mode) {
    case 'title': drawTitle(); break;
    case 'aim': hintBar('Mouse aims · HOLD Space (or mouse) to charge the cast · L = ledger & shop · deeper water, rarer fish'); break;
    case 'charge': hintBar('Release to cast — the gold mark is deep water, where the rare ones live'); break;
    case 'cast': hintBar('Away it goes…'); break;
    case 'wait': hintBar('Watch the bobber… a shadow circling means a bite is near'); break;
    case 'bite': hintBar('STRIKE! Press Space or click NOW!'); break;
    case 'reel': hintBar('HOLD to reel · RELEASE when it surges or the line snaps · too slack and it escapes'); break;
    case 'catch': drawCatchCard(); break;
    case 'shop': drawShop(); break;
    case 'dayend': drawDayEnd(); break;
    default: break;
  }
}

// ---------- input ----------
function toGame(e) {
  const rect = canvas.getBoundingClientRect();
  return {
    x: (e.clientX - rect.left) / rect.width * W,
    y: (e.clientY - rect.top) / rect.height * H,
  };
}

function press() {
  startAmbient();
  // Buttons first.
  for (const b of G.buttons) {
    if (G.mouse.x >= b.x && G.mouse.x <= b.x + b.w && G.mouse.y >= b.y && G.mouse.y <= b.y + b.h) {
      b.action();
      return;
    }
  }
  if (G.mode === 'aim') beginCharge();
  else if (G.mode === 'bite') hookFish();
  else if (G.mode === 'reel') G.holding = true;
  else if (G.mode === 'catch') { G.hooked = null; G.bobber = null; G.mode = 'aim'; if (G.dayT >= 1) endDay(); }
}

function release() {
  if (G.mode === 'charge') releaseCast();
  G.holding = false;
}

canvas.addEventListener('pointermove', (e) => {
  const p = toGame(e);
  G.mouse.x = p.x; G.mouse.y = p.y;
  if (G.mode === 'aim' || G.mode === 'charge') {
    G.aimX = Math.max(440, Math.min(CAST_RANGE[save.gear.rod], p.x));
  }
});
canvas.addEventListener('pointerdown', (e) => {
  const p = toGame(e);
  G.mouse.x = p.x; G.mouse.y = p.y; G.mouse.down = true;
  press();
});
window.addEventListener('pointerup', () => { G.mouse.down = false; release(); });

window.addEventListener('keydown', (e) => {
  if (e.repeat) return;
  const k = e.key.toLowerCase();
  if (k === ' ' || k === 'enter') {
    e.preventDefault();
    startAmbient();
    if (G.mode === 'title') { startDay(); return; }
    if (G.mode === 'dayend') { nextDay(); return; }
    press();
  } else if (k === 'arrowleft' || k === 'a') {
    G.aimX = Math.max(440, G.aimX - 36);
  } else if (k === 'arrowright' || k === 'd') {
    G.aimX = Math.min(CAST_RANGE[save.gear.rod], G.aimX + 36);
  } else if (k === 'l' || k === 'tab') {
    e.preventDefault();
    if (G.mode === 'shop') closeShop();
    else if (['aim', 'title'].includes(G.mode)) openShop();
  } else if (k === 'escape') {
    if (G.mode === 'shop') closeShop();
  } else if (k === 'm') {
    setSound(!soundOn());
    if (soundOn()) startAmbient();
  } else if (G.mode === 'shop' && ['1', '2', '3', '4'].includes(k)) {
    buyUpgrade(UPGRADES[Number(k) - 1]);
  } else if (G.mode === 'shop' && k === 's') {
    sellCreel();
  }
});
window.addEventListener('keyup', (e) => {
  if (e.key === ' ') release();
});

// ---------- staged screenshot scenes (deterministic, real game rendering) ----------
function stageShot(name) {
  G.time = 14.25;
  if (name === 'cast') {
    save.day = 3; save.coins = 148; save.gear.rod = 2;
    G.dayT = 0.3; G.mode = 'charge'; G.charge = 0.92; G.aimX = 1060; G.armPose = 0.8; G.rodBend = 0.27;
    G.creel = [{ species: SPECIES[1], kg: 0.8, cm: 34, value: 9 }, { species: SPECIES[3], kg: 1.6, cm: 48, value: 24 }];
  } else if (name === 'hook') {
    save.day = 3; save.coins = 148;
    G.dayT = 0.52; G.mode = 'reel';
    G.bobber = { x: 980, y: WATER_Y + 20 };
    G.hooked = { species: SPECIES[8], kg: 8.4, cm: 96, value: 196, trophy: false };
    G.distance = 0.62; G.tension = 71; G.surging = true; G.holding = false; G.rodBend = 0.71;
    G.creel = [{ species: SPECIES[1], kg: 0.8, cm: 34, value: 9 }, { species: SPECIES[3], kg: 1.6, cm: 48, value: 24 }, { species: SPECIES[5], kg: 3.1, cm: 62, value: 58 }];
    splash(760, WATER_Y + 4, 30, 150);
  } else if (name === 'catch') {
    save.day = 3; save.coins = 148;
    G.dayT = 0.68; G.mode = 'catch';
    G.hooked = { species: SPECIES[9], kg: 14.6, cm: 128, value: 512, trophy: true };
    G.newSpecies = true;
    save.log = { minnow: { count: 9, bestKg: 0.31 }, perch: { count: 6, bestKg: 0.94 }, carp: { count: 4, bestKg: 2.4 }, trout: { count: 3, bestKg: 1.9 }, koi: { count: 1, bestKg: 3.1 }, leviathan: { count: 1, bestKg: 14.6 } };
    G.creel = [{ species: SPECIES[1], kg: 0.8, cm: 34, value: 9 }, { species: SPECIES[9], kg: 14.6, cm: 128, value: 512 }];
    sparkle(640, 200, 34);
  } else if (name === 'shop') {
    save.day = 4; save.coins = 386; save.totalCaught = 47; save.bestDay = 312;
    save.gear = { rod: 2, line: 1, lure: 2, creel: 1 };
    save.log = {
      minnow: { count: 14, bestKg: 0.36 }, perch: { count: 11, bestKg: 1.02 }, carp: { count: 7, bestKg: 2.9 },
      trout: { count: 6, bestKg: 2.2 }, darter: { count: 4, bestKg: 0.61 }, koi: { count: 3, bestKg: 4.4 },
      eel: { count: 2, bestKg: 3.3 }, catfish: { count: 1, bestKg: 6.8 },
    };
    G.dayT = 0.84; G.mode = 'shop'; G.shopFrom = 'aim';
    G.creel = [
      { species: SPECIES[5], kg: 3.4, cm: 64, value: 61 },
      { species: SPECIES[6], kg: 2.6, cm: 71, value: 72 },
      { species: SPECIES[3], kg: 1.8, cm: 51, value: 27 },
      { species: SPECIES[1], kg: 0.9, cm: 36, value: 10 },
    ];
  }
  // Settle particles to a photogenic frozen instant.
  for (const p of G.particles) { p.t = p.life * 0.35; p.x += p.vx * 0.16; p.y += p.vy * 0.16; }
}

if (SHOT) stageShot(SHOT);

// ---------- main loop ----------
let last = performance.now();
function frame(now) {
  const dt = Math.min(0.05, (now - last) / 1000);
  last = now;
  if (!SHOT) update(dt);
  render();
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);
