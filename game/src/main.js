// Emberwild's loop and screens. This is the only file that knows about the page: it
// wires the canvas, the input and the audio into the world, runs the fixed-step
// simulation, and draws each frame. Screens: title, playing, build menu, paused,
// game over. A `?shot=` query stages one of the four stills instead of the title,
// and sets window.__shotReady once two frames have been drawn.

import { BEST_KEY, FIELD, RECIPES, STEP } from './config.js';
import { createRandom } from './random.js';
import {
  ACTION_BUILD_MENU, ACTION_CONFIRM, ACTION_COOK, ACTION_EAT_BERRY,
  ACTION_EAT_MEAL, ACTION_EAT_MEAT, ACTION_PAUSE, ACTION_RECIPE_1,
  ACTION_RECIPE_2, ACTION_RECIPE_3, ACTION_RECIPE_4, ACTION_SWING,
  createInput,
} from './input.js';
import { createAudio } from './audio.js';
import {
  EVENT_CRAFT, EVENT_DAY, EVENT_EAT, EVENT_GATHER, EVENT_HIT, EVENT_OVER,
  EVENT_WOLF_DOWN, createWorld,
} from './world.js';
import { createRenderer } from './render.js';
import { stageShot } from './shots.js';

const canvas = document.getElementById('game');
const random = createRandom(20261130);
const world = createWorld(random);
const input = createInput(canvas);
const audio = createAudio();
const renderer = createRenderer(canvas);

const shotName = new URLSearchParams(location.search).get('shot');
let mode = 'title';
let framesDrawn = 0;
let nightWas = false;
// In shot mode the staged frame is frozen: it is painted, never played on, so the
// screenshot is the same no matter how long the capture takes to arrive.
let shotFrozen = false;

if (shotName) {
  const scene = stageShot(world, shotName);
  mode = scene.screen;
  localStorage.setItem(BEST_KEY, String(scene.best));
  shotFrozen = true;
}

const ui = {
  mode: 'title',
  darkness: 0,
  gather: null,
  wolfNear: false,
  canCook: false,
  camX: 0,
  camY: 0,
};

/** Start a fresh run from the title or the game-over screen. */
function startRun() {
  world.reset();
  mode = 'playing';
  nightWas = false;
  audio.unlock();
}

function endRun() {
  mode = 'over';
  const best = Number(localStorage.getItem(BEST_KEY) || 0);
  if (world.state.day > best) localStorage.setItem(BEST_KEY, String(world.state.day));
  audio.over();
}

/** The recipe under key 1–4, or null. */
function recipeFor(actions) {
  if (actions & ACTION_RECIPE_1) return RECIPES[0];
  if (actions & ACTION_RECIPE_2) return RECIPES[1];
  if (actions & ACTION_RECIPE_3) return RECIPES[2];
  if (actions & ACTION_RECIPE_4) return RECIPES[3];
  return null;
}

/** One frame's worth of key presses, routed by which screen is showing. */
function handleActions(actions) {
  const s = world.state;
  if (actions & ACTION_PAUSE) {
    if (mode === 'build') mode = 'playing';
    else if (s.buildMode) s.buildMode = null;
    else if (mode === 'playing') mode = 'paused';
    else if (mode === 'paused') mode = 'playing';
    return;
  }
  if (mode === 'title') {
    if (actions & ACTION_CONFIRM) startRun();
    return;
  }
  if (mode === 'over') {
    if (actions & ACTION_CONFIRM) startRun();
    return;
  }
  if (mode === 'paused') {
    if (actions & ACTION_EAT_MEAT) startRun(); // R restarts from pause
    return;
  }
  // Playing (or the build menu open).
  if (actions & ACTION_BUILD_MENU) {
    if (mode === 'build') mode = 'playing';
    else if (s.buildMode) s.buildMode = null;
    else mode = 'build';
    return;
  }
  const recipe = recipeFor(actions);
  if (recipe) {
    if (mode === 'build') {
      if (world.canAfford(recipe)) {
        s.buildMode = recipe.id;
        mode = 'playing';
        if (recipe.id === 'axe' || recipe.id === 'torch') {
          world.placeBuild();
          s.buildMode = null;
        }
      } else {
        world.addToast(`Not enough for a ${recipe.name}.`);
      }
    } else if (s.buildMode === recipe.id) {
      world.placeBuild();
    } else {
      s.buildMode = recipe.id;
    }
    return;
  }
  if (actions & ACTION_COOK) {
    const ev = world.cook();
    if (ev & EVENT_CRAFT) audio.craft();
    else if (s.inv.mushroom > 0) world.addToast('Stand by a campfire to cook.');
    return;
  }
  if (actions & ACTION_EAT_BERRY) {
    if (world.eat('berry') & EVENT_EAT) audio.eat();
    return;
  }
  if (actions & ACTION_EAT_MEAL) {
    if (world.eat('meal') & EVENT_EAT) audio.eat();
    return;
  }
  if (actions & ACTION_EAT_MEAT) {
    if (world.eat('meat') & EVENT_EAT) audio.eat();
    return;
  }
  if (s.buildMode && (actions & (ACTION_CONFIRM | ACTION_SWING))) {
    if (world.placeBuild() & EVENT_CRAFT) audio.craft();
    return;
  }
  if (actions & ACTION_SWING) world.swing();
}

