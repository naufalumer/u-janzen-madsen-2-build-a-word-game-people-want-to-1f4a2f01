// The game itself for Wordweave: the round, the chain rule, the timer and every input.
// The board is dealt from a seed; the player traces words on it; found words weave gold
// and the next word must start on the weave. Pure logic + DOM wiring through the renderer.
import { createRandom } from './random.js';
import { dealBoard } from './letters.js';
import { createGrid, extendTrace, clearTrace, traceWord, weaveTiles, traceStartsOnWeave, isTraceable } from './grid.js';
import { isWord } from './dictionary.js';
import { MIN_WORD, GRAND_MIN, wordPoints, nextChain, isGrandWeave } from './scoring.js';
import { createRenderer } from './render.js';
import { createAudio } from './audio.js';

export const ROUND_SECONDS = 90;

/**
 * Resolve a traced word that holds a wild tile: try every letter in the wild's place
 * and take the first that makes a real word (alphabetical order, so it is deterministic).
 * Returns the resolved word, or null when no letter makes a word of it.
 */
export function resolveWildWord(word) {
  if (!word.includes('*')) return isWord(word) ? word : null;
  for (let code = 97; code <= 122; code += 1) {
    const candidate = word.replace('*', String.fromCharCode(code));
    if (isWord(candidate)) return candidate;
  }
  return null;
}

