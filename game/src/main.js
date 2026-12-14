// Tideledger — One Day on the Pier.
// Aim with the mouse, hold to charge a cast, wait for the bite, then work the reel:
// hold to wind in, ease off when the fish surges or the line will snap. Every catch is
// written into the ledger; sell the creel and buy better gear before dusk closes the day.

import { W, H, WATER_Y, SPECIES, RARITY, UPGRADES, DAY_SECONDS, makeRng, pickSpecies, rollCatch } from './data.js';
import { SPOTS, BAITS, weatherForDay, questForDay, catchBonus } from './world.js';
import { drawSky, drawWater, drawPier, drawFish, drawShadowFish, drawSilhouetteFish, drawForeground, drawFireflies, drawVignette, drawSpotIcon, drawBaitIcon, panel, roundRect, text, coinIcon, rodTip } from './art.js';
import { sfx, setSound, soundOn, startAmbient } from './audio.js';

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
document.getElementById('fallback').style.display = 'none';

const params = new URLSearchParams(location.search);
const SHOT = params.get('shot'); // staged screenshot scenes: fight | bite | catch | shop
const rng = makeRng(SHOT ? 424242 : (Date.now() % 2147483647));

// ---------- persistent progress ----------
const SAVE_KEY = 'tideledger-save-v1';
function freshSave() {
  return { day: 1, coins: 25, gear: { rod: 0, line: 0, lure: 0, creel: 0 }, log: {}, bestDay: 0, totalCaught: 0, spot: 0, bait: 0, bestStreak: 0, questsDone: 0, xp: 0 };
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
  spotIdx: 0, baitIdx: 0,           // where and with what (world.js)
  weather: null, quest: null,       // today's sky and today's goal
  questProgress: 0, questDone: false, questSpots: {},
  streak: 0, perfectHook: false,    // catch streak multiplies value; perfect strike feeds it
  runDir: 1, runT: 0, steer: 0,     // the hooked fish runs left/right; counter-steer with A/D
  keys: {},                          // held steering keys
  leaps: [], leapT: 2.5,             // ambient fish leaping clear of the water
  catchT: 0, catchXp: 0, levelUp: 0, // catch-card pop-in, XP earned, level just reached
  taught: false,                     // onboarding pill shows until the first cast lands
};

// Angler level: XP from every catch (rarity, trophy, perfect strike, new species).
// Level n needs 60 + (n-1)*45 XP past the last; levelling pays a coin purse.
function levelForXp(xp) {
  let level = 1, need = 60, left = xp;
  while (left >= need) { left -= need; level++; need = 60 + (level - 1) * 45; }
  return { level, into: left, need };
}
function xpForCatch(c) {
  return 6 + c.species.rarity * 9 + (c.trophy ? 14 : 0) + (G.perfectHook ? 6 : 0) + (G.newSpecies ? 16 : 0);
}

const TENSION_CAP = [100, 115, 135, 160];
const CREEL_BONUS = [1, 1.15, 1.35, 1.6];
const CAST_RANGE = [880, 980, 1080, 1180];

function say(msg, secs = 2.6) { G.message = msg; G.messageT = secs; }
function creelValue() {
  const base = G.creel.reduce((s, c) => s + c.value, 0);
  return Math.round(base * CREEL_BONUS[save.gear.creel]);
}

for (let i = 0; i < 9; i++) {
  G.shadows.push({
    x: 430 + rng() * 760, y: WATER_Y + 40 + rng() * 180,
    len: 38 + rng() * 72, dir: rng() < 0.5 ? -1 : 1,
    speed: 12 + rng() * 26, ph: rng() * 6.28,
    species: SPECIES[Math.floor(rng() * 8)],
  });
}

G.spotIdx = Math.min(2, save.spot || 0);
G.baitIdx = Math.min(2, save.bait || 0);
G.weather = weatherForDay(save.day);
G.quest = questForDay(save.day);
const spot = () => SPOTS[G.spotIdx];
const bait = () => BAITS[G.baitIdx];
const bonus = () => catchBonus(spot(), bait(), G.weather);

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
// Catch confetti: rarity-coloured motes bursting over the card.
function confetti(x, y, rarity) {
  const colors = ['rgba(207,216,211,', 'rgba(143,209,139,', 'rgba(109,183,232,', 'rgba(195,155,240,', 'rgba(255,217,77,'];
  for (let i = 0; i < 30 + rarity * 14; i++) {
    const a = -Math.PI / 2 + (rng() - 0.5) * 2.2, v = 90 + rng() * 210;
    G.particles.push({ x: x + (rng() - 0.5) * 260, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, life: 0.9 + rng() * 0.8, t: 0, r: 2 + rng() * 3.2, color: colors[Math.min(4, rarity + (rng() < 0.3 ? 1 : 0))] });
  }
}

// ---------- flow ----------
function startDay() {
  G.dayT = 0.04;
  G.dayCaught = 0; G.dayEarned = 0; G.dayBest = null;
  G.weather = weatherForDay(save.day);
  G.quest = questForDay(save.day);
  G.questProgress = 0; G.questDone = false; G.questSpots = {};
  G.streak = 0;
  G.mode = 'aim';
  say(`Day ${save.day} · ${G.weather.name} — ${G.weather.blurb}. Quest: ${G.quest.name} (+${G.quest.reward}c)`, 4.2);
}

function questAdvance(amount) {
  if (G.questDone || !G.quest) return;
  G.questProgress = Math.min(G.quest.goal, G.questProgress + amount);
  if (G.questProgress >= G.quest.goal) {
    G.questDone = true;
    save.coins += G.quest.reward;
    save.questsDone++;
    persist();
    sparkle(640, 130, 36);
    sfx.coin();
    say(`Quest complete: ${G.quest.name} — +${G.quest.reward} coins!`, 3.6);
  }
}

function chooseSpot(i) {
  if (G.mode !== 'aim' && G.mode !== 'title') return;
  G.spotIdx = i;
  save.spot = i;
  persist();
  sfx.page();
  say(`${spot().name} — ${spot().blurb}.`, 2.4);
}

function cycleBait() {
  if (G.mode !== 'aim' && G.mode !== 'title') return;
  G.baitIdx = (G.baitIdx + 1) % BAITS.length;
  save.bait = G.baitIdx;
  persist();
  sfx.page();
  say(`Bait: ${bait().name} — ${bait().blurb}.`, 2.4);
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
  G.taught = true;
  G.bobber = { ...G.castTo };
  G.mode = 'wait';
  G.waitT = 0;
  const lure = save.gear.lure;
  G.biteAt = (1.6 + rng() * Math.max(1.2, 4.6 - lure * 0.9)) * bonus().biteMult;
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
  const species = pickSpecies(rng, save.gear.lure, depth, bonus());
  G.hooked = rollCatch(rng, species);
  G.perfectHook = G.biteWindow > 0.68; // struck in the first blink of the bite
  G.distance = 0.55 + depth * 0.45;
  G.tension = 26;
  G.slackT = 0;
  G.surgeT = 1.1 + rng() * 1.4;
  G.surging = false;
  G.runDir = rng() < 0.5 ? -1 : 1;
  G.runT = 1.4 + rng() * 1.6;
  G.mode = 'reel';
  splash(G.bobber.x, WATER_Y + 4, 30, 150);
  sfx.hook();
  say(G.perfectHook
    ? 'PERFECT STRIKE! Hold to reel — steer A/D against its runs!'
    : 'Hooked! Hold to reel — ease off on the surge, steer against its runs!', 2.4);
}

