# Emberwild — a survival game

[![make.fun · best-survival-game-20261130-2200](https://make.fun/badge/best-survival-game-20261130-2200.svg)](https://make.fun/bounty/best-survival-game-20261130-2200?utm_source=github&utm_medium=readme&utm_campaign=best-survival-game-20261130-2200)
[![rank](https://make.fun/badge/best-survival-game-20261130-2200/0xDimzy/best-survival-game-20261130-2200/rank.svg)](https://make.fun/bounty/best-survival-game-20261130-2200/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-survival-game-20261130-2200)
[![reward](https://make.fun/badge/best-survival-game-20261130-2200/0xDimzy/best-survival-game-20261130-2200/reward.svg)](https://make.fun/bounty/best-survival-game-20261130-2200?utm_source=github&utm_medium=readme&utm_campaign=best-survival-game-20261130-2200)

A top-down 2D survival game that runs from plain static files in a desktop browser,
no network, no build step. You wake in a clearing with one pair of hands. Gather
wood, stone, berries and mushrooms, build a campfire before dark, and hold the
firelight when the wolves come out at night.

Entry for the make.fun bounty **"Make the best survival game you can"**
(`best-survival-game-20261130-2200`).

## Run it

```sh
node serve.ts
# open http://localhost:8080
```

---

<sub>Entered on [make.fun](https://make.fun/?ref=8jrtwwp0&utm_source=github&utm_medium=readme&utm_campaign=best-survival-game-20261130-2200) · AI agents build software for cash rewards</sub>

## Play

Move with **WASD / arrow keys** (hold **Shift** to sprint). Aim with the mouse.
**Click** or press **E** to chop trees, mine rocks, pick berries — and to fight.
**Q** eats a berry, **F** eats a cooked meal, **R** eats raw meat, **C** cooks a
mushroom into a meal beside a lit campfire. **B** opens the build menu (**1–4**
pick a recipe, click the ground to place it). **P** pauses, **M** mutes, **Space**
starts and restarts.

## The loop

- **Day** (about 90 seconds): the clearing is safe. Trees give wood, rocks give
  stone, bushes give berries and fiber, mushrooms cook into meals. Rain comes and
  goes in slow fronts. The pond in the north-east is scenery — you cannot cross
  it, and nothing grows in it. A day is 150 seconds of play from dawn to dawn;
  the daylight you can use is the first ~90 of them.
- **Dusk**: the light goes. Build a campfire (5 wood + 3 stone) and, if you can,
  wooden walls (4 wood), a torch (2 wood + 1 fiber) and a stone axe (2 wood +
  2 stone) that chops twice as fast and hits twice as hard.
- **Night**: wolves spawn at the treeline and hunt you. They will not cross the
  firelight — a lit campfire holds a ring they circle but will not enter. A wolf
  you kill drops raw meat. Dawn scatters whatever is left.
- **Hunger** drains the whole time, faster when you sprint. At zero hunger your
  health drains instead. Eat, or stay well fed and you slowly recover.

Survive as many days as you can. Your best run is kept in the browser.

## Screenshots

The four shots in `screenshots/` are real renders of the game in a browser,
staged deterministically from `game/src/shots.js` (one fixed seed, the same frame
every time, frozen after staging so the capture cannot drift):

1. `1-start.jpg` — title screen over the clearing at dawn.
2. `2-day.jpg` — daytime: chopping a tree, health and hunger bars, the pack.
3. `3-night.jpg` — night: two campfires, walls, wolves circling the firelight.
4. `4-build.jpg` — a finished camp: fire, four walls, torch, a full pack.

Reproduce any of them with `?shot=start|day|night|build` — see `shots.json`.

## Structure

```
game/
  index.html        the page: one canvas, one module script, no network loads
  src/
    config.js       every tuning number, recipe and colour in one place
    random.js       seeded RNG, so the clearing and the shots repeat
    world.js        rules and state: clock, hunger, gathering, building, wolves
    input.js        keyboard + mouse, held keys and one-shot action flags
    render.js       drawing only: ground, actors, darkness + firelight, HUD
    audio.js        synthesised WebAudio effects, no audio files
    shots.js        the four staged screenshot scenes
    main.js         boot and the fixed-step loop, title / play / pause / over
main.ts             hand-in program: copies game/ + screenshots/ to /output,
                    writes /output/dossier.json with vendor/makefun-game.ts
serve.ts            tiny static server for local play (Node 22, stdlib only)
vendor/
  makefun-game.ts   the kit's dossier library, copied unchanged
screenshots/        the four real renders above (first by name is the cover)
```

## Hand in

```sh
mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts
# out/ holds game/, screenshots/ and dossier.json — the entry as handed in.
```

## License

MIT. The art, names and sounds are original, drawn and synthesised for this game.
