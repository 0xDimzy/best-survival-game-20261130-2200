// A small seeded generator (mulberry32). The same seed lays out the same clearing,
// the same weather and the same staged scenes, which is what makes the screenshots
// repeatable from one run to the next. Nothing here touches the date or Math.random,
// so a seeded world is identical every time it is built.

export function createRandom(seed) {
  let state = seed | 0;
  return function random() {
    state = (state + 0x6d2b79f5) | 0;
    let mixed = Math.imul(state ^ (state >>> 15), 1 | state);
    mixed = (mixed + Math.imul(mixed ^ (mixed >>> 7), 61 | mixed)) ^ mixed;
    return ((mixed ^ (mixed >>> 14)) >>> 0) / 4294967296;
  };
}

/** A value in [min, max) drawn from the stream. */
export function range(random, min, max) {
  return min + random() * (max - min);
}

/** One entry of an array, drawn from the stream. */
export function pick(random, array) {
  return array[Math.floor(random() * array.length)];
}

/** Shuffle an array in place (Fisher–Yates), drawn from the stream. */
export function shuffle(random, array) {
  for (let i = array.length - 1; i > 0; i -= 1) {
    const j = Math.floor(random() * (i + 1));
    const held = array[i];
    array[i] = array[j];
    array[j] = held;
  }
  return array;
}