function loseFish(reason) {
  if (reason === 'snap') { sfx.snap(); say('The line snapped! A stronger line would hold that one.', 3); }
  else if (reason === 'slack') { sfx.escape(); say('Too much slack — it shook the hook free.', 3); }
  else { sfx.escape(); say('It slipped away at the last moment…', 2.6); }
  if (G.bobber) splash(G.bobber.x, WATER_Y + 6, 24, 130);
  if (G.streak >= 2) say(`The streak ends at ×${G.streak}. The lake keeps the rest.`, 2.6);
  G.streak = 0;
  G.hooked = null; G.bobber = null; G.rodBend = 0;
  G.mode = 'aim';
}

function landCatch() {
  const c = G.hooked;
  // Streak + perfect-strike bonuses are baked into what the fish is worth.
  G.streak++;
  save.bestStreak = Math.max(save.bestStreak, G.streak);
  c.streakMult = 1 + Math.min(5, G.streak - 1) * 0.1 + (G.perfectHook ? 0.15 : 0);
  c.value = Math.round(c.value * c.streakMult);
  G.creel.push(c);
  if (G.quest && !G.questDone) {
    if (G.quest.kind === 'rare' && c.species.rarity >= 2) questAdvance(1);
    else if (G.quest.kind === 'heavy' && c.kg > 4) questAdvance(1);
    else if (G.quest.kind === 'count') questAdvance(1);
    else if (G.quest.kind === 'streak' && G.streak > G.questProgress) questAdvance(G.streak - G.questProgress);
    else if (G.quest.kind === 'spots' && !G.questSpots[spot().id]) {
      G.questSpots[spot().id] = true;
      questAdvance(1);
    }
  }
  G.dayCaught++;
  save.totalCaught++;
  const entry = save.log[c.species.id] || { count: 0, bestKg: 0 };
  G.newSpecies = entry.count === 0;
  entry.count++;
  entry.bestKg = Math.max(entry.bestKg, c.kg);
  save.log[c.species.id] = entry;
  if (!G.dayBest || c.value > G.dayBest.value) G.dayBest = c;
  // XP and level-ups: the angler grows with the ledger.
  const before = levelForXp(save.xp || 0).level;
  G.catchXp = xpForCatch(c);
  save.xp = (save.xp || 0) + G.catchXp;
  const after = levelForXp(save.xp).level;
  G.levelUp = after > before ? after : 0;
  if (G.levelUp) { save.coins += 25 * after; }
  persist();
  G.mode = 'catch';
  G.catchT = 0;
  G.rodBend = 0;
  sparkle(640, 330, c.species.rarity >= 2 ? 44 : 24);
  confetti(640, 300, c.species.rarity);
  splash(408, WATER_Y + 8, 30, 150); // the fish comes over the rail in a crown of spray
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
  if (G.quest && G.quest.kind === 'earn') questAdvance(got);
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
  G.catchT += dt;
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

  // Ambient leaps: now and then a fish throws itself clear of the lake.
  G.leapT -= dt;
  if (G.leapT <= 0 && ['aim', 'wait', 'charge'].includes(G.mode)) {
    G.leapT = 2.6 + rng() * 3.6;
    const lx = 520 + rng() * 640;
    G.leaps.push({ x: lx, t: 0, dur: 0.85, dir: rng() < 0.5 ? -1 : 1, species: SPECIES[Math.floor(rng() * 9)], len: 62 + rng() * 46 });
    splash(lx, WATER_Y + 6, 12, 80);
  }
  for (const leap of G.leaps) leap.t += dt;
  G.leaps = G.leaps.filter((leap) => leap.t < leap.dur);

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
        G.streak = 0;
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
      // The fish runs sideways; steering against the run (A/D or arrows) unloads the line,
      // steering with it — or not steering at all during a surge — loads it.
      G.runT -= dt;
      if (G.runT <= 0) {
        G.runDir = rng() < 0.5 ? -1 : 1;
        G.runT = 1.3 + rng() * 1.7;
      }
      G.steer = (G.keys.arrowright || G.keys.d ? 1 : 0) - (G.keys.arrowleft || G.keys.a ? 1 : 0);
      const countered = G.steer === -G.runDir;
      const withRun = G.steer === G.runDir;
      if (G.holding) {
        G.distance -= dt * (0.16 / (0.55 + strength * 0.45)) * (G.surging ? 0.35 : 1) * (countered ? 1.3 : 1);
        G.tension += dt * (G.surging ? 46 * strength : 17 * strength) * (countered ? 0.45 : withRun ? 1.45 : 1);
        if (rng() < dt * 14) sfx.reelTick();
        if (G.tension > cap * 0.78 && rng() < dt * 3) sfx.strain();
      } else {
        G.tension -= dt * (countered ? 48 : 34);
        if (G.surging) G.distance += dt * 0.05 * strength * (countered ? 0.4 : 1);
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
  // A loaded line hums: the tighter it is, the faster and wider it shivers.
  const hum = G.mode === 'reel' ? Math.min(1, G.tension / 100) : 0;
  const wob = Math.sin(G.time * 46) * 3.2 * hum;
  ctx.strokeStyle = hum > 0.72 ? 'rgba(255,196,170,0.95)' : 'rgba(245,250,252,0.92)';
  ctx.lineWidth = 1.7 + hum;
  ctx.beginPath();
  ctx.moveTo(tip.x, tip.y);
  ctx.quadraticCurveTo((tip.x + toX) / 2 + wob, Math.max(tip.y, toY) + sag + wob * 0.6, toX, toY);
  ctx.stroke();
  if (hum > 0.35) { // a second ghost strand sells the vibration
    ctx.strokeStyle = 'rgba(245,250,252,0.3)';
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.moveTo(tip.x, tip.y);
    ctx.quadraticCurveTo((tip.x + toX) / 2 - wob, Math.max(tip.y, toY) + sag - wob * 0.6, toX, toY);
    ctx.stroke();
  }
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
  // Top-left: title, angler level + XP, day, weather, sun-clock, quest progress.
  panel(ctx, 14, 12, 392, 108, 0.84);
  text(ctx, 'TIDELEDGER', 30, 32, { size: 22, color: '#ffe2aa' });
  const lv = levelForXp(save.xp || 0);
  ctx.fillStyle = 'rgba(122,84,16,0.95)';
  roundRect(ctx, 196, 18, 74, 28, 14); ctx.fill();
  ctx.strokeStyle = '#ffd94d'; ctx.lineWidth = 1.8;
  roundRect(ctx, 196, 18, 74, 28, 14); ctx.stroke();
  text(ctx, `Lv ${lv.level}`, 233, 33, { size: 16, align: 'center', color: '#fff3c4' });
  ctx.fillStyle = 'rgba(255,255,255,0.16)';
  roundRect(ctx, 278, 27, 52, 9, 4); ctx.fill();
  ctx.fillStyle = '#8fd0e8';
  if (lv.into > 0) { roundRect(ctx, 278, 27, 52 * Math.min(1, lv.into / lv.need), 9, 4); ctx.fill(); }
  text(ctx, 'XP', 278, 44, { size: 10.5, color: '#8fb4c2' });
  text(ctx, `Day ${save.day} · ${G.weather.name}`, 30, 58, { size: 15.5, color: '#bfe0ea' });
  if (G.quest) {
    const qLabel = G.questDone
      ? `★ Quest done: ${G.quest.name} (+${G.quest.reward}c)`
      : `Quest: ${G.quest.name}  ${G.questProgress}/${G.quest.goal} · +${G.quest.reward}c`;
    text(ctx, qLabel, 30, 84, { size: 14.5, color: G.questDone ? '#8fd18b' : '#ffe9a3' });
    ctx.fillStyle = 'rgba(255,255,255,0.16)';
    roundRect(ctx, 30, 98, 300, 9, 4); ctx.fill();
    ctx.fillStyle = G.questDone ? '#8fd18b' : '#ffd94d';
    const qFrac = Math.min(1, G.questProgress / G.quest.goal);
    if (qFrac > 0.01) { roundRect(ctx, 30, 98, 300 * qFrac, 9, 4); ctx.fill(); }
  }
  // Day progress as a sun track.
  ctx.strokeStyle = 'rgba(255,226,170,0.5)'; ctx.lineWidth = 2;
  ctx.beginPath(); ctx.arc(356, 66, 38, Math.PI, 0); ctx.stroke();
  const ang = Math.PI - G.dayT * Math.PI;
  ctx.fillStyle = '#ffd94d';
  ctx.beginPath(); ctx.arc(356 + Math.cos(ang) * 38, 66 - Math.sin(ang) * 38, 6, 0, Math.PI * 2); ctx.fill();
  const hour = 6 + G.dayT * 13;
  const hh = Math.floor(hour), mm = Math.floor((hour - hh) * 60);
  text(ctx, `${String(hh).padStart(2, '0')}:${String(mm).padStart(2, '0')}`, 356, 60, { size: 14, align: 'center', color: '#ffe2aa' });

  // Top-center: the three fishing spots (keys 1/2/3 or click).
  SPOTS.forEach((s, i) => {
    const x = 424 + i * 148, y = 12, w = 140, h = 52;
    const active = i === G.spotIdx;
    ctx.fillStyle = active ? 'rgba(122,84,16,0.92)' : 'rgba(16,38,50,0.78)';
    roundRect(ctx, x, y, w, h, 12); ctx.fill();
    ctx.strokeStyle = active ? '#ffd94d' : 'rgba(255,226,170,0.4)';
    ctx.lineWidth = active ? 2.6 : 1.6;
    roundRect(ctx, x, y, w, h, 12); ctx.stroke();
    drawSpotIcon(ctx, s.id, x + 20, y + 26, G.time);
    text(ctx, `${s.key} · ${s.name}`, x + w / 2 + 16, y + 19, { size: 14, align: 'center', color: active ? '#fff3c4' : '#d8e6e2' });
    text(ctx, s.blurb.split('·')[0].trim(), x + w / 2 + 16, y + 39, { size: 12, align: 'center', color: active ? '#ffe2aa' : '#8fb4c2' });
    G.buttons.push({ x, y, w, h, action: () => chooseSpot(i) });
  });

  // Top-right: coins, creel, streak, buttons.
  panel(ctx, 884, 12, 382, 108, 0.84);
  coinIcon(ctx, 912, 38, 13);
  text(ctx, `${save.coins}`, 934, 38, { size: 26, color: '#ffd94d' });
  if (G.streak >= 2) {
    text(ctx, `STREAK ×${G.streak}`, 988, 34, { size: 15.5, color: '#ff9d5c' });
    text(ctx, `+${Math.min(5, G.streak - 1) * 10}% value`, 988, 53, { size: 12, color: '#ffc9a3' });
  }
  text(ctx, `Creel ${G.creel.length} fish · ${creelValue()}c`, 910, 66, { size: 15, color: '#bfe0ea' });
  text(ctx, `Today: ${G.dayCaught} caught · ${G.dayEarned}c earned`, 910, 88, { size: 13.5, color: '#8fb4c2' });
  button(1096, 22, 76, 38, 'Ledger', () => openShop());
  button(1180, 22, 72, 38, soundOn() ? 'Sound' : 'Muted', () => { setSound(!soundOn()); if (soundOn()) startAmbient(); });

  drawBaitChips();
}

// Bottom-left bait selector: Q cycles, or click a chip. The active bait glows.
function drawBaitChips() {
  if (!['aim', 'charge', 'wait', 'bite', 'reel'].includes(G.mode)) return;
  const x0 = 14, y = H - 108;
  panel(ctx, x0, y, 392, 56, 0.8);
  text(ctx, 'BAIT (Q)', x0 + 14, y + 28, { size: 13, color: '#8fb4c2' });
  BAITS.forEach((b, i) => {
    const x = x0 + 84 + i * 102;
    const active = i === G.baitIdx;
    ctx.fillStyle = active ? 'rgba(122,84,16,0.92)' : 'rgba(255,255,255,0.07)';
    roundRect(ctx, x, y + 7, 96, 42, 10); ctx.fill();
    ctx.strokeStyle = active ? '#ffd94d' : 'rgba(255,226,170,0.3)';
    ctx.lineWidth = active ? 2.4 : 1.4;
    roundRect(ctx, x, y + 7, 96, 42, 10); ctx.stroke();
    drawBaitIcon(ctx, b.icon, x + 20, y + 28, G.time);
    text(ctx, b.name.split(' ')[0], x + 58, y + 20, { size: 13.5, align: 'center', color: active ? '#fff3c4' : '#d8e6e2' });
    text(ctx, b.name.split(' ').slice(1).join(' ') || 'bait', x + 58, y + 37, { size: 11.5, align: 'center', color: active ? '#ffe2aa' : '#8fb4c2' });
    G.buttons.push({ x, y: y + 7, w: 96, h: 42, action: () => { if (G.baitIdx !== i) { G.baitIdx = i; save.bait = i; persist(); sfx.page(); say(`Bait: ${b.name} — ${b.blurb}.`, 2.4); } } });
  });
}

function hintBar(msg) {
  ctx.fillStyle = 'rgba(8,26,36,0.78)';
  roundRect(ctx, W / 2 - 430, H - 44, 860, 34, 10); ctx.fill();
  text(ctx, msg, W / 2, H - 27, { size: 16.5, align: 'center', color: '#eaf4f2' });
}

function drawScene() {
  const p = drawSky(ctx, G.dayT, G.time, G.weather.id);
  drawWater(ctx, p, G.dayT, G.time, spot().id, G.weather.id);
  // Each spot tints the whole lake its own colour.
  ctx.fillStyle = spot().tint;
  ctx.fillRect(0, WATER_Y, W, H - WATER_Y);

  // Ambient fish under the surface: real species colours, dimmed by depth.
  for (const s of G.shadows) {
    ctx.save();
    ctx.globalAlpha = 0.5;
    drawFish(ctx, s.species, s.x, s.y, s.len, s.dir, G.time * 6 + s.ph);
    ctx.restore();
  }
  // Leaping fish arcing clear of the water.
  for (const leap of G.leaps) {
    const t = leap.t / leap.dur;
    const lx = leap.x + leap.dir * t * 120;
    const ly = WATER_Y + 8 - Math.sin(t * Math.PI) * 92;
    drawFish(ctx, leap.species, lx, ly, leap.len, leap.dir, G.time * 12, leap.dir * (0.7 - t * 1.4));
    if (t > 0.92) splash(lx, WATER_Y + 6, 8, 60);
  }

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
      // Expanding strike rings + a bobber-sized exclamation the whole lake can read.
      for (let i = 0; i < 3; i++) {
        const rr = 16 + ((G.time * 90 + i * 26) % 78);
        ctx.strokeStyle = `rgba(255,217,77,${0.75 * (1 - rr / 96)})`;
        ctx.lineWidth = 3;
        ctx.beginPath(); ctx.ellipse(G.bobber.x, WATER_Y + 9, rr, rr * 0.27, 0, 0, Math.PI * 2); ctx.stroke();
      }
      const bounce = Math.abs(Math.sin(G.time * 10)) * 12;
      const pop = 1 + Math.sin(G.time * 10) * 0.08;
      ctx.save();
      ctx.translate(G.bobber.x, WATER_Y - 58 - bounce); ctx.scale(pop, pop);
      ctx.font = 'bold 72px Georgia, serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.lineWidth = 9; ctx.strokeStyle = 'rgba(90,48,8,0.9)';
      ctx.strokeText('!', 0, 0);
      ctx.fillStyle = '#ffd94d'; ctx.fillText('!', 0, 0);
      ctx.restore();
      text(ctx, 'STRIKE!', G.bobber.x, WATER_Y - 112 - bounce, { size: 24, align: 'center', color: '#fff3c4' });
    }
  }

  if (G.mode === 'reel' && G.hooked) {
    const fx = fishX();
    const leap = G.surging ? Math.abs(Math.sin(G.time * 5.2)) * 86 : Math.abs(Math.sin(G.time * 2.6)) * 16;
    const fy = WATER_Y + 20 - leap;
    const fishLen = 104 + G.hooked.species.rarity * 14 + Math.min(46, G.hooked.kg * 4);
    drawLine(fx + fishLen * 0.42, fy - 8, G.tension > 40 ? 2 : 16);
    drawShadowFish(ctx, fx, WATER_Y + 48, fishLen * 1.05, -1, G.time * 11, 0.42);
    // Spray crown where the fish tears the surface.
    ctx.strokeStyle = 'rgba(240,252,252,0.8)'; ctx.lineWidth = 3; ctx.lineCap = 'round';
    for (let i = 0; i < 9; i++) {
      const a = -Math.PI / 2 + (i - 4) * 0.24;
      const reach = (26 + Math.sin(G.time * 9 + i * 2.1) * 9) * (G.surging ? 1.5 : 0.8);
      ctx.beginPath();
      ctx.moveTo(fx + Math.cos(a) * 12, WATER_Y + 10);
      ctx.lineTo(fx + Math.cos(a) * reach, WATER_Y + 10 + Math.sin(a) * reach);
      ctx.stroke();
    }
    ctx.strokeStyle = 'rgba(255,255,255,0.5)'; ctx.lineWidth = 2.4;
    ctx.beginPath(); ctx.ellipse(fx, WATER_Y + 14, 52 + Math.sin(G.time * 6) * 7, 9, 0, 0, Math.PI * 2); ctx.stroke();
    drawFish(ctx, G.hooked.species, fx, fy, fishLen, -1, G.time * 13, -0.35 + Math.sin(G.time * 7) * 0.22);
    if (G.surging) text(ctx, 'SURGE — ease off!', fx, fy - 96, { size: 24, align: 'center', color: '#ff9d7a' });
    // Run arrow: the fish is bolting this way — steer the other way.
    const countered = G.steer === -G.runDir;
    const arrow = G.runDir < 0 ? '◀◀ it runs LEFT — hold D' : 'it runs RIGHT — hold A ▶▶';
    ctx.fillStyle = countered ? 'rgba(38,92,68,0.88)' : 'rgba(8,26,36,0.82)';
    roundRect(ctx, fx - 150, fy - 148, 300, 34, 10); ctx.fill();
    text(ctx, countered ? '✓ countered — reel!' : arrow, fx, fy - 131, { size: 16.5, align: 'center', color: countered ? '#d8ffd8' : '#ffe9a3' });
    drawReelMeters();
  }

  // Particles on top.
  for (const pt of G.particles) {
    ctx.fillStyle = `${pt.color}${Math.max(0, 1 - pt.t / pt.life)})`;
    ctx.beginPath(); ctx.arc(pt.x, pt.y, pt.r, 0, Math.PI * 2); ctx.fill();
  }
  drawFireflies(ctx, G.time, G.dayT);
  drawForeground(ctx, G.time, G.dayT);
  drawVignette(ctx, G.dayT);
}

