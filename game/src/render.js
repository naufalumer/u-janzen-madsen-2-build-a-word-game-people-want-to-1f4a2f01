// Rendering for Wordweave: the DOM board, the golden thread overlay, the HUD and the
// overlays. The game logic never touches the DOM itself; it calls these paint functions
// after every state change, so a screenshot always shows the exact current state.
import { SIZE } from './grid.js';

/** Centre of a tile in the board's own pixel space, for drawing threads. */
export function tileCentre(boardEl, index) {
  const tile = boardEl.children[index];
  if (!tile) return null;
  const boardRect = boardEl.getBoundingClientRect();
  const rect = tile.getBoundingClientRect();
  return {
    x: rect.left - boardRect.left + rect.width / 2,
    y: rect.top - boardRect.top + rect.height / 2,
  };
}

export function createRenderer() {
  const boardEl = document.getElementById('board');
  const threadsEl = document.getElementById('threads');
  const scoreEl = document.getElementById('score');
  const chainEl = document.getElementById('chain');
  const chainDotsEl = document.getElementById('chain-dots');
  const timeEl = document.getElementById('time');
  const timerFillEl = document.getElementById('timerfill');
  const previewEl = document.getElementById('preview');
  const toastEl = document.getElementById('toast');
  const foundEl = document.getElementById('found');
  const foundCountEl = document.getElementById('found-count');
  const foundEmptyEl = document.getElementById('found-empty');
  const grandEl = document.getElementById('grand');
  const grandEmptyEl = document.getElementById('grand-empty');
  const statusEl = document.getElementById('status');
  const howtoEl = document.getElementById('howto');
  const gameoverEl = document.getElementById('gameover');

  /** Build the 25 tile buttons once per board; `onTile` gets (index, event). */
  function buildBoard(grid, onTile) {
    boardEl.innerHTML = '';
    for (let i = 0; i < SIZE * SIZE; i += 1) {
      const button = document.createElement('button');
      button.type = 'button';
      button.className = 'tile';
      button.dataset.index = String(i);
      button.textContent = grid.letters[i].toUpperCase();
      button.setAttribute('role', 'gridcell');
      button.setAttribute('aria-label', `tile ${i + 1}, letter ${grid.letters[i].toUpperCase()}`);
      const special = grid.specials[i];
      if (special === 'wild') {
        button.classList.add('wild');
        button.textContent = '★';
        button.setAttribute('aria-label', `tile ${i + 1}, wild star, any letter`);
      } else if (special === 'gem') {
        button.classList.add('gem');
        button.setAttribute('aria-label', `tile ${i + 1}, letter ${grid.letters[i].toUpperCase()}, gem, double points`);
      } else if (special === 'knot') {
        button.classList.add('knot');
        button.textContent = '■';
        button.setAttribute('aria-label', `tile ${i + 1}, knot, blocked`);
      }
      button.addEventListener('pointerdown', (event) => onTile(i, event, 'down'));
      button.addEventListener('pointerenter', (event) => onTile(i, event, 'enter'));
      button.addEventListener('pointerup', (event) => onTile(i, event, 'up'));
      boardEl.appendChild(button);
    }
    // The thread layer sits exactly over the board, so threads line up with tiles.
    const rect = boardEl.getBoundingClientRect();
    threadsEl.setAttribute('viewBox', `0 0 ${rect.width} ${rect.height}`);
    threadsEl.style.height = `${rect.height}px`;
  }

  /** Mark traced / woven tiles after a state change. */
  function paintTiles(grid) {
    for (let i = 0; i < SIZE * SIZE; i += 1) {
      const tile = boardEl.children[i];
      if (!tile) continue;
      tile.classList.toggle('tracing', grid.trace.includes(i));
      tile.classList.toggle('woven', grid.woven.includes(i));
    }
  }

  /** Draw one golden thread per woven word, plus a teal dashed line for the trace. */
  function paintThreads(grid, wovenWords) {
    const rect = boardEl.getBoundingClientRect();
    threadsEl.setAttribute('viewBox', `0 0 ${rect.width} ${rect.height}`);
    threadsEl.innerHTML = '';
    const svgNS = 'http://www.w3.org/2000/svg';
    const line = (path, className) => {
      const points = path.map((i) => tileCentre(boardEl, i)).filter(Boolean);
      if (points.length < 2) return;
      const poly = document.createElementNS(svgNS, 'polyline');
      poly.setAttribute('points', points.map((p) => `${p.x},${p.y}`).join(' '));
      if (className) poly.setAttribute('class', className);
      threadsEl.appendChild(poly);
    };
    for (const word of wovenWords) line(word.path);
    if (grid.trace.length >= 2) line(grid.trace, 'trace');
  }

  /** Score, chain meter, timer bar and clock. */
  function paintHud(state) {
    scoreEl.textContent = String(state.score);
    chainEl.textContent = `×${state.chain}`;
    chainDotsEl.innerHTML = '';
    for (let i = 0; i < 5; i += 1) {
      const dot = document.createElement('i');
      if (i < state.chain) dot.className = 'on';
      chainDotsEl.appendChild(dot);
    }
    const seconds = Math.max(0, Math.ceil(state.timeLeft));
    timeEl.textContent = `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`;
    timeEl.classList.toggle('low', state.timeLeft <= 10 && state.phase === 'play');
    timerFillEl.style.width = `${Math.max(0, (state.timeLeft / state.roundSeconds) * 100)}%`;
    timerFillEl.classList.toggle('low', state.timeLeft <= 10 && state.phase === 'play');
  }

  /** The live word preview under the board, with a hint about what it needs. */
  function paintPreview(text, kind, hint) {
    previewEl.innerHTML = '';
    const word = document.createElement('span');
    word.className = `preview-word${kind ? ` ${kind}` : ''}`;
    word.textContent = text;
    previewEl.appendChild(word);
    if (hint) {
      const hintEl = document.createElement('span');
      hintEl.className = 'hint';
      hintEl.textContent = hint;
      previewEl.appendChild(hintEl);
    }
  }

  /** One-line feedback under the preview: good / bad / grand. */
  function toast(message, kind = '') {
    toastEl.textContent = message;
    toastEl.className = `toast${kind ? ` ${kind}` : ''}`;
  }

  /** The words-found list, newest first, with points each. */
  function paintFound(found) {
    foundEl.innerHTML = '';
    foundCountEl.textContent = String(found.length);
    foundEmptyEl.style.display = found.length === 0 ? '' : 'none';
    for (const entry of [...found].reverse().slice(0, 10)) {
      const li = document.createElement('li');
      const word = document.createElement('span');
      word.className = 'word';
      word.textContent = entry.word;
      const pts = document.createElement('span');
      pts.className = 'pts';
      pts.textContent = `+${entry.points}`;
      li.appendChild(word);
      li.appendChild(pts);
      foundEl.appendChild(li);
    }
  }

  /** Grand weaves (6+ letters) in the hall of fame strip. */
  function paintGrand(found) {
    const grand = found.filter((entry) => entry.word.length >= 6);
    grandEl.innerHTML = '';
    grandEmptyEl.style.display = grand.length === 0 ? '' : 'none';
    for (const entry of [...grand].reverse().slice(0, 6)) {
      const li = document.createElement('li');
      const word = document.createElement('span');
      word.className = 'word';
      word.textContent = entry.word;
      const pts = document.createElement('span');
      pts.className = 'pts';
      pts.textContent = `+${entry.points}`;
      li.appendChild(word);
      li.appendChild(pts);
      grandEl.appendChild(li);
    }
  }

  /** The screen-reader status line (never shown). */
  function announce(message) {
    statusEl.textContent = message;
  }

  function showHowto(show) {
    howtoEl.classList.toggle('hidden', !show);
  }

  /** Fill and show the end-of-round sheet. */
  function showGameOver(state) {
    document.getElementById('final-score').textContent = String(state.score);
    document.getElementById('stat-words').textContent = String(state.found.length);
    const longest = state.found.reduce((best, entry) => (entry.word.length > best.length ? entry.word : best), '');
    document.getElementById('stat-longest').textContent = longest ? longest.toUpperCase() : '—';
    document.getElementById('stat-chain').textContent = `×${state.bestChain}`;
    document.getElementById('stat-grand').textContent = String(state.found.filter((e) => e.word.length >= 6).length);
    const list = document.getElementById('final-list');
    list.innerHTML = '';
    for (const entry of [...state.found].reverse()) {
      const li = document.createElement('li');
      const word = document.createElement('span');
      word.className = 'word';
      word.textContent = entry.word;
      const pts = document.createElement('span');
      pts.className = 'pts';
      pts.textContent = `+${entry.points}`;
      li.appendChild(word);
      li.appendChild(pts);
      list.appendChild(li);
    }
    gameoverEl.classList.remove('hidden');
  }

  function hideGameOver() {
    gameoverEl.classList.add('hidden');
  }

  /** A short pop on the tiles of a just-woven word. */
  function popTiles(tiles) {
    for (const tile of tiles) {
      const el = boardEl.children[tile];
      if (!el) continue;
      el.classList.remove('pop');
      void el.offsetWidth;
      el.classList.add('pop');
    }
  }

  /** A shake on the tiles of a rejected trace. */
  function shakeTiles(tiles) {
    for (const tile of tiles) {
      const el = boardEl.children[tile];
      if (!el) continue;
      el.classList.remove('shake');
      void el.offsetWidth;
      el.classList.add('shake');
    }
  }

  return {
    buildBoard, paintTiles, paintThreads, paintHud, paintPreview, toast,
    paintFound, paintGrand, announce, showHowto, showGameOver, hideGameOver,
    popTiles, shakeTiles, boardEl,
  };
}
