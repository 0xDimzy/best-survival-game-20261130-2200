// Emberwild's rules and state, with no drawing and no browser in it: the player, the
// clearing's resource nodes, the day and night clock, hunger and health, crafting and
// building, and the wolves that hunt after dark. step() moves the world one fixed step
// and hands back what happened as bit flags, so the caller can react (sounds, toasts)
// without the world knowing about screens or sound. After createWorld returns, the
// only allocations are the short-lived particle, float and toast entries it recycles.

import {
  DAY_LENGTH, INV_SLOTS, NIGHT_END, NIGHT_START, NODES, PLAYER, POND,
  RECIPES, VITALS, WOLF, WORLD,
} from './config.js';
import { pick, range } from './random.js';

// What step() reports, as bit flags.
export const EVENT_HIT = 1;        // the player took a bite
export const EVENT_GATHER = 2;     // a resource was gathered
export const EVENT_WOLF_DOWN = 4;  // a wolf was killed
export const EVENT_OVER = 8;       // the player died
export const EVENT_CRAFT = 16;     // something was built or cooked
export const EVENT_EAT = 32;       // the player ate
export const EVENT_DAY = 64;       // a new day dawned

const TAU = Math.PI * 2;

function distance(ax, ay, bx, by) {
  return Math.hypot(ax - bx, ay - by);
}

/** True when the point lies inside the pond (nothing walks there, nothing grows there). */
function insidePond(x, y) {
  const dx = (x - POND.x) / POND.rx;
  const dy = (y - POND.y) / POND.ry;
  return dx * dx + dy * dy < 1;
}

