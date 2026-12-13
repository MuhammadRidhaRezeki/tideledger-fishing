// Tideledger data: species, upgrades, and the seeded random source every system shares.
// All names, colours and numbers here are original to this game.

export const W = 1280;
export const H = 720;
export const WATER_Y = 452;          // surface line of the lake
export const PIER_END = 352;         // right edge of the wooden pier
export const ROD_TIP = { x: 318, y: 168 };

// Deterministic RNG (mulberry32) so screenshot staging and replays are reproducible.
export function makeRng(seed) {
  let a = seed >>> 0;
  return function rng() {
    a |= 0; a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// rarity: 0 common, 1 uncommon, 2 rare, 3 epic, 4 legendary
// pattern: how art.js paints the flank — 'plain' | 'stripes' | 'spots' | 'bands' | 'stars' | 'glow'
export const SPECIES = [
  { id: 'minnow',   name: 'Pebble Minnow',    rarity: 0, weight: 34, kg: [0.05, 0.4],  coins: 3,   strength: 0.35, body: '#b8c9c4', belly: '#eef3ec', fin: '#8fa8a0', pattern: 'plain',   blurb: 'Small, silver, and endlessly optimistic.' },
  { id: 'perch',    name: 'Ember Perch',      rarity: 0, weight: 26, kg: [0.2, 1.1],   coins: 7,   strength: 0.5,  body: '#e08a3c', belly: '#f7d9a8', fin: '#b85c22', pattern: 'bands',   blurb: 'Its flank glows like a banked coal.' },
  { id: 'carp',     name: 'Reed Carp',        rarity: 0, weight: 20, kg: [0.6, 3.2],   coins: 11,  strength: 0.65, body: '#7d9b57', belly: '#d9e2b8', fin: '#57703a', pattern: 'spots',   blurb: 'Tastes faintly of pondweed and patience.' },
  { id: 'trout',    name: 'Sunspot Trout',    rarity: 1, weight: 13, kg: [0.5, 2.6],   coins: 18,  strength: 0.8,  body: '#c96f4a', belly: '#f6e3c2', fin: '#96502f', pattern: 'spots',   blurb: 'Speckled with little bottled sunsets.' },
  { id: 'darter',   name: 'Violet Darter',    rarity: 1, weight: 10, kg: [0.15, 0.8],  coins: 24,  strength: 0.9,  body: '#7a5fb0', belly: '#d9cdf2', fin: '#533d80', pattern: 'stripes', blurb: 'Faster than the rumour of itself.' },
  { id: 'koi',      name: 'Copper Koi',       rarity: 2, weight: 6.5, kg: [1.2, 5.5],  coins: 42,  strength: 1.0,  body: '#d97b2f', belly: '#fdf0d8', fin: '#a8541c', pattern: 'spots',   blurb: 'A coin that learned to swim.' },
  { id: 'eel',      name: 'Moonfin Eel',      rarity: 2, weight: 5,  kg: [0.8, 4.0],   coins: 55,  strength: 1.15, body: '#3e5f7a', belly: '#b9d2e2', fin: '#27435a', pattern: 'glow',    blurb: 'It surfaces only when the moon is listening.' },
  { id: 'catfish',  name: 'Lantern Catfish',  rarity: 3, weight: 3,  kg: [2.5, 9.0],   coins: 95,  strength: 1.35, body: '#4c4a68', belly: '#c9c4de', fin: '#33314c', pattern: 'glow',    blurb: 'Carries its own small harbour light.' },
  { id: 'sturgeon', name: 'Starback Sturgeon', rarity: 3, weight: 1.8, kg: [4, 14],    coins: 160, strength: 1.55, body: '#33566b', belly: '#cfe0e8', fin: '#1f3a4a', pattern: 'stars',   blurb: 'A slow constellation with whiskers.' },
  { id: 'pike',     name: 'Amber Pike',       rarity: 2, weight: 4.2, kg: [1.8, 7.5],  coins: 68,  strength: 1.28, body: '#c98a2e', belly: '#f7e3b0', fin: '#8f5c14', pattern: 'stripes', blurb: 'It strikes like a dropped lantern.' },
  { id: 'gar',      name: 'Cloud Gar',        rarity: 3, weight: 2.1, kg: [3.0, 11.0], coins: 135, strength: 1.45, body: '#8fa8b8', belly: '#eef4f2', fin: '#5d7a8c', pattern: 'spots',   blurb: 'A grey cloud that decided to hunt.' },
  { id: 'leviathan', name: 'The Gilded Leviathan', rarity: 4, weight: 0.45, kg: [9, 22], coins: 420, strength: 1.9, body: '#d4a017', belly: '#fff3c4', fin: '#9c7208', pattern: 'stars',   blurb: 'Every ledger has one page it cannot close.' },
];

export const RARITY = [
  { label: 'Common',    color: '#cfd8d3' },
  { label: 'Uncommon',  color: '#8fd18b' },
  { label: 'Rare',      color: '#6db7e8' },
  { label: 'Epic',      color: '#c39bf0' },
  { label: 'Legendary', color: '#ffd94d' },
];

// Shop upgrades, three tiers each. Effects are read in main.js.
export const UPGRADES = [
  { id: 'rod',   name: 'Willow Rod',    icon: 'rod',   tiers: [40, 110, 260], desc: ['+cast reach', '+cast reach, steadier charge', 'longest casts, calmest charge'] },
  { id: 'line',  name: 'Braided Line',  icon: 'line',  tiers: [35, 95, 220],  desc: ['tension cap 115', 'tension cap 135', 'tension cap 160 — hold a legend'] },
  { id: 'lure',  name: 'Firefly Lure',  icon: 'lure',  tiers: [45, 120, 300], desc: ['rare fish bite more often', 'rarer still, faster bites', 'the deep ones come looking'] },
  { id: 'creel', name: 'Oak Creel',     icon: 'creel', tiers: [30, 85, 200],  desc: ['+15% sale value', '+35% sale value', '+60% sale value'] },
];

export const DAY_SECONDS = 300; // one in-game day, dawn to dusk, in real seconds

export function pickSpecies(rng, lureTier, depth, bonus = {}) {
  // depth 0..1 (how far the cast landed); deeper water and better lures shift weight to rarities.
  // bonus carries spot / bait / weather multipliers: { rare, epic, ids: { speciesId: mult } }.
  let total = 0;
  const weights = SPECIES.map((s) => {
    let w = s.weight;
    if (s.rarity >= 2) w *= 1 + lureTier * 0.9 + depth * 1.6;
    if (s.rarity === 4) w *= 0.35 + depth * 1.4 + lureTier * 0.5;
    if (s.rarity === 0) w *= 1.15 - depth * 0.45;
    if (s.rarity >= 2 && bonus.rare) w *= bonus.rare;
    if (s.rarity >= 3 && bonus.epic) w *= bonus.epic;
    if (bonus.ids && bonus.ids[s.id]) w *= bonus.ids[s.id];
    total += w;
    return w;
  });
  let roll = rng() * total;
  for (let i = 0; i < SPECIES.length; i++) {
    roll -= weights[i];
    if (roll <= 0) return SPECIES[i];
  }
  return SPECIES[0];
}

export function rollCatch(rng, species) {
  const t = Math.pow(rng(), 1.6); // most fish modest, a few whoppers
  const kg = species.kg[0] + (species.kg[1] - species.kg[0]) * t;
  const cm = Math.round(9 + Math.cbrt(kg) * 26 + rng() * 4);
  const value = Math.max(1, Math.round(species.coins * (0.55 + t * 1.15)));
  return { species, kg, cm, value, trophy: t > 0.86 };
}
