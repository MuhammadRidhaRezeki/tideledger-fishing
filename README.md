# Tideledger — One Day on the Pier

[![make.fun · best-fishing-game-20261213-1200](https://make.fun/badge/best-fishing-game-20261213-1200.svg)](https://make.fun/bounty/best-fishing-game-20261213-1200?utm_source=github&utm_medium=readme&utm_campaign=best-fishing-game-20261213-1200)
[![rank](https://make.fun/badge/best-fishing-game-20261213-1200/MuhammadRidhaRezeki/tideledger-fishing/rank.svg)](https://make.fun/bounty/best-fishing-game-20261213-1200/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-fishing-game-20261213-1200)
[![reward](https://make.fun/badge/best-fishing-game-20261213-1200/MuhammadRidhaRezeki/tideledger-fishing/reward.svg)](https://make.fun/bounty/best-fishing-game-20261213-1200?utm_source=github&utm_medium=readme&utm_campaign=best-fishing-game-20261213-1200)

Built for the [make.fun fishing game bounty](https://make.fun/bounty/best-fishing-game-20261213-1200).

A complete fishing game in plain canvas and WebAudio. No libraries, no assets, no network:
every pixel is drawn with paths and every sound is synthesised.

You fish from a wooden pier from dawn to dusk. Aim with the mouse, hold to charge the cast,
watch the bobber, strike when it dips, then work the reel — hold to wind in, ease off when
the fish surges or the line snaps, and don't let it go slack. Ten original species live in
the lake, from the Pebble Minnow to The Gilded Leviathan; deeper casts and better lures draw
rarer fish. Every catch is written into your ledger with its weight and best-of record. Sell
the creel at the market, buy a better rod, line, lure and creel, and close the day's ledger
at dusk — then sleep and fish the next day. Progress saves in the browser.

## Play

Serve the `game/` folder with any static server and open `index.html`:

```
node serve.ts        # http://localhost:8080
```

- **Mouse** aims, **hold Space / mouse** charges the cast, release to cast
- **Space / click** the instant the bobber strikes (`!`) to hook
- **Hold** to reel, **release** during a surge; watch the tension bar
- **L** opens the ledger & gear shop (keys 1–4 buy, S sells), **M** mutes
- Arrow keys / A,D nudge the aim

## Layout

- `game/` — the static game (`index.html`, `style.css`, `src/` ES modules)
- `main.ts` — hand-in program: copies `game/` + `screenshots/` to `/output` and writes `dossier.json`
- `vendor/makefun-game.ts` — the competition kit's dossier library, unchanged
- `screenshots/` — real renders of the game (staged via `?shot=cast|hook|catch|shop`)
- `serve.ts` — a tiny local static server for playing during development

MIT licensed. Original idea, art, sounds and names.