// First-cast onboarding: three steps, one pill, gone once the bobber first lands.
function drawOnboarding() {
  if (G.taught || G.mode !== 'aim') return;
  const x = W / 2 - 330, y = 196, w = 660, h = 64;
  panel(ctx, x, y, w, h, 0.9);
  const steps = [['1', 'HOLD to charge', 'release to cast'], ['2', 'Watch for !', 'strike fast = +15%'], ['3', 'Hold to reel', 'ease off on SURGE']];
  steps.forEach(([n, top, sub], i) => {
    const sx = x + 36 + i * 218;
    ctx.fillStyle = '#ffd94d';
    ctx.beginPath(); ctx.arc(sx, y + h / 2, 17, 0, Math.PI * 2); ctx.fill();
    text(ctx, n, sx, y + h / 2 + 1, { size: 19, align: 'center', color: '#5a3c08' });
    text(ctx, top, sx + 28, y + 22, { size: 16.5, color: '#fff3c4' });
    text(ctx, sub, sx + 28, y + 44, { size: 13.5, color: '#bfe0ea' });
  });
}

function drawReelMeters() {
  const cap = TENSION_CAP[save.gear.line];
  const x = 430, y = 172, w = 580;
  panel(ctx, x - 18, y - 36, w + 36, 110, 0.87);
  text(ctx, 'LINE TENSION', x, y - 15, { size: 15.5, color: '#bfe0ea' });
  text(ctx, G.surging ? '⚠ it is running!' : G.holding ? 'reeling…' : 'hold SPACE / mouse to reel', x + w, y - 15, { size: 15.5, align: 'right', color: G.surging ? '#ff9d7a' : '#ffe2aa' });
  // Tension bar with danger zone.
  ctx.fillStyle = 'rgba(255,255,255,0.14)';
  roundRect(ctx, x, y, w, 24, 9); ctx.fill();
  const frac = Math.min(1, G.tension / cap);
  const grad = ctx.createLinearGradient(x, 0, x + w, 0);
  grad.addColorStop(0, '#7fd18b'); grad.addColorStop(0.62, '#ffd94d'); grad.addColorStop(0.85, '#ff8a5c'); grad.addColorStop(1, '#e23c2a');
  ctx.fillStyle = grad;
  if (frac > 0.01) { roundRect(ctx, x, y, w * frac, 24, 9); ctx.fill(); }
  ctx.fillStyle = 'rgba(226,60,42,0.9)';
  ctx.fillRect(x + w * 0.88, y - 4, 4, 32);
  text(ctx, 'SNAP!', x + w * 0.945, y + 12, { size: 13.5, align: 'center', color: '#ffb3a3' });
  // Distance bar.
  text(ctx, 'DISTANCE TO PIER', x, y + 44, { size: 15.5, color: '#bfe0ea' });
  ctx.fillStyle = 'rgba(255,255,255,0.14)';
  roundRect(ctx, x, y + 54, w, 16, 8); ctx.fill();
  ctx.fillStyle = '#6db7e8';
  if (G.distance > 0.01) { roundRect(ctx, x, y + 54, w * G.distance, 16, 8); ctx.fill(); }
  drawFish(ctx, G.hooked.species, x + w * G.distance, y + 62, 40, -1, G.time * 10);
  text(ctx, '◀ pier', x + w, y + 44, { size: 13.5, align: 'right', color: '#dff2f8' });
}

