// Emberwild — every number the game runs on, in one file.
// The clearing is a fixed 2560x1920 field; the screen shows a 1280x720 window of
// it that follows the player. Nothing in the rules below knows about the screen,
// so the game plays the same at any window size.

/** The window the player sees, in logical pixels. */
export const FIELD = { width: 1280, height: 720 };
/** The whole clearing, in world pixels. */
export const WORLD = { width: 2560, height: 1920 };

/** The pond up in the north-east: an ellipse no one walks on and nothing grows in. */
export const POND = { x: 1980, y: 420, rx: 260, ry: 150 };

/** One simulation step, in seconds — the world ticks 60 times a second. */
export const STEP = 1 / 60;

/** A full day, dawn to dawn, in seconds of play. */
export const DAY_LENGTH = 150;
/** Where in the day the dark begins (as a fraction of the day). */
export const NIGHT_START = 0.62;
/** Where in the day the dark ends (as a fraction of the day). */
export const NIGHT_END = 0.96;

export const PLAYER = {
  radius: 16,
  walkSpeed: 178,
  sprintSpeed: 248,
  /** How long a swing lasts; the blow itself lands halfway through. */
  swingTime: 0.34,
  swingReach: 78,
  swingArc: 1.9,
  gatherReach: 96,
  handDamage: 25,
  axeDamage: 40,
  biteCooldown: 1.0,
};

export const VITALS = {
  maxHp: 100,
  maxHunger: 100,
  /** Hunger lost each second while walking; sprinting burns more. */
  hungerDrain: 0.62,
  hungerDrainSprint: 1.05,
  /** Health lost each second once hunger has hit zero. */
  starveDps: 2.5,
  /** Health regained each second while well fed and unhurt for a while. */
  regenPerSecond: 1.2,
  regenHungerAbove: 55,
  regenDelayAfterHit: 6,
  berryHunger: 22,
  meatHunger: 10,
  mealHunger: 48,
  mealHeal: 12,
};

export const WOLF = {
  radius: 15,
  hp: 50,
  speed: 132,
  speedPerDay: 6,
  maxSpeed: 168,
  biteDamage: 8,
  biteCooldown: 1.1,
  /** How near a lit campfire a wolf will come before it backs away. */
  fireRepelRadius: 215,
  /** No more wolves spawn once this many are alive at once. */
  maxAlive: 7,
};

/** How many of each resource the clearing starts with. */
export const NODES = {
  trees: 64,
  rocks: 26,
  bushes: 24,
  mushrooms: 18,
  grassTufts: 150,
  flowers: 46,
  /** Swings to drop a tree or crack a rock bare-handed; the stone axe halves this. */
  treeHits: 3,
  rockHits: 3,
  woodPerTree: 3,
  stonePerRock: 3,
  berriesPerBush: 2,
  fiberPerBush: 1,
};

/** What each build costs, and the note the build menu shows for it. */
export const RECIPES = [
  {
    id: 'campfire',
    key: '1',
    name: 'Campfire',
    cost: { wood: 5, stone: 3 },
    hint: 'Light and warmth. Wolves keep their distance. Cook meals beside it (C).',
  },
  {
    id: 'wall',
    key: '2',
    name: 'Wooden wall',
    cost: { wood: 4 },
    hint: 'Solid ground cover. Wolves cannot walk through it.',
  },
  {
    id: 'torch',
    key: '3',
    name: 'Torch',
    cost: { wood: 2, fiber: 1 },
    hint: 'Light that travels with you. Lets you see — and gather — after dark.',
  },
  {
    id: 'axe',
    key: '4',
    name: 'Stone axe',
    cost: { wood: 2, stone: 2 },
    hint: 'Chops and mines twice as fast, and hits wolves twice as hard.',
  },
];

/** The order the HUD bar shows the pack in. */
export const INV_SLOTS = ['wood', 'stone', 'fiber', 'berry', 'mushroom', 'meat', 'meal'];

export const ITEM_NAMES = {
  wood: 'Wood',
  stone: 'Stone',
  fiber: 'Fiber',
  berry: 'Berry',
  mushroom: 'Mushroom',
  meat: 'Raw meat',
  meal: 'Cooked meal',
};

export const PALETTE = {
  backdrop: '#0d1420',
  grassLight: '#5d8a4a',
  grassDark: '#4c7a3e',
  grassDry: '#7d9a52',
  dirt: '#8a6b48',
  water: '#3f7fa8',
  waterDeep: '#2f6488',
  treeTrunk: '#6b4a2f',
  treeLeaf: '#2f6b2e',
  treeLeafDark: '#255423',
  treeLeafLight: '#3f8540',
  rock: '#8d9299',
  rockDark: '#6e737a',
  bush: '#3d7a35',
  berry: '#d94f6a',
  mushroomCap: '#c94f43',
  wall: '#8a6b42',
  wallDark: '#6f5636',
  fireCore: '#ffd166',
  fireMid: '#f4842b',
  fireOuter: '#e2483a',
  playerCloak: '#c98f2e',
  playerHood: '#8a5f1d',
  playerSkin: '#e8b98a',
  wolf: '#4a4a55',
  wolfDark: '#33333d',
  wolfEye: '#ffb02e',
  text: '#f2ead8',
  muted: '#b8ac93',
  panel: '#1d2733',
  panelEdge: '#3a4a5c',
  hp: '#e2483a',
  hpBack: '#3a1d1d',
  hunger: '#f2a93b',
  hungerBack: '#3a2c14',
  night: '#0a1026',
  toast: '#ffe9a8',
};

export const FONT = 'system-ui, -apple-system, "Segoe UI", sans-serif';

/** Local storage key for the best run (days survived), this browser only. */
export const BEST_KEY = 'emberwild.best-days';