export function createGame() {
  const renderer = createRenderer();
  const audio = createAudio();
  let seed = 1;
  let grid = null;
  let timerId = null;
  let endAt = 0;
  let dragging = false;

  const state = {
    phase: 'title',
    score: 0,
    chain: 1,
    bestChain: 1,
    found: [],
    wovenWords: [],
    timeLeft: ROUND_SECONDS,
    roundSeconds: ROUND_SECONDS,
  };

  function paintAll() {
    if (grid === null) return;
    renderer.paintTiles(grid);
    renderer.paintThreads(grid, state.wovenWords);
    renderer.paintHud(state);
    renderer.paintFound(state.found);
    renderer.paintGrand(state.found);
  }

  /** The preview line under the board: the traced word, and whether it is a word yet. */
  function paintPreview() {
    if (grid === null || grid.trace.length === 0) {
      const hint = state.found.length === 0
        ? 'drag across next-door letters — 3 or more'
        : 'start on a gold tile to keep the chain';
      renderer.paintPreview('trace a word…', '', hint);
      return;
    }
    const raw = traceWord(grid);
    const resolved = resolveWildWord(raw);
    const kind = raw.length < MIN_WORD ? '' : resolved ? 'valid' : 'invalid';
    const shown = raw.replace('*', '★');
    const hint = raw.length < MIN_WORD
      ? `${MIN_WORD - raw.length} more letter${MIN_WORD - raw.length === 1 ? '' : 's'}`
      : resolved
        ? `${resolved.toUpperCase()} — a word! let go or press Enter`
        : 'not a word yet';
    renderer.paintPreview(shown, kind, hint);
  }

  function startTimer() {
    stopTimer();
    endAt = Date.now() + state.timeLeft * 1000;
    let lastWhole = Math.ceil(state.timeLeft);
    timerId = window.setInterval(() => {
      state.timeLeft = Math.max(0, (endAt - Date.now()) / 1000);
      const whole = Math.ceil(state.timeLeft);
      if (whole !== lastWhole) {
        lastWhole = whole;
        if (whole <= 10 && whole > 0) audio.tick();
      }
      renderer.paintHud(state);
      if (state.timeLeft <= 0) endRound();
    }, 100);
  }

  function stopTimer() {
    if (timerId !== null) {
      window.clearInterval(timerId);
      timerId = null;
    }
  }

  function pauseTimer() {
    state.timeLeft = Math.max(0, (endAt - Date.now()) / 1000);
    stopTimer();
  }

  /** Deal a fresh board from `newSeed` and start a round. */
  function startRound(newSeed) {
    seed = newSeed;
    const random = createRandom(seed);
    const deal = dealBoard(random, 5);
    grid = createGrid(deal.letters, deal.specials);
    state.phase = 'play';
    state.score = 0;
    state.chain = 1;
    state.bestChain = 1;
    state.found = [];
    state.wovenWords = [];
    state.timeLeft = ROUND_SECONDS;
    renderer.hideGameOver();
    renderer.showHowto(false);
    renderer.buildBoard(grid, onTile);
    renderer.toast('');
    paintAll();
    paintPreview();
    renderer.announce('New round. Ninety seconds. Trace your first word.');
    audio.startMusic();
    startTimer();
  }

  function endRound() {
    if (state.phase !== 'play') return;
    stopTimer();
    state.phase = 'over';
    state.timeLeft = 0;
    audio.stopMusic();
    audio.fanfare();
    clearTrace(grid);
    paintAll();
    paintPreview();
    renderer.showGameOver(state);
    renderer.announce(`Time. Final score ${state.score}, ${state.found.length} words found.`);
  }

  /** Submit the trace in progress: weave it, score it, or reject it with feedback. */
  function submitTrace() {
    if (state.phase !== 'play' || grid === null) return;
    const trace = [...grid.trace];
    if (trace.length === 0) return;
    const raw = traceWord(grid);
    if (trace.length < MIN_WORD) {
      renderer.shakeTiles(trace);
      audio.buzz();
      renderer.toast(`Too short — words need ${MIN_WORD} letters or more.`, 'bad');
      clearTrace(grid);
      paintAll();
      paintPreview();
      return;
    }
    const word = resolveWildWord(raw);
    const hasGem = trace.some((i) => grid.specials[i] === 'gem');
    if (word === null) {
      state.chain = 1;
      renderer.shakeTiles(trace);
      audio.buzz();
      renderer.toast(`${raw.replace('*', '★').toUpperCase()} is not a word — chain reset to ×1.`, 'bad');
      renderer.announce(`${raw} is not a word. Chain reset.`);
    } else if (state.found.some((entry) => entry.word === word)) {
      renderer.toast(`${word.toUpperCase()} is already woven — find a new word.`, 'bad');
      audio.buzz();
    } else if (state.found.length > 0 && !traceStartsOnWeave(grid)) {
      state.chain = 1;
      renderer.shakeTiles(trace);
      audio.buzz();
      renderer.toast('Start on a gold tile to keep the chain — chain reset to ×1.', 'bad');
      renderer.announce('A new word must start on a gold tile. Chain reset.');
    } else {
      const points = wordPoints(word.length, state.chain, hasGem);
      const grand = isGrandWeave(word.length);
      const scoredAt = state.chain;
      state.score += points;
      const entry = { word, points, path: trace };
      state.found.push(entry);
      state.wovenWords.push(entry);
      weaveTiles(grid, trace);
      state.chain = nextChain(state.chain);
      state.bestChain = Math.max(state.bestChain, scoredAt);
      renderer.popTiles(trace);
      if (grand) {
        audio.fanfare();
        renderer.toast(`GRAND WEAVE! ${word.toUpperCase()} +${points} (chain ×${scoredAt}${hasGem ? ', gem doubled' : ''})`, 'grand');
      } else {
        audio.chime();
        renderer.toast(`${word.toUpperCase()} +${points} — chain now ×${state.chain}`, 'good');
      }
      renderer.announce(`${word}, plus ${points} points. Chain times ${state.chain}. Score ${state.score}.`);
    }
    clearTrace(grid);
    paintAll();
    paintPreview();
  }

  /** Extend the trace by one tile (pointer or keyboard); pluck on success. */
  function addTile(index) {
    if (state.phase !== 'play' || grid === null) return false;
    if (!isTraceable(grid, index)) return false;
    if (!extendTrace(grid, index)) return false;
    audio.pluck();
    paintAll();
    paintPreview();
    return true;
  }

  /** Keyboard tracing: type a letter, and the first matching next-door tile joins.
   * An exact letter match always wins over a wild tile: the wild is the fallback
   * when no next-door tile holds the typed letter. */
  function typeLetter(letter) {
    if (state.phase !== 'play' || grid === null) return;
    const last = grid.trace.length === 0 ? null : grid.trace[grid.trace.length - 1];
    const adjacentTo = (i) => {
      if (last === null) return true;
      const lr = Math.floor(last / 5);
      const lc = last % 5;
      const r = Math.floor(i / 5);
      const c = i % 5;
      return Math.abs(r - lr) <= 1 && Math.abs(c - lc) <= 1;
    };
    const open = (i) => !grid.trace.includes(i) && isTraceable(grid, i) && adjacentTo(i);
    // Exact matches first, wild tiles only when no exact tile is next door.
    // (A wild tile's hidden letter never counts as a match: it shows as a star.)
    // Among matches, prefer the tile with the most open neighbours: it leaves the
    // most room for the next letter, so a typed word is less likely to dead-end.
    const openNeighbours = (i) => {
      let count = 0;
      const r = Math.floor(i / 5);
      const c = i % 5;
      for (let dr = -1; dr <= 1; dr += 1) {
        for (let dc = -1; dc <= 1; dc += 1) {
          if (dr === 0 && dc === 0) continue;
          const nr = r + dr;
          const nc = c + dc;
          if (nr < 0 || nr >= 5 || nc < 0 || nc >= 5) continue;
          const j = nr * 5 + nc;
          if (!grid.trace.includes(j) && isTraceable(grid, j)) count += 1;
        }
      }
      return count;
    };
    const bestOf = (matches) => {
      let best = null;
      let bestScore = -1;
      for (const i of matches) {
        const score = openNeighbours(i);
        if (score > bestScore) { best = i; bestScore = score; }
      }
      return best;
    };
    const exact = [];
    const wilds = [];
    for (let i = 0; i < 25; i += 1) {
      if (!open(i)) continue;
      if (grid.specials[i] === 'wild') wilds.push(i);
      else if (grid.letters[i] === letter) exact.push(i);
    }
    const target = bestOf(exact) ?? bestOf(wilds);
    if (target !== null) addTile(target);
  }

  /** Pointer handling on a tile: down starts (or taps into) a trace, enter extends a drag. */
  function onTile(index, event, kind) {
    audio.unlock();
    if (state.phase !== 'play' || grid === null) return;
    if (kind === 'down') {
      event.preventDefault();
      dragging = true;
      if (grid.trace.length === 0) addTile(index);
      else if (!grid.trace.includes(index)) {
        // Tapping a new tile: extend when it is next door, else start over from it.
        if (!addTile(index)) {
          clearTrace(grid);
          addTile(index);
          paintAll();
          paintPreview();
        }
      }
    } else if (kind === 'enter') {
      if (dragging && !grid.trace.includes(index)) addTile(index);
    } else if (kind === 'up') {
      if (dragging) {
        dragging = false;
        if (grid.trace.length >= MIN_WORD) submitTrace();
        else if (grid.trace.length > 0) {
          // A short drag is a look, not a word: keep the tapped tiles for tap-to-trace.
          paintAll();
          paintPreview();
        }
      }
    }
  }

  function wireChrome() {
    document.getElementById('btn-play').addEventListener('click', () => {
      audio.unlock();
      if (state.phase === 'play') {
        // The sheet was opened mid-round: resume it, do not restart it.
        renderer.showHowto(false);
        startTimer();
        return;
      }
      startRound(Math.floor(Math.random() * 4294967296));
    });
    document.getElementById('btn-again').addEventListener('click', () => {
      audio.unlock();
      startRound(Math.floor(Math.random() * 4294967296));
    });
    document.getElementById('btn-new').addEventListener('click', () => {
      audio.unlock();
      startRound(Math.floor(Math.random() * 4294967296));
    });
    document.getElementById('btn-howto').addEventListener('click', () => {
      audio.unlock();
      if (state.phase === 'play') pauseTimer();
      renderer.showHowto(true);
    });
    document.getElementById('btn-mute').addEventListener('click', (event) => {
      audio.unlock();
      const muted = audio.toggleMute();
      event.currentTarget.textContent = muted ? 'Sound: off' : 'Sound: on';
    });
    document.getElementById('preview').addEventListener('click', () => {
      audio.unlock();
      submitTrace();
    });
    document.addEventListener('pointerup', () => {
      dragging = false;
    });
    document.addEventListener('keydown', (event) => {
      if (event.key === 'Escape') {
        if (grid !== null) {
          clearTrace(grid);
          paintAll();
          paintPreview();
        }
        return;
      }
      if (state.phase !== 'play') {
        if (event.key === 'Enter' && state.phase === 'title') {
          audio.unlock();
          startRound(Math.floor(Math.random() * 4294967296));
        }
        return;
      }
      if (/^[a-zA-Z]$/.test(event.key)) typeLetter(event.key.toLowerCase());
      else if (event.key === 'Enter') submitTrace();
      else if (event.key === 'Backspace') {
        if (grid !== null && grid.trace.length > 0) {
          grid.trace.pop();
          paintAll();
          paintPreview();
        }
      }
    });
    // Closing the how-to sheet resumes the round it paused.
    document.getElementById('howto').addEventListener('click', (event) => {
      if (event.target.id === 'howto') {
        renderer.showHowto(false);
        if (state.phase === 'play') startTimer();
      }
    });
  }

  /** Drive the game from shots.js: deal, trace paths, submit, freeze the clock. */
  const debug = {
    deal(newSeed) {
      const random = createRandom(newSeed);
      const deal = dealBoard(random, 5);
      grid = createGrid(deal.letters, deal.specials);
      state.phase = 'play';
      state.score = 0;
      state.chain = 1;
      state.bestChain = 1;
      state.found = [];
      state.wovenWords = [];
      state.timeLeft = ROUND_SECONDS;
      renderer.hideGameOver();
      renderer.showHowto(false);
      renderer.buildBoard(grid, onTile);
      renderer.toast('');
      paintAll();
      paintPreview();
      return deal;
    },
    tracePath(path) {
      for (const tile of path) addTile(tile);
    },
    submit() {
      submitTrace();
    },
    setTime(seconds) {
      state.timeLeft = seconds;
      renderer.paintHud(state);
    },
    showTitle() {
      state.phase = 'title';
      renderer.showHowto(true);
    },
    end() {
      endRound();
    },
    get state() {
      return state;
    },
    get grid() {
      return grid;
    },
  };

  return { state, debug, startRound, wireChrome, audio };
}