function drawCharge() {
  const x = 440, y = 172, w = 560;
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
  const x = 365, y = 118, w = 550, h = 420;
  const rarity = RARITY[c.species.rarity];
  // Pop-in: the card lands with a spring, overshooting then settling.
  const popT = Math.min(1, G.catchT / 0.38);
  const pop = 1 + Math.sin(popT * Math.PI) * 0.045 * (1 - popT) + (popT < 1 ? (popT - 1) * 0.12 : 0);
  ctx.save();
  ctx.translate(x + w / 2, y + h / 2); ctx.scale(pop, pop); ctx.translate(-(x + w / 2), -(y + h / 2));
  panel(ctx, x, y, w, h, 0.96);
  // Rarity border glow, brighter the rarer the fish.
  ctx.strokeStyle = rarity.color; ctx.lineWidth = 2 + c.species.rarity;
  ctx.globalAlpha = 0.55 + 0.3 * Math.sin(G.time * 3.4);
  roundRect(ctx, x + 3, y + 3, w - 6, h - 6, 14); ctx.stroke();
  ctx.globalAlpha = 1;
  text(ctx, c.trophy ? '★ TROPHY CATCH ★' : 'CAUGHT!', x + w / 2, y + 40, { size: 31, align: 'center', color: '#ffe2aa' });
  if (G.perfectHook) text(ctx, 'PERFECT STRIKE +15%', x + w / 2, y + 68, { size: 16, align: 'center', color: '#8fd18b' });
  // Rotating rarity rays behind the portrait — a rare fish arrives like sunrise.
  ctx.save();
  ctx.beginPath(); ctx.ellipse(x + w / 2, y + 164, 228, 92, 0, 0, Math.PI * 2); ctx.clip();
  const disc = ctx.createRadialGradient(x + w / 2, y + 164, 8, x + w / 2, y + 164, 230);
  disc.addColorStop(0, 'rgba(140,210,240,0.55)');
  disc.addColorStop(1, 'rgba(109,183,232,0.05)');
  ctx.fillStyle = disc;
  ctx.fillRect(x + w / 2 - 232, y + 64, 464, 200);
  ctx.translate(x + w / 2, y + 164);
  ctx.rotate(G.time * 0.16);
  ctx.fillStyle = rarity.color;
  for (let i = 0; i < 12; i++) {
    ctx.globalAlpha = i % 2 ? 0.05 : 0.13 + c.species.rarity * 0.035;
    ctx.beginPath();
    ctx.moveTo(0, 0);
    const a = (i / 12) * Math.PI * 2;
    ctx.lineTo(Math.cos(a) * 260, Math.sin(a) * 260);
    ctx.lineTo(Math.cos(a + 0.26) * 260, Math.sin(a + 0.26) * 260);
    ctx.closePath(); ctx.fill();
  }
  ctx.globalAlpha = 1;
  ctx.restore();
  drawFish(ctx, c.species, x + w / 2, y + 168, 268, 1, G.time * 6, Math.sin(G.time * 2.4) * 0.05);
  // Shine sweep crossing the portrait every few seconds.
  const sweep = ((G.time * 0.32) % 1.6) - 0.3;
  if (sweep > 0 && sweep < 1) {
    ctx.save();
    ctx.beginPath(); ctx.ellipse(x + w / 2, y + 164, 228, 92, 0, 0, Math.PI * 2); ctx.clip();
    const sx = x + w / 2 - 240 + sweep * 480;
    const shine = ctx.createLinearGradient(sx - 46, 0, sx + 46, 0);
    shine.addColorStop(0, 'rgba(255,255,255,0)');
    shine.addColorStop(0.5, 'rgba(255,255,255,0.28)');
    shine.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = shine;
    ctx.save(); ctx.translate(sx, y + 164); ctx.rotate(0.42); ctx.fillRect(-46, -130, 92, 260); ctx.restore();
    ctx.restore();
  }
  if (G.newSpecies) {
    ctx.save();
    ctx.translate(x + 86, y + 96); ctx.rotate(-0.32);
    ctx.fillStyle = '#c8452c';
    roundRect(ctx, -72, -17, 144, 34, 8); ctx.fill();
    ctx.strokeStyle = '#ffe2aa'; ctx.lineWidth = 2;
    roundRect(ctx, -72, -17, 144, 34, 8); ctx.stroke();
    text(ctx, 'NEW SPECIES!', 0, 1, { size: 17, align: 'center', color: '#fff3c4' });
    ctx.restore();
  }
  text(ctx, c.species.name, x + w / 2, y + 258, { size: 33, align: 'center' });
  text(ctx, `${'★'.repeat(c.species.rarity + 1)} ${rarity.label}`, x + w / 2, y + 288, { size: 18, align: 'center', color: rarity.color });
  text(ctx, `${c.kg.toFixed(2)} kg · ${c.cm} cm`, x + w / 2, y + 316, { size: 20, align: 'center', color: '#bfe0ea' });
  text(ctx, `“${c.species.blurb}”`, x + w / 2, y + 342, { size: 16, align: 'center', color: '#d8e6e2', weight: 'italic' });
  const count = save.log[c.species.id]?.count || 1;
  text(ctx, G.newSpecies ? 'First page in your ledger!' : `Ledger: ${count} caught · best ${(save.log[c.species.id]?.bestKg || c.kg).toFixed(2)} kg`,
    x + w / 2 - 92, y + 372, { size: 15.5, align: 'center', color: G.newSpecies ? '#ffd94d' : '#bfe0ea' });
  coinIcon(ctx, x + w / 2 + 104, y + 372, 10);
  text(ctx, `worth ${c.value}`, x + w / 2 + 120, y + 372, { size: 18, color: '#ffd94d' });
  const lvNow = levelForXp(save.xp || 0);
  text(ctx, G.levelUp
    ? `★ LEVEL UP — Angler Lv ${G.levelUp}! Purse +${25 * G.levelUp}c`
    : `+${G.catchXp} XP · Angler Lv ${lvNow.level} (${lvNow.into}/${lvNow.need} to Lv ${lvNow.level + 1})`,
    x + w / 2, y + h - 16, { size: 16, align: 'center', color: G.levelUp ? '#ffd94d' : '#8fd0e8' });
  if (G.streak >= 2) text(ctx, `STREAK ×${G.streak}`, x + w - 20, y + 96, { size: 15, align: 'right', color: '#ff9d5c' });
  ctx.restore();
  button(530, 556, 220, 48, 'Into the creel', () => { G.hooked = null; G.bobber = null; G.mode = 'aim'; if (G.dayT >= 1) endDay(); }, { size: 18 });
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
  const x = 56, y = 36, w = 1168, h = 648;
  panel(ctx, x, y, w, h, 0.97);
  text(ctx, 'THE TIDELEDGER', x + 34, y + 38, { size: 27, color: '#ffe2aa' });
  const lvShop = levelForXp(save.xp || 0);
  text(ctx, `Angler Lv ${lvShop.level} · Day ${save.day} · ${save.totalCaught} fish all-time · best day ${save.bestDay}c`, x + 34, y + 66, { size: 15.5, color: '#bfe0ea' });
  ctx.fillStyle = 'rgba(255,255,255,0.16)';
  roundRect(ctx, x + 34, y + 78, 240, 8, 4); ctx.fill();
  ctx.fillStyle = '#8fd0e8';
  if (lvShop.into > 0) { roundRect(ctx, x + 34, y + 78, 240 * Math.min(1, lvShop.into / lvShop.need), 8, 4); ctx.fill(); }
  text(ctx, `${lvShop.into}/${lvShop.need} XP to Lv ${lvShop.level + 1}`, x + 286, y + 82, { size: 12.5, color: '#8fb4c2' });
  coinIcon(ctx, x + w - 300, y + 38, 11);
  text(ctx, `${save.coins} coins`, x + w - 282, y + 38, { size: 21, color: '#ffd94d' });
  button(x + w - 128, y + 18, 96, 40, 'Close ✕', () => closeShop());

  // Left: species log, two columns of six — twelve species to fill the ledger.
  text(ctx, `SPECIES LOG — ${Object.keys(save.log).length}/${SPECIES.length} discovered`, x + 34, y + 100, { size: 16, color: '#8fd0e8' });
  SPECIES.forEach((s, i) => {
    const col = Math.floor(i / 6), row = i % 6;
    const lx = x + 30 + col * 318, ly = y + 122 + row * 66;
    const entry = save.log[s.id];
    ctx.fillStyle = entry ? 'rgba(255,255,255,0.07)' : 'rgba(255,255,255,0.03)';
    roundRect(ctx, lx, ly, 302, 56, 9); ctx.fill();
    if (entry) drawFish(ctx, s, lx + 48, ly + 28, 60, 1, G.time * 5 + i);
    else {
      drawSilhouetteFish(ctx, s, lx + 48, ly + 28, 60);
      text(ctx, '?', lx + 48, ly + 28, { size: 22, align: 'center', color: 'rgba(220,238,244,0.85)' });
    }
    text(ctx, entry ? s.name : 'Undiscovered', lx + 96, ly + 19, { size: 17, color: entry ? '#f4ead8' : '#7d97a1' });
    text(ctx, entry
      ? `${'★'.repeat(s.rarity + 1)} ${RARITY[s.rarity].label} · ×${entry.count} · best ${entry.bestKg.toFixed(2)} kg`
      : `${'★'.repeat(s.rarity + 1)} ${RARITY[s.rarity].label} · not yet caught`,
      lx + 96, ly + 40, { size: 13.5, color: RARITY[s.rarity].color });
  });
  text(ctx, `Best streak ×${save.bestStreak} · quests completed ${save.questsDone} · ${G.weather.name} today`,
    x + 34, y + h - 24, { size: 14.5, color: '#8fb4c2' });

  // Right: sell + upgrades.
  const rx = x + 696;
  text(ctx, 'MARKET & GEAR', rx, y + 100, { size: 16, color: '#8fd0e8' });
  ctx.fillStyle = 'rgba(255,226,170,0.1)';
  roundRect(ctx, rx, y + 116, 404, 54, 10); ctx.fill();
  text(ctx, `Creel: ${G.creel.length} fish`, rx + 16, y + 134, { size: 17 });
  text(ctx, G.creel.length ? `sells for ${creelValue()} coins (creel bonus included)` : 'empty — go catch dinner', rx + 16, y + 155, { size: 14, color: '#bfe0ea' });
  button(rx + 272, y + 124, 118, 38, 'Sell all', () => sellCreel(), { fill: 'rgba(122,84,16,0.9)', color: '#ffe9a3' });

  UPGRADES.forEach((up, i) => {
    const uy = y + 184 + i * 62;
    const tier = save.gear[up.id];
    ctx.fillStyle = 'rgba(255,255,255,0.06)';
    roundRect(ctx, rx, uy, 404, 54, 10); ctx.fill();
    text(ctx, `${i + 1}. ${up.name}`, rx + 16, uy + 19, { size: 17 });
    text(ctx, tier >= 3 ? 'fully upgraded' : up.desc[tier], rx + 16, uy + 39, { size: 13.5, color: '#bfe0ea' });
    // Tier pips.
    for (let t = 0; t < 3; t++) {
      ctx.fillStyle = t < tier ? '#ffd94d' : 'rgba(255,255,255,0.2)';
      ctx.beginPath(); ctx.arc(rx + 238 + t * 20, uy + 27, 6, 0, Math.PI * 2); ctx.fill();
    }
    if (tier < 3) {
      const price = up.tiers[tier];
      button(rx + 304, uy + 8, 88, 38, `${price}c`, () => buyUpgrade(up),
        { fill: save.coins >= price ? 'rgba(38,92,68,0.92)' : 'rgba(70,70,70,0.8)', color: save.coins >= price ? '#d8ffd8' : '#b9b9b9' });
    } else {
      text(ctx, 'MAX', rx + 348, uy + 27, { size: 16, align: 'center', color: '#ffd94d' });
    }
  });

  // Today's quest, big and proud, under the gear.
  const qy = y + 448;
  ctx.fillStyle = G.questDone ? 'rgba(80,160,90,0.16)' : 'rgba(255,217,77,0.1)';
  roundRect(ctx, rx, qy, 404, 92, 12); ctx.fill();
  ctx.strokeStyle = G.questDone ? 'rgba(143,209,139,0.6)' : 'rgba(255,217,77,0.45)';
  ctx.lineWidth = 1.8;
  roundRect(ctx, rx, qy, 404, 92, 12); ctx.stroke();
  text(ctx, G.questDone ? '★ TODAY’S QUEST — DONE' : 'TODAY’S QUEST', rx + 16, qy + 22, { size: 15, color: G.questDone ? '#8fd18b' : '#ffe9a3' });
  text(ctx, G.quest.name, rx + 16, qy + 46, { size: 17.5 });
  ctx.fillStyle = 'rgba(255,255,255,0.16)';
  roundRect(ctx, rx + 16, qy + 62, 280, 10, 5); ctx.fill();
  ctx.fillStyle = G.questDone ? '#8fd18b' : '#ffd94d';
  const qFrac2 = Math.min(1, G.questProgress / G.quest.goal);
  if (qFrac2 > 0.01) { roundRect(ctx, rx + 16, qy + 62, 280 * qFrac2, 10, 5); ctx.fill(); }
  text(ctx, `${G.questProgress}/${G.quest.goal} · +${G.quest.reward}c`, rx + 388, qy + 67, { size: 15, align: 'right', color: '#ffd94d' });
  text(ctx, 'Keys 1–4 buy gear · S sells the creel · L / Esc closes', rx, y + h - 24, { size: 13.5, color: '#8fb4c2' });
}

