// The screenshot scenes behind ?shot=howto|weave|grand|end. Each one plays the real rules
// forward from a fresh seeded board, steered by a small autopilot that traces real words
// (planted words first, then words the search finds starting on the weave), so every
// frame is what a short game really looks like and the same seed always gives the same
// frame. After staging, the shot is painted twice and window.__shotReady is set for
// the screenshot tool.
import { WORDS, isWord } from './dictionary.js';
import { neighbours } from './letters.js';

/** Every proper prefix of a dictionary word, so the search prunes dead paths early. */
const PREFIXES = new Set();
for (const word of WORDS) {
  for (let i = 1; i < word.length; i += 1) PREFIXES.add(word.slice(0, i));
}

/**
 * The longest word (of at least `minLen` letters) traceable from `start` that is not
 * already found. Plain letters only: wilds and knots are left out of staged shots.
 */
function longestFrom(grid, start, minLen, found) {
  let best = null;
  const walk = (path, word) => {
    if (path.length >= minLen && isWord(word) && !found.includes(word)) {
      if (best === null || word.length > best.word.length) best = { word, path: [...path] };
    }
    if (path.length >= 8 || !PREFIXES.has(word)) return;
    const last = path[path.length - 1];
    for (const next of neighbours(last, grid.size)) {
      if (path.includes(next)) continue;
      const special = grid.specials[next];
      if (special === 'knot' || special === 'wild') continue;
      walk([...path, next], word + grid.letters[next]);
    }
  };
  walk([start], grid.letters[start]);
  return best;
}

/** The longest word starting on any woven tile (the chain rule's legal next word). */
function longestChainWord(grid, minLen, found) {
  let best = null;
  for (const start of grid.woven) {
    const candidate = longestFrom(grid, start, minLen, found);
    if (candidate !== null && (best === null || candidate.word.length > best.word.length)) best = candidate;
  }
  return best;
}

/** Trace a word's path through the real input and submit it, exactly as a player would. */
function playWord(game, entry) {
  game.debug.tracePath(entry.path);
  game.debug.submit();
}

function ready() {
  window.requestAnimationFrame(() => {
    window.requestAnimationFrame(() => {
      window.__shotReady = true;
    });
  });
}

export function stageShot(game, mode, seed) {
  const deal = game.debug.deal(seed);
  const grid = game.debug.grid;

  if (mode === 'howto') {
    // Title screen over a fresh board: rules, controls and the twist on display.
    game.debug.showTitle();
    ready();
    return;
  }

  const found = [];
  // First word: the planted 4-letter word, which starts anywhere.
  const first = deal.planted[0];
  playWord(game, first);
  found.push(first.word);

  if (mode === 'weave') {
    // Two more words off the weave: chain x3, three golden threads, words-found filled.
    for (let i = 0; i < 2; i += 1) {
      const next = longestChainWord(grid, 3, found);
      if (next === null) break;
      playWord(game, next);
      found.push(next.word);
    }
    game.debug.setTime(47);
  } else if (mode === 'grand') {
    // One chain word, then a 6+ letter grand weave off the weave (seed 5: minute).
    const second = longestChainWord(grid, 3, found);
    if (second !== null) {
      playWord(game, second);
      found.push(second.word);
    }
    const grand = longestChainWord(grid, 6, found);
    if (grand !== null) {
      playWord(game, grand);
      found.push(grand.word);
    }
    game.debug.setTime(32);
  } else if (mode === 'end') {
    // Play out a round, then let the clock run out: the end sheet with real stats.
    for (let i = 0; i < 4; i += 1) {
      const next = longestChainWord(grid, 3, found);
      if (next === null) break;
      playWord(game, next);
      found.push(next.word);
    }
    game.debug.end();
  }

  ready();
}
