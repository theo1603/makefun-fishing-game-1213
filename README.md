# makefun-fishing-game-1213
[![make.fun · best-fishing-game-20261213-1200](https://make.fun/badge/best-fishing-game-20261213-1200.svg)](https://make.fun/bounty/best-fishing-game-20261213-1200?utm_source=github&utm_medium=readme&utm_campaign=best-fishing-game-20261213-1200)
[![rank](https://make.fun/badge/best-fishing-game-20261213-1200/theo1603/makefun-fishing-game-1213/rank.svg)](https://make.fun/bounty/best-fishing-game-20261213-1200/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-fishing-game-20261213-1200)
[![reward](https://make.fun/badge/best-fishing-game-20261213-1200/theo1603/makefun-fishing-game-1213/reward.svg)](https://make.fun/bounty/best-fishing-game-20261213-1200?utm_source=github&utm_medium=readme&utm_campaign=best-fishing-game-20261213-1200)

# Dawncatch — Emberfall Lake

A complete little fishing game that runs offline in a desktop browser. You fish one
small lake from a wooden dock, dawn to dusk: aim your cast with the mouse, charge the
power, watch the bobber, strike the instant it plunges, then fight the fish in on a
singing line — hold to reel, ease off when it surges, keep the tension in the green,
or the line snaps and the fish is gone.

Every catch is weighed, sold at the dock, and written into the catch log, so you
always know what the day was worth. The dockmaster deals three quests each morning,
and the dockside shop sells better rods, bait, line and charms. The sky, the light
on the water and the lantern on the dock all change as the day runs 06:00–20:00.
Twelve original species live in Emberfall Lake — from Pebble Minnows and Ember Koi
to the glowing Old Lanternfish, plus the occasional soggy boot. All art is drawn with
canvas paths and all sound (lake ambience, birdsong, splashes, reel clicks, catch
jingles) is synthesised with WebAudio: no images, no audio files, no network requests.

## Run it

```sh
node serve.ts        # then open http://localhost:8080
```

Or simply open `game/index.html` in a desktop browser — it is static files with no
build step and no dependencies. `node main.ts` (with `MAKEFUN_OUTPUT_DIR` set outside
the grader) copies `game/` and `screenshots/` to the output directory and writes the
make.fun `dossier.json`.

## Controls

- **Mouse** — aim the cast; hold to charge power, release in the golden zone
- **Click / Space** — strike when the bobber plunges; hold to reel, release to ease tension
- **WASD / arrow keys** — move the aim marker
- **B** shop · **L** catch log · **H** help · **P** pause · **M** mute · **Esc** close panels
- **1–4** buy tackle while the shop is open · **Enter** start / continue

## Features

- Cast aiming with a power meter and depth zones (shallows, mid-water, the deep) —
  where you land decides what might bite
- Nibble fake-outs, a timed strike window, and a tension-meter reel fight with
  telegraphed surges, line snaps and slack-line escapes
- 12 species with rarity tiers, weights, per-kilo prices and a collection log
- Catch log and shop that both show the day's tally: fish count, kilos, coins earned
- Three rotating daily quests with coin rewards
- Four upgrade lines (rod, bait, line, charm) with three tiers each
- A full day cycle: dawn mist, noon glitter, golden hour and dusk, with the sun
  crossing the sky and its reflection shimmering on the water
- Fish shadows cruising under the surface, jumping fish, ripples, splashes,
  dragonfly-hour reeds, lily pads and a lantern that lights at the ends of the day
- Fully synthesised sound: water, birdsong, casts, plops, bites, reel ticks, coins
- Deterministic screenshot scenes via `?shot=reel|catch|shop|title&seed=1`
  (see `shots.json`)

## Layout

- `game/index.html` — the page; loads `game/src/main.js`
- `game/src/main.js` — game state, fishing mechanics, HUD, shop/log/help overlays
- `game/src/art.js` — all canvas art: sky, lake, dock, angler, fish
- `game/src/data.js` — species, tackle shop, quests, sky keyframes
- `game/src/audio.js` — WebAudio synthesis, no audio files
- `main.ts` / `serve.ts` / `vendor/makefun-game.ts` — make.fun entry plumbing
- `screenshots/` — real renders of the game (reel fight, catch, shop + log, title)

MIT licensed; see `LICENSE`.