function drawTitle() {
  ctx.fillStyle = 'rgba(6,20,28,0.3)';
  ctx.fillRect(0, 0, W, H);
  // Logo: a leaping koi arcs over the wordmark, trailing spray.
  const arcT = (G.time * 0.22) % 1;
  const kx = W / 2 - 300 + arcT * 600;
  const ky = 74 - Math.sin(arcT * Math.PI) * 34;
  drawFish(ctx, SPECIES[5], kx, ky, 96, 1, G.time * 12, (0.55 - arcT) * 0.9);
  for (let i = 0; i < 7; i++) {
    ctx.fillStyle = `rgba(235,250,252,${0.5 - i * 0.06})`;
    ctx.beginPath();
    ctx.arc(kx - 40 - i * 17, ky + 16 + i * 5 + Math.sin(G.time * 6 + i) * 2, 3.4 - i * 0.32, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.save();
  ctx.font = 'bold 96px Georgia, serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.lineWidth = 10; ctx.strokeStyle = 'rgba(10,34,48,0.85)';
  ctx.strokeText('TIDELEDGER', W / 2, 138);
  const logoGrad = ctx.createLinearGradient(0, 92, 0, 184);
  logoGrad.addColorStop(0, '#fff8dc'); logoGrad.addColorStop(0.55, '#ffe2aa'); logoGrad.addColorStop(1, '#e9a13c');
  ctx.fillStyle = logoGrad;
  ctx.fillText('TIDELEDGER', W / 2, 138);
  ctx.restore();
  text(ctx, '— One Day on the Pier —', W / 2, 196, { size: 29, align: 'center', color: '#ffe2aa', weight: 'italic' });
  panel(ctx, 290, 226, 700, 196, 0.88);
  text(ctx, 'Aim with the mouse · hold SPACE to charge · release to cast', W / 2, 260, { size: 19, align: 'center' });
  text(ctx, 'When the bobber strikes — ! — press fast: a perfect strike pays +15%', W / 2, 292, { size: 19, align: 'center' });
  text(ctx, 'Hold to reel, ease off on the surge, steer A/D against its runs', W / 2, 324, { size: 19, align: 'center' });
  text(ctx, 'Three spots (1/2/3) · three baits (Q) · weather, a daily quest, angler levels', W / 2, 356, { size: 17, align: 'center', color: '#ffe9a3' });
  text(ctx, 'Fill the ledger of 12 species, sell the creel, buy gear before dusk · L = ledger', W / 2, 388, { size: 15.5, align: 'center', color: '#bfe0ea' });
  const pulse = 1 + Math.sin(G.time * 3.2) * 0.02;
  ctx.save();
  ctx.translate(W / 2, 482); ctx.scale(pulse, pulse); ctx.translate(-W / 2, -482);
  button(490, 450, 300, 64, save.day > 1 || save.totalCaught ? `Continue — Day ${save.day}` : '🎣 Start fishing', () => { startAmbient(); startDay(); }, { size: 22, fill: 'rgba(122,84,16,0.94)', color: '#fff3c4' });
  ctx.restore();
  if (save.totalCaught) text(ctx, `${save.totalCaught} fish caught all-time · ${save.coins} coins in the purse`, W / 2, 540, { size: 16, align: 'center', color: '#dff2f8' });
}

function drawDayEnd() {
  ctx.fillStyle = 'rgba(6,20,28,0.5)';
  ctx.fillRect(0, 0, W, H);
  const x = 365, y = 140, w = 550, h = 380;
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
  button(500, 548, 280, 54, `Sleep — start Day ${save.day + 1}`, () => nextDay(), { size: 19 });
}

function render() {
  G.buttons = [];
  ctx.save();
  if (G.shake > 0.02) ctx.translate((rng() - 0.5) * G.shake * 5, (rng() - 0.5) * G.shake * 4);
  drawScene();
  ctx.restore();

  if (G.mode === 'charge') drawCharge();
  drawOnboarding();
  if (G.mode !== 'title') drawHUD();
  if (G.messageT > 0 && G.mode !== 'shop') {
    ctx.fillStyle = 'rgba(8,26,36,0.82)';
    const wdt = Math.min(980, 60 + G.message.length * 9.4);
    roundRect(ctx, W / 2 - wdt / 2, 116, wdt, 40, 11); ctx.fill();
    text(ctx, G.message, W / 2, 136, { size: 18, align: 'center', color: '#fff3c4' });
  }

  switch (G.mode) {
    case 'title': drawTitle(); break;
    case 'aim': hintBar('Mouse aims · HOLD Space to charge · 1/2/3 spots · Q bait · L ledger & shop · deeper = rarer'); break;
    case 'charge': hintBar('Release to cast — the gold mark is deep water, where the rare ones live'); break;
    case 'cast': hintBar('Away it goes…'); break;
    case 'wait': hintBar('Watch the bobber… a shadow circling means a bite is near'); break;
    case 'bite': hintBar('STRIKE! Press Space or click NOW — fast strike = perfect +15%!'); break;
    case 'reel': hintBar('HOLD to reel · RELEASE on the surge · steer A/D against its runs · slack loses it'); break;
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
  const k = e.key.toLowerCase();
  G.keys[k] = true;
  if (e.repeat) return;
  if (k === ' ' || k === 'enter') {
    e.preventDefault();
    startAmbient();
    if (G.mode === 'title') { startDay(); return; }
    if (G.mode === 'dayend') { nextDay(); return; }
    press();
  } else if (k === 'arrowleft' || k === 'a') {
    if (G.mode === 'aim') G.aimX = Math.max(440, G.aimX - 36);
  } else if (k === 'arrowright' || k === 'd') {
    if (G.mode === 'aim') G.aimX = Math.min(CAST_RANGE[save.gear.rod], G.aimX + 36);
  } else if (['1', '2', '3'].includes(k) && G.mode === 'aim') {
    chooseSpot(Number(k) - 1);
  } else if (k === 'q') {
    cycleBait();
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
  G.keys[e.key.toLowerCase()] = false;
  if (e.key === ' ') release();
});

// ---------- staged screenshot scenes (deterministic, real game rendering) ----------
function stageShot(name) {
  G.time = 14.25;
  // Shared staged progress: day 3, a streak running, quest two-thirds done.
  save.day = 3; save.coins = 268; save.gear = { rod: 2, line: 1, lure: 1, creel: 1 };
  save.bestStreak = 5; save.questsDone = 2; save.xp = 214; // Angler Lv 3, mid-bar
  G.taught = true;
  G.weather = { id: 'golden', name: 'Golden Calm', blurb: 'trophy fish feed at the light', biteMult: 0.9, rare: 1.3, epic: 1.4 };
  G.quest = { id: 'rare3', name: 'Catch 3 Rare-or-better fish', goal: 3, reward: 120, kind: 'rare' };
  G.questProgress = 2; G.questDone = false;
  G.streak = 3; G.dayCaught = 5; G.dayEarned = 96;
  G.spotIdx = 1; G.baitIdx = 1; // Lantern Deep, Shrimp Skewer
  if (name === 'fight') {
    // COVER: golden hour at Lantern Deep — an epic Starback Sturgeon leaps on a
    // humming line, tension near the snap mark, quest and streak counting.
    G.dayT = 0.84; G.mode = 'reel';
    G.bobber = { x: 1020, y: WATER_Y + 20 };
    G.hooked = { species: SPECIES[8], kg: 9.6, cm: 104, value: 228, trophy: true };
    G.distance = 0.66; G.tension = 84; G.surging = true; G.holding = false; G.rodBend = 0.84;
    G.runDir = 1; G.steer = 0; G.shake = 0.35;
    G.leaps.push({ x: 560, t: 0.42, dur: 0.85, dir: 1, species: SPECIES[5], len: 66 });
    G.creel = [{ species: SPECIES[1], kg: 0.8, cm: 34, value: 9 }, { species: SPECIES[3], kg: 1.6, cm: 48, value: 24 }, { species: SPECIES[5], kg: 3.1, cm: 62, value: 58 }];
    splash(806, WATER_Y + 4, 44, 190);
    sparkle(806, WATER_Y - 60, 18);
  } else if (name === 'bite') {
    // Dawn in the Reed Shallows: the bobber dips, rings spread, strike now.
    G.weather = { id: 'sunny', name: 'Bright & Calm', blurb: 'a fair day for it', biteMult: 1, rare: 1, epic: 1 };
    G.spotIdx = 0; G.baitIdx = 0; // Reed Shallows, Garden Worm
    G.dayT = 0.1; G.mode = 'bite'; G.biteWindow = 0.8;
    G.bobber = { x: 860, y: WATER_Y + 8 };
    G.rodBend = 0.12;
    G.creel = [{ species: SPECIES[1], kg: 0.8, cm: 34, value: 9 }, { species: SPECIES[2], kg: 1.9, cm: 52, value: 16 }];
    G.leaps.push({ x: 1080, t: 0.5, dur: 0.85, dir: -1, species: SPECIES[3], len: 58 });
    splash(860, WATER_Y + 4, 26, 120);
  } else if (name === 'catch') {
    G.dayT = 0.68; G.mode = 'catch';
    G.hooked = { species: SPECIES[11], kg: 14.6, cm: 128, value: 589, trophy: true, streakMult: 1.35 };
    G.newSpecies = true;
    G.perfectHook = true;
    G.streak = 4; G.questProgress = 3; G.questDone = true;
    G.catchT = 1.2; G.catchXp = 64; G.levelUp = 0; save.xp = 278;
    save.log = { minnow: { count: 9, bestKg: 0.31 }, perch: { count: 6, bestKg: 0.94 }, carp: { count: 4, bestKg: 2.4 }, trout: { count: 3, bestKg: 1.9 }, koi: { count: 1, bestKg: 3.1 }, leviathan: { count: 1, bestKg: 14.6 } };
    G.creel = [{ species: SPECIES[1], kg: 0.8, cm: 34, value: 9 }, { species: SPECIES[11], kg: 14.6, cm: 128, value: 589 }];
    sparkle(640, 300, 40);
    confetti(640, 280, 4);
  } else if (name === 'shop') {
    save.day = 4; save.coins = 486; save.totalCaught = 63; save.bestDay = 412; save.xp = 402;
    save.gear = { rod: 2, line: 1, lure: 2, creel: 1 };
    save.log = {
      minnow: { count: 14, bestKg: 0.36 }, perch: { count: 11, bestKg: 1.02 }, carp: { count: 7, bestKg: 2.9 },
      trout: { count: 6, bestKg: 2.2 }, darter: { count: 4, bestKg: 0.61 }, koi: { count: 3, bestKg: 4.4 },
      eel: { count: 2, bestKg: 3.3 }, catfish: { count: 1, bestKg: 6.8 }, pike: { count: 2, bestKg: 5.1 },
    };
    G.dayT = 0.84; G.mode = 'shop'; G.shopFrom = 'aim';
    G.creel = [
      { species: SPECIES[5], kg: 3.4, cm: 64, value: 61 },
      { species: SPECIES[6], kg: 2.6, cm: 71, value: 72 },
      { species: SPECIES[9], kg: 4.2, cm: 78, value: 88 },
      { species: SPECIES[3], kg: 1.8, cm: 51, value: 27 },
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
