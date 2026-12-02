// The letter bag and the board deal for Wordweave.
// Two promises the dealer keeps: the board always holds findable words, and the same
// seed always deals the same board. It plants two or three dictionary words on adjacent
// tiles first (a short one and a longer one, so a grand weave is always in reach), then
// fills the rest from a letter-frequency bag weighted like English text.
import { wordsOfLength } from './dictionary.js';

/** How often each letter shows up in English, as weights for the bag. */
export const LETTER_WEIGHTS = {
  a: 82, b: 15, c: 28, d: 43, e: 127, f: 22, g: 20, h: 61, i: 70, j: 2, k: 8,
  l: 40, m: 24, n: 68, o: 75, p: 19, q: 1, r: 60, s: 63, t: 91, u: 28, v: 10,
  w: 24, x: 2, y: 20, z: 1,
};

/** A bag of letters (one entry per weight unit, shuffled at deal time). */
export function buildLetterBag() {
  const bag = [];
  for (const [letter, weight] of Object.entries(LETTER_WEIGHTS)) {
    for (let i = 0; i < weight; i += 1) bag.push(letter);
  }
  return bag;
}

const DIRECTIONS = [
  [-1, -1], [-1, 0], [-1, 1],
  [0, -1], [0, 1],
  [1, -1], [1, 0], [1, 1],
];

/** All 8 neighbours of a cell, inside a `size` x `size` board. */
export function neighbours(index, size) {
  const row = Math.floor(index / size);
  const col = index % size;
  const out = [];
  for (const [dr, dc] of DIRECTIONS) {
    const r = row + dr;
    const c = col + dc;
    if (r >= 0 && r < size && c >= 0 && c < size) out.push(r * size + c);
  }
  return out;
}

/**
 * A random self-avoiding walk of `length` cells on a `size` x `size` board, or null
 * when the walk gets stuck. Used to lay a planted word down so its letters sit on
 * adjacent tiles, spelling the word along the path.
 */
export function randomWalk(random, size, length, blocked) {
  const start = random.int(size * size);
  if (blocked.has(start)) return null;
  const path = [start];
  const used = new Set([start, ...blocked]);
  while (path.length < length) {
    const options = neighbours(path[path.length - 1], size).filter((i) => !used.has(i));
    if (options.length === 0) return null;
    const next = options[random.int(options.length)];
    path.push(next);
    used.add(next);
  }
  return path;
}

/**
 * Deal a board: plant `plantCount` dictionary words (lengths 4 and 6, so a grand weave
 * is always reachable), then fill every other tile from the letter bag. Special tiles
 * (one wild star, one gem, one knot) are placed on tiles no planted word uses.
 * Returns { letters, planted, specials } where planted is [{ word, path }] and
 * specials maps tile index -> 'wild' | 'gem' | 'knot'.
 */
export function dealBoard(random, size = 5) {
  const letters = new Array(size * size).fill('');
  const planted = [];
  const blocked = new Set();
  const lengths = [4, 6, 5];
  for (const length of lengths) {
    const words = wordsOfLength(length);
    if (words.length === 0) continue;
    let placed = false;
    for (let attempt = 0; attempt < 40 && !placed; attempt += 1) {
      const word = words[random.int(words.length)];
      const path = randomWalk(random, size, length, blocked);
      if (path === null) continue;
      // Never plant the same word twice on one board.
      if (planted.some((p) => p.word === word)) continue;
      path.forEach((tile, i) => {
        letters[tile] = word[i];
        blocked.add(tile);
      });
      planted.push({ word, path });
      placed = true;
    }
    // A length that will not plant (a crowded board) skips to the next length
    // instead of giving up on the shorter words still to come.
  }
  const bag = random.shuffle(buildLetterBag());
  let bagIndex = 0;
  for (let i = 0; i < letters.length; i += 1) {
    if (letters[i] === '') {
      letters[i] = bag[bagIndex % bag.length];
      bagIndex += 1;
    }
  }
  // Specials on free tiles only: a wild star, a gem, and a knot to weave around.
  const free = [];
  for (let i = 0; i < letters.length; i += 1) {
    if (!blocked.has(i)) free.push(i);
  }
  random.shuffle(free);
  const specials = {};
  if (free.length > 0) specials[free[0]] = 'wild';
  if (free.length > 1) specials[free[1]] = 'gem';
  if (free.length > 2) specials[free[2]] = 'knot';
  return { letters, planted, specials };
}
