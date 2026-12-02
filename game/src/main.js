// Boot for Wordweave: read ?seed= and ?shot= from the URL, build the game, and either
// stage a screenshot scene or open the title screen over a fresh board.
// ?seed=N fixes the board. ?shot=howto|weave|grand|end (with &seed=N) stages that scene
// instead of running the loop, paints it twice and sets window.__shotReady.
import { createGame } from './game.js';
import { stageShot } from './shots.js';

const params = new URLSearchParams(window.location.search);
const shot = params.get('shot');
const seedParam = Number.parseInt(params.get('seed') ?? '', 10);
const seed = Number.isInteger(seedParam) ? seedParam : Math.floor(Math.random() * 4294967296);

const game = createGame();
game.wireChrome();

const SHOTS = ['howto', 'weave', 'grand', 'end'];
if (shot && SHOTS.includes(shot)) {
  stageShot(game, shot, seed);
} else {
  // No (or an unknown) shot: the title screen over a fresh board.
  game.debug.deal(seed);
  game.debug.showTitle();
}
