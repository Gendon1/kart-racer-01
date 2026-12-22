# Turbo Tiki Kart 🏝️🏁

[![make.fun bounty](https://make.fun/badge/best-kart-racer-game-20261222-1600.svg)](https://make.fun/bounty/best-kart-racer-game-20261222-1600)
[![rank](https://make.fun/badge/best-kart-racer-game-20261222-1600/Gendon1/kart-racer-01/rank.svg)](https://make.fun/bounty/best-kart-racer-game-20261222-1600)
[![reward](https://make.fun/badge/best-kart-racer-game-20261222-1600/Gendon1/kart-racer-01/reward.svg)](https://make.fun/bounty/best-kart-racer-game-20261222-1600)

Bounty page: https://make.fun/bounty/best-kart-racer-game-20261222-1600

A vivid 2D top-down kart racer. Eight karts on the start grid, three laps,
item boxes, drift boosts and coconut chaos — first across the finish line wins.

## How to play

Open `game/index.html` in a desktop browser (works fully offline).

- **Pick a track** — Lagoon Loop (palm beach), Jungle Twist (rainforest
  S-curves) or Neon Bay City (night straights) — with `1`/`2`/`3` or a click,
  then **ENTER** to race.
- **WASD / arrow keys** drive, **SHIFT** + steer to drift (release for a boost),
  **SPACE** uses your item, **P** pauses, **R** restarts, **M** menu, **N** mute.
- Grab **? boxes** for a rocket boost, a droppable coconut, a shield bubble or
  a coin magnet. Coins slow nobody down, but every 10 coins fires a boost.
- Grass and sand are slow — stay on the road, watch the minimap, and climb
  from 8th on the grid to the podium.

## What's inside

- Spline tracks with kerbs, start gantry, live positions, lap counter,
  speedometer, minimap and standings tower.
- Seven AI rivals on the racing line with individual skill and gentle
  rubber-banding, kart-to-kart bumps, off-track slowdown, spin-outs.
- Procedural canvas art (palms, tiki totems, neon blocks) and a WebAudio
  synth engine/pickup/fanfare soundtrack — no assets, no network.
- Best finish times saved per track in `localStorage`.

## Entry program

`main.ts` (Node 22) copies `game/` and `screenshots/` to the output directory
and writes `dossier.json` via the vendored make.fun library:

```sh
mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts
```

MIT licensed — see `LICENSE`.
