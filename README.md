# DRIFTLINE — drift to charge, boost to win

[![make.fun](https://make.fun/badge/best-racing-game-20261202-2000.svg)](https://make.fun/bounty/best-racing-game-20261202-2000)
[![rank](https://make.fun/badge/best-racing-game-20261202-2000/Danzz01/best-racing-game-entry/rank.svg)](https://make.fun/bounty/best-racing-game-20261202-2000)
[![reward](https://make.fun/badge/best-racing-game-20261202-2000/Danzz01/best-racing-game-entry/reward.svg)](https://make.fun/bounty/best-racing-game-20261202-2000)

A top-down arcade racer for the make.fun bounty [Make the best racing game](https://make.fun/bounty/best-racing-game-20261202-2000).

**The twist:** boost is earned, not given. The only way to fill the boost meter is to drift through corners — hold SHIFT through a turn, watch the meter charge, then fire it on the straight with SPACE. No pickups, no button-mashing.

3 laps, 4 cars, rubber-band rivals that stay close all race, a countdown start, lap times and a finish screen. Play it with keyboard and mouse, from static files, no network.

## How to play

- **↑ / W** accelerate · **↓ / S** brake / reverse · **← → / A D** steer
- **SHIFT** drift (charges boost) · **SPACE** fire boost · **P** pause · **R** restart
- Mouse: click to start, click BOOST to fire it, click to race again.

## Run it

```bash
node serve.ts   # then open http://localhost:8080
```

## Hand it in

```bash
mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts
```

`main.ts` copies `game/` and `screenshots/` to the output directory and writes `dossier.json` with the vendored make.fun library.
