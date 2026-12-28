# Pebble & Hammer

![License: MIT](https://img.shields.io/badge/license-MIT-blue.svg)
![No build step](https://img.shields.io/badge/build-none%20(static%20files)-green.svg)
![make.fun bounty](https://img.shields.io/badge/make.fun-best--curling--game-orange.svg)

**6 ends, 16 stones an end, sweeping bends the line — out-plan the Northlight AI skip for the hammer.**

A complete curling match in the browser: you skip the Emberjacks against an AI
skip that plans every shot by simulating draws, guards, freezes, take-outs and
peels through the same physics you face. Aim with the mouse, set weight and
handle turn, release, then sweep your own stone home — sweeping makes it run
farther and straighter, lifting off lets it curl.

Entry for the make.fun bounty: https://make.fun/c/best-curling-game-20261228-2125

## The match

- 4, 6 or 8 ends, 8 stones per team per end, alternating deliveries
- Hammer (last stone) passes to the team that didn't score; blank an end to keep it
- Only the team closest to the button scores, one per stone beating the opponent's best
- Free-guard zone protected for the first four stones; hog-line burns; extra end on a tie
- Three AI skips (Club / Pro / Legend) with shrinking execution error

## Controls

| Input | Action |
|---|---|
| Mouse | Aim (the dotted line is your stone's curling path) |
| Wheel / ↑ / ↓ | Weight — guard ≈47, draw ≈52, take-out ≈84 |
| Q / E | Handle turn: in-turn, straight, out-turn |
| SPACE | Release, then hold to sweep |
| H / P / M / R | Help, pause, mute, new match |

## Run it

Static files, no build step, no network: serve `game/` with any static HTTP
server and open `index.html`. `node main.ts` (with `MAKEFUN_OUTPUT_DIR` set
outside the grader) copies `game/` and `screenshots/` to the output directory
and writes the judge dossier.

## Source layout

- `game/js/physics-stone-motion.js` — friction, curl from rotation, collisions
- `game/js/sweeping-brush.js` — brush effect and the polished trail on the ice
- `game/js/ai-skip-planner.js` — candidate shots, house grading, AI sweeping
- `game/js/match-scoring-ends.js` — ends, hammer, counting, free-guard zone
- `game/js/render-ice-sheet.js` — pebbled sheet, house, scoreboard, shot deck
- `game/js/input-aim-weight.js` — mouse/keyboard delivery controls, shot calls
- `game/js/audio-ice-sounds.js` — synthesised granite rumble, clacks, brush hiss
- `game/js/main-match-loop.js` — match flow and staged screenshot states

MIT licensed. All names, art and sounds are original.
