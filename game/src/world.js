// Tideledger world: fishing spots, baits, daily weather and daily quests.
// Where you fish, what you tie on, and what the sky is doing all change the catch.

import { makeRng } from './data.js';

// Three spots along the lake. Keys 1/2/3 (or click the tabs) move the angler's cast water.
// Each spot favours different species, bites at a different pace, and is drawn differently.
export const SPOTS = [
  {
    id: 'shallows', name: 'Reed Shallows', key: '1',
    blurb: 'quick bites · carp & perch',
    biteMult: 0.62, rare: 0.7, epic: 0.5,
    ids: { carp: 2.6, perch: 2.0, minnow: 1.8, darter: 1.5 },
    tint: 'rgba(140,220,170,0.10)',
  },
  {
    id: 'deep', name: 'Lantern Deep', key: '2',
    blurb: 'slow, heavy · koi, pike & legends',
    biteMult: 1.25, rare: 1.9, epic: 2.2,
    ids: { koi: 2.2, pike: 2.4, sturgeon: 2.0, leviathan: 2.6 },
    tint: 'rgba(20,40,110,0.16)',
  },
  {
    id: 'cove', name: 'Misty Cove', key: '3',
    blurb: 'foggy · eels & lantern fish',
    biteMult: 0.95, rare: 1.35, epic: 1.7,
    ids: { eel: 3.0, catfish: 2.8, darter: 2.0, gar: 2.2 },
    tint: 'rgba(200,220,235,0.14)',
  },
];

// Baits cycle with Q (or click). A real trade: speed now, or rarity later.
export const BAITS = [
  { id: 'worm', name: 'Garden Worm', icon: 'worm', blurb: 'bites come fast', biteMult: 0.6, rare: 0.85, epic: 0.8 },
  { id: 'shrimp', name: 'Shrimp Skewer', icon: 'shrimp', blurb: 'rare fish notice', biteMult: 1.0, rare: 1.8, epic: 1.3 },
  { id: 'firefly', name: 'Firefly Jar', icon: 'firefly', blurb: 'slow… but the deep ones rise', biteMult: 1.55, rare: 1.5, epic: 2.6 },
];

// One weather per day, seeded by the day number so a day feels like a place.
export const WEATHERS = [
  { id: 'sunny', name: 'Bright & Calm', blurb: 'a fair day for it', biteMult: 1.0, rare: 1.0, epic: 1.0 },
  { id: 'golden', name: 'Golden Calm', blurb: 'trophy fish feed at the light', biteMult: 0.9, rare: 1.3, epic: 1.4 },
  { id: 'rain', name: 'Soft Rain', blurb: 'rain rings wake the lake — fast bites', biteMult: 0.55, rare: 1.15, epic: 1.1 },
  { id: 'mist', name: 'Lake Mist', blurb: 'something old moves in the fog', biteMult: 1.1, rare: 1.45, epic: 1.8 },
];

export function weatherForDay(day) {
  const rng = makeRng(day * 7919 + 13);
  return WEATHERS[Math.floor(rng() * WEATHERS.length)];
}

// The day's quest: one clear goal with a coin reward, tracked in the HUD and the ledger.
export const QUESTS = [
  { id: 'rare3', name: 'Catch 3 Rare-or-better fish', goal: 3, reward: 120, kind: 'rare' },
  { id: 'earn', name: 'Earn 220 coins from sales', goal: 220, reward: 90, kind: 'earn' },
  { id: 'heavy', name: 'Land a fish over 4.0 kg', goal: 1, reward: 110, kind: 'heavy' },
  { id: 'creel6', name: 'Catch 6 fish before dusk', goal: 6, reward: 80, kind: 'count' },
  { id: 'spots', name: 'Catch a fish at every spot', goal: 3, reward: 100, kind: 'spots' },
  { id: 'streak', name: 'Build a ×4 catch streak', goal: 4, reward: 130, kind: 'streak' },
];

export function questForDay(day) {
  const rng = makeRng(day * 104729 + 7);
  return QUESTS[Math.floor(rng() * QUESTS.length)];
}

// Merge spot + bait + weather into the bonus pickSpecies understands.
export function catchBonus(spot, bait, weather) {
  return {
    rare: spot.rare * bait.rare * weather.rare,
    epic: spot.epic * bait.epic * weather.epic,
    ids: spot.ids,
    biteMult: spot.biteMult * bait.biteMult * weather.biteMult,
  };
}
