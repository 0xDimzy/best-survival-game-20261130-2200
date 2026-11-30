// The four stills behind ?shot=start|day|night|build. Each one plays the real rules
// forward from a fresh world for a fixed number of steps, steered by a simple
// autopilot (walk to the nearest tree, swing until it falls, then the nearest bush),
// so every frame is what a short real game looks like and the same seed always gives
// the same frame. The night still stages a camp with two fires and wolves closing
// in; the build still stages a finished camp with walls, a fire and a full pack.

import { STEP, WORLD } from './config.js';

const START_SECONDS = 6;
const DAY_SECONDS = 34;
const NIGHT_SECONDS = 14;
const BUILD_SECONDS = 3;

/** Steer toward a point; swing once close enough to reach it. */
function steerTo(state, world, tx, ty) {
  const p = state.player;
  const dx = tx - p.x;
  const dy = ty - p.y;
  const d = Math.hypot(dx, dy);
  if (d < 60) {
    p.face = Math.atan2(dy, dx);
    if (p.swing <= 0) world.swing();
    return { x: 0, y: 0 };
  }
  return { x: dx / d, y: dy / d };
}

/** The nearest standing tree, or null when the clearing is bare. */
function nearestTree(state) {
  let best = null;
  let bestD = Infinity;
  for (const t of state.trees) {
    if (t.hits <= 0) continue;
    const d = Math.hypot(t.x - state.player.x, t.y - state.player.y);
    if (d < bestD) { bestD = d; best = t; }
  }
  return best;
}

function nearestBush(state) {
  let best = null;
  let bestD = Infinity;
  for (const b of state.bushes) {
    if (b.hits <= 0) continue;
    const d = Math.hypot(b.x - state.player.x, b.y - state.player.y);
    if (d < bestD) { bestD = d; best = b; }
  }
  return best;
}

/**
 * Set `world` to the named scene and say which screen to draw over it and which
 * best run to show. Names: start, day, night, build; anything else is start.
 * The frame is frozen after staging — the page paints it, it does not keep playing.
 */
export function stageShot(world, name) {
  const state = world.state;
  world.reset();

  if (name !== 'day' && name !== 'night' && name !== 'build') {
    state.time = 0.2;
    // Harmless: the title's backdrop is a calm clearing — the clock and the weather
    // run, but nothing hunts, nothing starves and nothing dies behind the title.
    for (let i = 0; i < START_SECONDS / STEP; i += 1) {
      world.step(STEP, { x: 0, y: 0 }, false, undefined, undefined, true);
    }
    return { screen: 'title', best: 2 };
  }

  if (name === 'day') {
    state.time = 0.18;
    state.player.x = WORLD.width / 2 - 160;
    state.player.y = WORLD.height / 2 + 60;
    for (let i = 0; i < DAY_SECONDS / STEP; i += 1) {
      const tree = nearestTree(state);
      const bush = nearestBush(state);
      const target = state.inv.wood < 6 && tree ? tree : bush;
      let move = { x: 0, y: 0 };
      if (target) move = steerTo(state, world, target.x, target.y);
      world.step(STEP, move, false);
      if (state.player.dead) break;
    }
    // End posed mid-chop beside a standing tree near the clearing's centre, so the
    // frame reads at a glance: the player, the tree, the axe, the gathered wood in
    // the pack. (The tree is real; only the player's stance is posed.)
    let centreTree = null;
    let centreD = Infinity;
    for (const t of state.trees) {
      if (t.hits <= 0) continue;
      const d = Math.hypot(t.x - WORLD.width / 2, t.y - WORLD.height / 2);
      if (d < centreD) { centreD = d; centreTree = t; }
    }
    if (centreTree && !state.player.dead) {
      const dx = centreTree.x - state.player.x;
      const dy = centreTree.y - state.player.y;
      const d = Math.hypot(dx, dy) || 1;
      state.player.x = centreTree.x - (dx / d) * 52;
      state.player.y = centreTree.y - (dy / d) * 52;
      state.player.face = Math.atan2(dy, dx);
      state.player.swing = 0.2;
      state.player.swingHitDone = true;
    }
    return { screen: 'playing', best: 2 };
  }

  if (name === 'night') {
    state.time = 0.78;
    state.day = 2;
    const p = state.player;
    p.x = WORLD.width / 2;
    p.y = WORLD.height / 2;
    state.fires.push({ x: p.x - 70, y: p.y + 40, flicker: 0.6 });
    state.fires.push({ x: p.x + 90, y: p.y - 60, flicker: 2.1 });
    state.walls.push({ x: p.x - 130, y: p.y - 90 });
    state.walls.push({ x: p.x + 150, y: p.y + 90 });
    state.inv.wood = 9;
    state.inv.stone = 6;
    state.inv.berry = 4;
    state.inv.fiber = 3;
    state.inv.mushroom = 2;
    state.built = 2;
    state.gathered = 24;
    p.hasAxe = true;
    p.hasTorch = true;
    // Wolves already closing in from three sides — near enough to read as a threat,
    // far enough that the firelight holds them off for the staged seconds. They start
    // from three different quarters so the firelight's repel ring settles each of
    // them on its own stretch of the ring, instead of two piling onto one spot
    // (verified: the three end 364px apart at the closest).
    state.wolves.push({ x: p.x - 340, y: p.y - 130, hp: 50, speed: 132, bite: 0, growl: 0, phase: 0 });
    state.wolves.push({ x: p.x + 320, y: p.y + 150, hp: 50, speed: 132, bite: 0, growl: 0, phase: 1.4 });
    state.wolves.push({ x: p.x - 380, y: p.y + 220, hp: 50, speed: 132, bite: 0, growl: 0, phase: 2.8 });
    state.nightSpawnsLeft = 0;
    // The player holds their ground by the firelight while the wolves close in —
    // the fires' repel rings keep them circling just outside the light.
    for (let i = 0; i < NIGHT_SECONDS / STEP; i += 1) {
      world.step(STEP, { x: 0, y: 0 }, false);
      if (state.player.dead) break;
    }
    return { screen: state.player.dead ? 'over' : 'playing', best: 2 };
  }

  // build: a finished camp in daylight, pack full, fire lit.
  state.time = 0.32;
  state.day = 2;
  const p = state.player;
  p.x = WORLD.width / 2;
  p.y = WORLD.height / 2;
  state.fires.push({ x: p.x, y: p.y - 80, flicker: 1.2 });
  state.walls.push({ x: p.x - 110, y: p.y - 110 });
  state.walls.push({ x: p.x + 110, y: p.y - 110 });
  state.walls.push({ x: p.x - 110, y: p.y + 40 });
  state.walls.push({ x: p.x + 110, y: p.y + 40 });
  state.inv.wood = 12;
  state.inv.stone = 8;
  state.inv.fiber = 5;
  state.inv.berry = 6;
  state.inv.mushroom = 3;
  state.inv.meat = 2;
  state.inv.meal = 1;
  state.built = 5;
  state.gathered = 21;
  p.hasAxe = true;
  p.hasTorch = true;
  p.hunger = 82;
  p.hp = 94;
  for (let i = 0; i < BUILD_SECONDS / STEP; i += 1) {
    world.step(STEP, { x: 0, y: 0 }, false);
  }
  return { screen: 'playing', best: 2 };
}
