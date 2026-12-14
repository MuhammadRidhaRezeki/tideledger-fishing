# Tideledger — One Day on the Pier

[![make.fun · best-fishing-game-20261213-1200](https://make.fun/badge/best-fishing-game-20261213-1200.svg)](https://make.fun/bounty/best-fishing-game-20261213-1200?utm_source=github&utm_medium=readme&utm_campaign=best-fishing-game-20261213-1200)
[![rank](https://make.fun/badge/best-fishing-game-20261213-1200/MuhammadRidhaRezeki/tideledger-fishing/rank.svg)](https://make.fun/bounty/best-fishing-game-20261213-1200/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-fishing-game-20261213-1200)
[![reward](https://make.fun/badge/best-fishing-game-20261213-1200/MuhammadRidhaRezeki/tideledger-fishing/reward.svg)](https://make.fun/bounty/best-fishing-game-20261213-1200?utm_source=github&utm_medium=readme&utm_campaign=best-fishing-game-20261213-1200)

Built for the [make.fun fishing game bounty](https://make.fun/bounty/best-fishing-game-20261213-1200).

A complete fishing game in plain canvas and WebAudio. No libraries, no assets, no network:
every pixel is drawn with paths and every sound is synthesised.

You fish from a wooden pier from dawn to dusk, under snow-capped peaks, with the pier cat
supervising. Aim with the mouse, hold to charge the cast, watch the bobber, strike the
instant it dips (a perfect strike pays +15%), then work the reel — hold to wind in, ease
off when the fish surges or the line snaps, steer A/D against its sideways runs, and don't
let it go slack. Three spots (Reed Shallows, Lantern Deep, Misty Cove), three baits (Garden
Worm, Shrimp Skewer, Firefly Jar), daily weather and a daily quest all change what bites.
Twelve original species live in the lake, from the Pebble Minnow to The Gilded Leviathan —
each with its own silhouette: the ribbon eel, the whiskered lantern catfish, the armoured
starback sturgeon, the crowned leviathan. Catch streaks multiply what a fish is worth, and
every catch earns angler XP toward the next level (and its coin purse). Every catch is
written into your ledger with its weight and best-of record; undiscovered species wait as
silhouettes. Sell the creel at the market, buy a better rod, line, lure and creel, and
close the day's ledger at dusk — then sleep and fish the next day. Progress saves in the
browser.

## Play

Serve the `game/` folder with any static server and open `index.html`:

```
node serve.ts        # http://localhost:8080
```

- **Mouse** aims, **hold Space / mouse** charges the cast, release to cast
- **Space / click** the instant the bobber strikes (`!`) to hook — fast is perfect
- **Hold** to reel, **release** during a surge, **A/D** steer against the fish's runs
- **1/2/3** change fishing spot, **Q** cycles bait (or click the tabs/chips)
- **L** opens the ledger & gear shop (keys 1–4 buy, S sells), **M** mutes

## Layout

- `game/` — the static game (`index.html`, `style.css`, `src/` ES modules: `data.js` species & gear, `world.js` spots/baits/weather/quests, `art.js` all drawing, `audio.js` synthesised sound, `main.js` game flow)
- `main.ts` — hand-in program: copies `game/` + `screenshots/` to `/output` and writes `dossier.json`
- `vendor/makefun-game.ts` — the competition kit's dossier library, unchanged
- `screenshots/` — real renders of the game (staged via `?shot=fight|bite|catch|shop`)
- `serve.ts` — a tiny local static server for playing during development

MIT licensed. Original idea, art, sounds and names.