export function createWorld(random) {
  const player = {
    x: WORLD.width / 2, y: WORLD.height / 2 + 120,
    vx: 0, vy: 0, face: -Math.PI / 2, aimX: 0, aimY: -1,
    hp: VITALS.maxHp, hunger: VITALS.maxHunger,
    swing: 0, swingHitDone: false, swingTarget: null,
    biteCooldown: 0, sinceHit: 99, sprinting: false,
    hasAxe: false, hasTorch: false, dead: false,
  };
  const inv = { wood: 0, stone: 0, fiber: 0, berry: 0, mushroom: 0, meat: 0, meal: 0 };

  const trees = [];
  const rocks = [];
  const bushes = [];
  const mushrooms = [];
  const grass = [];
  const flowers = [];
  const walls = [];
  const fires = [];
  const wolves = [];
  const particles = [];
  const floats = [];
  const toasts = [];

  // Pre-built pools, so the running game never allocates for effects.
  for (let i = 0; i < 40; i += 1) particles.push({ active: false, x: 0, y: 0, vx: 0, vy: 0, life: 0, max: 1, size: 2, color: '#fff' });
  for (let i = 0; i < 16; i += 1) floats.push({ active: false, x: 0, y: 0, life: 0, text: '', color: '#fff' });
  for (let i = 0; i < 6; i += 1) toasts.push({ active: false, text: '', life: 0 });

  /** Scatter `count` points across the clearing, clear of the pond and the player. */
  function scatterNodes(count, edge) {
    const out = [];
    let tries = 0;
    while (out.length < count && tries < count * 40) {
      tries += 1;
      const x = range(random, edge, WORLD.width - edge);
      const y = range(random, edge, WORLD.height - edge);
      if (insidePond(x, y)) continue;
      if (distance(x, y, player.x, player.y) < 180) continue;
      out.push({ x, y });
    }
    return out;
  }

  for (const p of scatterNodes(NODES.trees, 60)) trees.push({ ...p, hits: NODES.treeHits, maxHits: NODES.treeHits, sway: random() * TAU, size: range(random, 0.85, 1.25) });
  for (const p of scatterNodes(NODES.rocks, 60)) rocks.push({ ...p, hits: NODES.rockHits, maxHits: NODES.rockHits, size: range(random, 0.8, 1.3) });
  for (const p of scatterNodes(NODES.bushes, 60)) bushes.push({ ...p, hits: 1, maxHits: 1, size: range(random, 0.9, 1.2) });
  for (const p of scatterNodes(NODES.mushrooms, 60)) mushrooms.push({ ...p, hits: 1, maxHits: 1, size: range(random, 0.8, 1.2) });
  for (const p of scatterNodes(NODES.grassTufts, 30)) grass.push({ ...p, sway: random() * TAU });
  for (const p of scatterNodes(NODES.flowers, 30)) flowers.push({ ...p, color: pick(random, ['#e86a92', '#f2d16b', '#c9a7eb', '#f2f2f2']) });

  const state = {
    player, inv, trees, rocks, bushes, mushrooms, grass, flowers, walls, fires, wolves,
    particles, floats, toasts,
    day: 1, time: 0.12, elapsed: 0, score: 0,
    gathered: 0, built: 0, wolvesSlain: 0,
    weather: 'clear', weatherTimer: 24, rain: 0,
    nightSpawnsLeft: 0, spawnTimer: 0,
    buildMode: null, buildGhost: { x: 0, y: 0, ok: false },
  };

  /** Put a fresh run back to its first morning, keeping the clearing as it was laid out. */
  function reset() {
    player.x = WORLD.width / 2;
    player.y = WORLD.height / 2 + 120;
    player.face = -Math.PI / 2;
    player.aimX = 0;
    player.aimY = -1;
    player.hp = VITALS.maxHp;
    player.hunger = VITALS.maxHunger;
    player.swing = 0;
    player.biteCooldown = 0;
    player.sinceHit = 99;
    player.hasAxe = false;
    player.hasTorch = false;
    player.dead = false;
    for (const k of INV_SLOTS) inv[k] = 0;
    for (const t of trees) t.hits = t.maxHits;
    for (const r of rocks) r.hits = r.maxHits;
    for (const b of bushes) b.hits = b.maxHits;
    for (const m of mushrooms) m.hits = m.maxHits;
    walls.length = 0;
    fires.length = 0;
    wolves.length = 0;
    for (const p of particles) p.active = false;
    for (const f of floats) f.active = false;
    for (const t of toasts) t.active = false;
    state.day = 1;
    state.time = 0.12;
    state.elapsed = 0;
    state.score = 0;
    state.gathered = 0;
    state.built = 0;
    state.wolvesSlain = 0;
    state.weather = 'clear';
    state.weatherTimer = 24;
    state.rain = 0;
    state.nightSpawnsLeft = 0;
    state.spawnTimer = 0;
    state.buildMode = null;
  }

  /** 0 in full daylight, 1 in deep night. Eases in and out of the dark. */
  function darkness() {
    const t = state.time;
    if (t < NIGHT_START) return 0;
    if (t < NIGHT_START + 0.06) return ((t - NIGHT_START) / 0.06) * 0.85;
    if (t < NIGHT_END - 0.06) return 0.85;
    if (t < NIGHT_END) return ((NIGHT_END - t) / 0.06) * 0.85;
    return 0;
  }

  function isNight() {
    return state.time >= NIGHT_START && state.time < NIGHT_END;
  }

  function addFloatText(x, y, text, color) {
    for (const f of floats) {
      if (f.active) continue;
      f.active = true; f.x = x; f.y = y; f.life = 1.1; f.text = text; f.color = color;
      return;
    }
  }

  function addToast(text) {
    for (const t of toasts) {
      if (t.active) continue;
      t.active = true; t.text = text; t.life = 3.2;
      return;
    }
    toasts[0].active = true; toasts[0].text = text; toasts[0].life = 3.2;
  }

  function spawnBurst(x, y, color, count, speed) {
    let made = 0;
    for (const p of particles) {
      if (made >= count) break;
      if (p.active) continue;
      const a = random() * TAU;
      const v = range(random, speed * 0.4, speed);
      p.active = true; p.x = x; p.y = y;
      p.vx = Math.cos(a) * v; p.vy = Math.sin(a) * v - 30;
      p.life = p.max = range(random, 0.35, 0.7);
      p.size = range(random, 2, 4.5); p.color = color;
      made += 1;
    }
  }

  function hitsWall(x, y, r) {
    for (const w of walls) {
      if (Math.abs(x - w.x) < 26 + r && Math.abs(y - w.y) < 26 + r) return true;
    }
    return false;
  }

  function hitsNode(x, y, r) {
    for (const t of trees) if (t.hits > 0 && distance(x, y, t.x, t.y) < 14 + r) return true;
    for (const rk of rocks) if (rk.hits > 0 && distance(x, y, rk.x, rk.y) < 18 * rk.size + r) return true;
    return false;
  }

  /** The nearest node the axe can reach from where the player stands. */
  function gatherTarget() {
    const px = player.x;
    const py = player.y;
    let best = null;
    let bestD = PLAYER.gatherReach;
    const consider = (list, kind) => {
      for (const n of list) {
        if (n.hits <= 0) continue;
        const d = distance(px, py, n.x, n.y);
        if (d < bestD) { bestD = d; best = { kind, node: n }; }
      }
    };
    consider(trees, 'tree');
    consider(rocks, 'rock');
    consider(bushes, 'bush');
    consider(mushrooms, 'mushroom');
    return best;
  }

  /** The nearest wolf inside the swing arc. */
  function wolfTarget() {
    let best = null;
    let bestD = PLAYER.swingReach;
    for (const w of wolves) {
      const d = distance(player.x, player.y, w.x, w.y);
      if (d > bestD) continue;
      const ang = Math.atan2(w.y - player.y, w.x - player.x);
      let diff = Math.abs(ang - player.face);
      if (diff > Math.PI) diff = TAU - diff;
      if (diff > PLAYER.swingArc) continue;
      bestD = d; best = w;
    }
    return best;
  }

  /** Land one swing's worth of gathering on the target node. */
  function applyGatherHit(target) {
    const n = target.node;
    const hits = player.hasAxe ? 2 : 1;
    n.hits -= hits;
    if (target.kind === 'tree') {
      spawnBurst(n.x, n.y - 20, '#8a6b42', 5, 90);
      if (n.hits <= 0) {
        inv.wood += NODES.woodPerTree;
        state.gathered += NODES.woodPerTree;
        addFloatText(n.x, n.y - 40, `+${NODES.woodPerTree} wood`, '#ffd166');
      }
    } else if (target.kind === 'rock') {
      spawnBurst(n.x, n.y - 8, '#b9bec6', 5, 90);
      if (n.hits <= 0) {
        inv.stone += NODES.stonePerRock;
        state.gathered += NODES.stonePerRock;
        addFloatText(n.x, n.y - 30, `+${NODES.stonePerRock} stone`, '#dfe6ee');
      }
    } else if (target.kind === 'bush') {
      spawnBurst(n.x, n.y - 10, '#7cc46a', 6, 80);
      inv.berry += NODES.berriesPerBush;
      inv.fiber += NODES.fiberPerBush;
      state.gathered += NODES.berriesPerBush + NODES.fiberPerBush;
      addFloatText(n.x, n.y - 26, `+${NODES.berriesPerBush} berry  +${NODES.fiberPerBush} fiber`, '#ff8fa3');
    } else if (target.kind === 'mushroom') {
      spawnBurst(n.x, n.y - 6, '#e8a49c', 4, 70);
      inv.mushroom += 1;
      state.gathered += 1;
      addFloatText(n.x, n.y - 22, '+1 mushroom', '#f2b8a0');
    }
    return EVENT_GATHER;
  }

  /** Start a swing; the blow itself lands in step(), halfway through. */
  function swing() {
    if (player.swing > 0 || player.dead) return;
    player.swing = PLAYER.swingTime;
    player.swingHitDone = false;
    player.swingTarget = gatherTarget() ?? wolfTarget();
  }

  function canAfford(recipe) {
    for (const [k, v] of Object.entries(recipe.cost)) if ((inv[k] ?? 0) < v) return false;
    return true;
  }

  function pay(recipe) {
    for (const [k, v] of Object.entries(recipe.cost)) inv[k] -= v;
  }

  /** Put the selected build down at the ghost, if the ground and the purse allow it. */
  function placeBuild() {
    const mode = state.buildMode;
    if (!mode) return 0;
    const recipe = RECIPES.find((r) => r.id === mode);
    if (!recipe || !canAfford(recipe)) return 0;
    const g = state.buildGhost;
    // Only the placed builds need a spot on the ground; the axe and the torch
    // are carried, so they never wait on the ghost.
    if ((mode === 'campfire' || mode === 'wall') && !g.ok) return 0;
    pay(recipe);
    if (mode === 'campfire') fires.push({ x: g.x, y: g.y, flicker: random() * TAU });
    else if (mode === 'wall') walls.push({ x: g.x, y: g.y });
    else if (mode === 'torch') { player.hasTorch = true; inv.torch = 1; }
    else if (mode === 'axe') { player.hasAxe = true; }
    state.built += 1;
    addToast(`${recipe.name} built!`);
    spawnBurst(g.x, g.y, '#ffd166', 10, 120);
    return EVENT_CRAFT;
  }

  /** Move the build ghost to the mouse's world position and judge whether it fits. */
  function updateGhost(wx, wy) {
    const g = state.buildGhost;
    g.x = Math.round(wx / 52) * 52;
    g.y = Math.round(wy / 52) * 52;
    g.ok = state.buildMode !== null && state.buildMode !== 'axe' && state.buildMode !== 'torch'
      && !hitsWall(g.x, g.y, 26) && !hitsNode(g.x, g.y, 26)
      && !insidePond(g.x, g.y) && distance(g.x, g.y, player.x, player.y) < 260
      && distance(g.x, g.y, player.x, player.y) > 40;
    if (state.buildMode === 'axe' || state.buildMode === 'torch') g.ok = true;
  }

  /** Eat one item of the named kind, if the pack holds it. */
  function eat(kind) {
    if (player.dead) return 0;
    if (kind === 'berry' && inv.berry > 0) {
      inv.berry -= 1;
      player.hunger = Math.min(VITALS.maxHunger, player.hunger + VITALS.berryHunger);
      addFloatText(player.x, player.y - 30, '+22 food', '#ff8fa3');
      return EVENT_EAT;
    }
    if (kind === 'meal' && inv.meal > 0) {
      inv.meal -= 1;
      player.hunger = Math.min(VITALS.maxHunger, player.hunger + VITALS.mealHunger);
      player.hp = Math.min(VITALS.maxHp, player.hp + VITALS.mealHeal);
      addFloatText(player.x, player.y - 30, '+48 food  +12 HP', '#ffd166');
      return EVENT_EAT;
    }
    if (kind === 'meat' && inv.meat > 0) {
      inv.meat -= 1;
      player.hunger = Math.min(VITALS.maxHunger, player.hunger + VITALS.meatHunger);
      addFloatText(player.x, player.y - 30, '+10 food', '#e8b98a');
      return EVENT_EAT;
    }
    return 0;
  }

  /** Turn a mushroom into a meal, standing by a lit campfire. */
  function cook() {
    if (player.dead || inv.mushroom <= 0) return 0;
    let near = false;
    for (const f of fires) if (distance(player.x, player.y, f.x, f.y) < 130) near = true;
    if (!near) return 0;
    inv.mushroom -= 1;
    inv.meal += 1;
    addFloatText(player.x, player.y - 30, 'Cooked a meal!', '#ffd166');
    spawnBurst(player.x, player.y - 10, '#ffd166', 8, 90);
    return EVENT_CRAFT;
  }

  /** Bring one wolf in from the treeline, faster on later days. */
  function spawnWolf() {
    if (wolves.length >= WOLF.maxAlive) return;
    const a = random() * TAU;
    const d = range(random, 520, 640);
    const x = Math.min(WORLD.width - 40, Math.max(40, player.x + Math.cos(a) * d));
    const y = Math.min(WORLD.height - 40, Math.max(40, player.y + Math.sin(a) * d));
    const speed = Math.min(WOLF.maxSpeed, WOLF.speed + WOLF.speedPerDay * (state.day - 1));
    wolves.push({ x, y, hp: WOLF.hp, speed, bite: 0, growl: range(random, 0, 3), phase: random() * TAU });
  }

  /** Hurt the player; returns EVENT_HIT, plus EVENT_OVER when the blow kills. */
  function hurtPlayer(amount) {
    if (player.dead) return 0;
    player.hp -= amount;
    player.sinceHit = 0;
    spawnBurst(player.x, player.y, '#e2483a', 8, 110);
    addFloatText(player.x, player.y - 32, `-${amount} HP`, '#ff6b5e');
    if (player.hp <= 0) {
      player.hp = 0;
      player.dead = true;
      return EVENT_HIT | EVENT_OVER;
    }
    return EVENT_HIT;
  }

  /**
   * One fixed step. `move` is the normalised movement vector, `sprint` the sprint
   * key. With `harmless` set (the title screen's backdrop) the clock and the
   * weather still run, but nothing hunts, nothing starves and nothing dies.
   */
  function step(dt, move, sprint, aimX, aimY, harmless) {
    let events = 0;
    state.elapsed += dt;

    // Clock: a new day dawns, and the night counts out its wolves.
    const prevTime = state.time;
    state.time += dt / DAY_LENGTH;
    if (state.time >= 1) {
      state.time -= 1;
      state.day += 1;
      events |= EVENT_DAY;
      addToast(`Day ${state.day} — the clearing stirs again.`);
    }
    if (prevTime < NIGHT_START && state.time >= NIGHT_START) {
      state.nightSpawnsLeft = Math.min(2 + state.day, 6);
      state.spawnTimer = 0.5;
      addToast('Night falls. Something howls in the dark…');
    }
    if (prevTime < NIGHT_END && state.time >= NIGHT_END) {
      for (const w of wolves) w.hp = 0; // dawn scatters whatever is left
      addToast('Dawn breaks. The wolves melt back into the trees.');
    }

    // Weather: rain drifts in and out in slow fronts.
    state.weatherTimer -= dt;
    if (state.weatherTimer <= 0) {
      state.weather = state.weather === 'clear' && random() < 0.45 ? 'rain' : 'clear';
      state.weatherTimer = range(random, 18, 40);
    }
    state.rain = state.weather === 'rain' ? Math.min(1, state.rain + dt * 0.5) : Math.max(0, state.rain - dt * 0.5);

    if (player.dead) return events;

    // Movement, axis by axis so a wall never traps the player on a corner.
    const speed = sprint ? PLAYER.sprintSpeed : PLAYER.walkSpeed;
    const len = Math.hypot(move.x, move.y);
    player.sprinting = sprint && len > 0;
    player.vx = len > 0 ? (move.x / len) * speed : 0;
    player.vy = len > 0 ? (move.y / len) * speed : 0;
    if (len > 0) {
      const nx = player.x + (move.x / len) * speed * dt;
      const ny = player.y + (move.y / len) * speed * dt;
      const cx = Math.min(WORLD.width - 20, Math.max(20, nx));
      const cy = Math.min(WORLD.height - 20, Math.max(20, ny));
      if (!hitsWall(cx, player.y, PLAYER.radius) && !hitsNode(cx, player.y, PLAYER.radius) && !insidePond(cx, player.y)) player.x = cx;
      if (!hitsWall(player.x, cy, PLAYER.radius) && !hitsNode(player.x, cy, PLAYER.radius) && !insidePond(player.x, cy)) player.y = cy;
      player.face = Math.atan2(move.y, move.x);
    }
    if (aimX !== undefined && aimY !== undefined && (aimX !== 0 || aimY !== 0)) {
      player.aimX = aimX;
      player.aimY = aimY;
      player.face = Math.atan2(aimY, aimX);
    }

    // Hunger, starvation and recovery — skipped on the harmless title backdrop.
    if (!harmless) {
      player.hunger -= (player.sprinting ? VITALS.hungerDrainSprint : VITALS.hungerDrain) * dt;
      if (player.hunger <= 0) {
        player.hunger = 0;
        player.hp -= VITALS.starveDps * dt;
        if (player.hp <= 0) {
          player.hp = 0;
          player.dead = true;
          return events | EVENT_OVER;
        }
      } else if (player.hunger > VITALS.regenHungerAbove && player.sinceHit > VITALS.regenDelayAfterHit) {
        player.hp = Math.min(VITALS.maxHp, player.hp + VITALS.regenPerSecond * dt);
      }
    }
    player.sinceHit += dt;
    if (player.biteCooldown > 0) player.biteCooldown -= dt;

    // The swing: the blow lands halfway through the animation.
    if (player.swing > 0) {
      player.swing -= dt;
      if (!player.swingHitDone && player.swing <= PLAYER.swingTime / 2) {
        player.swingHitDone = true;
        const target = player.swingTarget;
        if (target && target.kind) events |= applyGatherHit(target);
        else {
          const wolf = wolfTarget();
          if (wolf) {
            wolf.hp -= player.hasAxe ? PLAYER.axeDamage : PLAYER.handDamage;
            spawnBurst(wolf.x, wolf.y, '#ffd166', 6, 100);
            addFloatText(wolf.x, wolf.y - 24, `-${player.hasAxe ? PLAYER.axeDamage : PLAYER.handDamage}`, '#ffe9a8');
            if (wolf.hp <= 0) {
              wolves.splice(wolves.indexOf(wolf), 1);
              state.wolvesSlain += 1;
              inv.meat += 2;
              addFloatText(wolf.x, wolf.y - 24, '+2 raw meat', '#e8b98a');
              events |= EVENT_WOLF_DOWN;
            }
          }
        }
      }
    }

    // Wolves: they spawn through the night, chase, and keep off the firelight.
    // (Never on the harmless title backdrop — the title shows a calm clearing.)
    if (!harmless) {
      if (isNight()) {
        if (state.nightSpawnsLeft > 0) {
          state.spawnTimer -= dt;
          if (state.spawnTimer <= 0) {
            spawnWolf();
            state.nightSpawnsLeft -= 1;
            state.spawnTimer = range(random, 4, 9);
          }
        }
      }
    }
    for (let i = wolves.length - 1; i >= 0; i -= 1) {
      const w = wolves[i];
      if (w.hp <= 0) { wolves.splice(i, 1); continue; }
      w.growl -= dt;
      if (w.bite > 0) w.bite -= dt;
      const d = distance(w.x, w.y, player.x, player.y);
      // Firelight repels: a wolf inside the ring backs away instead of closing in.
      let tx = player.x;
      let ty = player.y;
      for (const f of fires) {
        if (distance(w.x, w.y, f.x, f.y) < WOLF.fireRepelRadius) {
          const a = Math.atan2(w.y - f.y, w.x - f.x);
          tx = f.x + Math.cos(a) * (WOLF.fireRepelRadius + 30);
          ty = f.y + Math.sin(a) * (WOLF.fireRepelRadius + 30);
          break;
        }
      }
      const dx = tx - w.x;
      const dy = ty - w.y;
      const dl = Math.hypot(dx, dy) || 1;
      const stepLen = w.speed * dt;
      let nx = w.x + (dx / dl) * stepLen;
      let ny = w.y + (dy / dl) * stepLen;
      if (hitsWall(nx, w.y, WOLF.radius)) nx = w.x;
      if (hitsWall(w.x, ny, WOLF.radius)) ny = w.y;
      w.x = Math.min(WORLD.width - 20, Math.max(20, nx));
      w.y = Math.min(WORLD.height - 20, Math.max(20, ny));
      w.phase += dt * 9;
      if (!harmless && d < PLAYER.radius + WOLF.radius + 4 && w.bite <= 0) {
        w.bite = WOLF.biteCooldown;
        events |= hurtPlayer(WOLF.biteDamage);
        if (player.dead) return events;
      }
    }

    // Particles and floating text age out.
    for (const p of particles) {
      if (!p.active) continue;
      p.life -= dt;
      if (p.life <= 0) { p.active = false; continue; }
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.vy += 60 * dt;
    }
    for (const f of floats) {
      if (!f.active) continue;
      f.life -= dt;
      if (f.life <= 0) f.active = false;
      else f.y -= 26 * dt;
    }
    for (const t of toasts) {
      if (!t.active) continue;
      t.life -= dt;
      if (t.life <= 0) t.active = false;
    }

    state.score = (state.day - 1) * 100 + state.gathered * 2 + state.built * 25 + state.wolvesSlain * 30;
    return events;
  }

  reset();
  return {
    state, reset, step, swing, placeBuild, updateGhost, eat, cook,
    darkness, isNight, canAfford, addToast,
    gatherTarget, wolfTarget,
  };
}