/** Aim from the mouse, in world units; falls back to the movement direction. */
function aimFrom(move) {
  const mouse = input.mouse();
  if (!mouse) return move.x !== 0 || move.y !== 0 ? { x: move.x, y: move.y } : null;
  const dx = mouse.x - FIELD.width / 2;
  const dy = mouse.y - FIELD.height / 2;
  const len = Math.hypot(dx, dy);
  if (len < 8) return null;
  return { x: dx / len, y: dy / len };
}

/** React to what the simulation reported (sounds, toasts, game over). */
function handleEvents(events) {
  if (events & EVENT_HIT) audio.hurt();
  if (events & EVENT_GATHER) {
    // The swing's target is still the node that was just gathered (it is only
    // replaced by the next swing), so it tells us which sound fits.
    const target = world.state.player.swingTarget;
    if (target && (target.kind === 'tree' || target.kind === 'rock')) audio.chop();
    else audio.pickup();
  }
  if (events & EVENT_WOLF_DOWN) audio.wolfDown();
  if (events & EVENT_CRAFT) audio.craft();
  if (events & EVENT_EAT) audio.eat();
  if (events & EVENT_DAY) audio.dawn();
  if (events & EVENT_OVER) endRun();
  // The night sound, once, when the dark arrives.
  const nightNow = world.isNight();
  if (nightNow && !nightWas) audio.night();
  nightWas = nightNow;
  // A wolf close enough to hear growls.
  const p = world.state.player;
  for (const w of world.state.wolves) {
    if (w.growl <= 0 && Math.hypot(w.x - p.x, w.y - p.y) < 420) {
      w.growl = 3 + Math.random() * 2;
      audio.growl();
      break;
    }
  }
}

let last = performance.now();
let acc = 0;

function frame(now) {
  requestAnimationFrame(frame);
  let dt = (now - last) / 1000;
  last = now;
  if (dt > 0.25) dt = 0.25;
  // Paused means frozen: no time accrues, so resuming does not catch up in a burst.
  if (mode !== 'paused') acc += dt;

  const actions = input.takeActions();
  if (!shotFrozen) handleActions(actions);

  // The title screen shows a living clearing; nothing hunts or starves there.
  // A frozen shot does not step at all — its frame was staged already.
  const harmless = mode === 'title';
  let steps = 0;
  while (acc >= STEP && steps < 5 && mode !== 'paused' && !shotFrozen) {
    const move = mode === 'playing' ? input.move() : { x: 0, y: 0 };
    const aim = mode === 'playing' ? aimFrom(move) : null;
    const events = world.step(STEP, move, input.sprinting(), aim?.x, aim?.y, harmless);
    if (mode === 'playing') handleEvents(events);
    acc -= STEP;
    steps += 1;
  }
  if (steps === 5) acc = 0; // a long hitch must not spiral into catch-up steps

  // Fresh hints for the HUD, and the build ghost under the cursor.
  const s = world.state;
  if (mode === 'playing') {
    ui.gather = world.gatherTarget();
    ui.wolfNear = !!world.wolfTarget();
    ui.canCook = s.inv.mushroom > 0 && s.fires.some((f) => Math.hypot(f.x - s.player.x, f.y - s.player.y) < 130);
    const mouse = input.mouse();
    if (mouse && s.buildMode) world.updateGhost(mouse.x + ui.camX, mouse.y + ui.camY);
  } else {
    ui.gather = null;
    ui.wolfNear = false;
    ui.canCook = false;
  }
  ui.mode = mode;
  ui.darkness = world.darkness();

  renderer.draw(s, ui);
  framesDrawn += 1;
  if (shotName && framesDrawn >= 2) window.__shotReady = true;
}

window.addEventListener('keydown', (event) => {
  if (event.code === 'KeyM' && !event.repeat) {
    const muted = audio.toggleMute();
    world.addToast(muted ? 'Sound off (M to turn back on)' : 'Sound on');
  }
});
window.addEventListener('resize', () => renderer.resize());
document.addEventListener('visibilitychange', () => {
  if (document.hidden && mode === 'playing') mode = 'paused';
});

requestAnimationFrame(frame);
