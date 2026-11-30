# Emberwild — dossier

This file is the maker's notes on the entry. The dossier the judge reads is
`dossier.json`, written by `main.ts` from `game/` and `screenshots/` with
`vendor/makefun-game.ts` — run `mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts`
to rebuild it.

## What the game is

Emberwild is a top-down 2D survival game in a single clearing, 2560×1920, seen
through a camera that follows the player. One day lasts 150 seconds of play:
a long safe day, a short dusk, a night of wolves, then dawn. The whole game is
eight small modules under `game/src/`, each with one job, plus a page that loads
nothing from the network — no library is vendored at all; every shape, sound and
system is written for this game. The world is laid out from one fixed seed, so
the same clearing, the same weather and the same staged stills come out
identical on every run.

## The survival loop, and why each piece exists

- **Gathering answers hunger and building.** Trees (wood), rocks (stone),
  bushes (berries + fiber) and mushrooms are all one swing away, and every swing
  costs time the day does not give back. That is the first choice: chop for the
  fire, or eat what you find.
- **Building answers the night.** A campfire is the only thing wolves will not
  cross — its light is a ring the AI steers around, so placement matters and a
  second fire widens the safe ground. Walls are solid and block their path.
  A torch moves the light with you, and a stone axe doubles your gather and
  fight speed. Every recipe spends the same wood and stone you need for the
  next fire, so building is a trade, not a checklist.
- **Eating answers the clock.** Hunger drains always, faster while sprinting;
  at zero it eats your health. Berries are quick and weak, raw meat is barely
  food, and a mushroom cooked at the fire is a real meal that also heals.
  Cooking forces you to stand still by the fire — the safest place, and the
  place the night wants you.
- **Wolves answer greed.** They spawn through the night, faster and more of
  them each day, and they chase. Kill one and it drops meat, so the threat is
  also a food source for a player willing to fight in the dark.
- **Weather answers the mood, not the rules.** Rain fronts drift through on
  their own clock, dimming the clearing and streaking the screen; the pond in
  the north-east is ground you cannot cross, so the map has a shape to learn.

## What the screenshots show

1. **1-start.jpg** — the title over the clearing at dawn: the premise in one
   panel, with the controls and the best run.
2. **2-day.jpg** — daytime play: the player mid-swing at a tree, health and
   hunger bars, the day dial, the pack with gathered wood, fiber and berries.
3. **3-night.jpg** — night: two lit campfires, wooden walls, the player with a
   torch inside the light, and three wolves circling just outside it, eyes
   glowing. The darkness layer and the firelight are the game's central
   mechanic, shown working.
4. **4-build.jpg** — a finished camp in daylight: fire, four walls, torch,
   a full pack of every resource.

## How the shots were taken

Each shot is a real render of the game's own code in desktop Chrome, staged by
`game/src/shots.js` behind `?shot=<name>`: the day and night scenes play the
real rules forward from a fresh world (the day scene's autopilot walks to
trees and bushes and swings until they fall; the night scene stages a camp and
lets the wolves close in for fourteen real seconds). Once staged the frame is
frozen — it is painted, not played on — so the capture is the same no matter
how long it takes to arrive. The same seed gives the same frame every time;
`shots.json` records the four queries. Nothing in any shot is edited,
composited or borrowed.

## Verification (local, 2026-12-01)

- `node --check` passes on all eight `game/src/*.js` files; `main.ts` runs on
  Node 24 (type-stripping) and writes `out/dossier.json` with exit 0, twice
  byte-identical.
- Served offline with `node serve.ts`; the game returns HTTP 200 and plays.
- A scripted playtest in headless Chrome (title → Space → walk → swing → eat
  → build menu → pause → resume → mute) ran with zero exceptions, and the only
  network requests were the page and its eight local modules — nothing leaves
  the machine.
- Each staged shot re-captured on reload is byte-identical, so the stills are
  deterministic from the fixed seed.
- Caps: `game/` is 9 files, 77,757 bytes (limit 993 files / 48 MiB); `index.html`
  is 1,472 bytes (limit 1 MiB); four screenshots, 1280×720, 40,097–46,902 bytes
  each (limit 4 files / 256 KiB each). `dossier.json` is 309,745 bytes; its
  text is 78,419 bytes (cap 163,840), with every source in whole.

## Originality

Everything here is original: the name Emberwild, the clearing, the cloaked
gatherer, the wolves, the flat-shaded art drawn in canvas code, and the
synthesised WebAudio effects. No existing game's names, characters, art, music
or levels are used.
