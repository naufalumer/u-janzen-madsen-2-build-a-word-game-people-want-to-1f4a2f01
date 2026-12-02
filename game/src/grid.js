// The grid model for Wordweave: the board's tiles, what the player is tracing right
// now, and which tiles are already woven. Pure data, no DOM: the renderer paints what
// this holds, and the game logic decides what counts.
import { neighbours } from './letters.js';

export const SIZE = 5;

/**
 * A fresh grid from a deal: `letters` is 25 lower-case letters, `specials` maps a tile
 * index to 'wild' | 'gem' | 'knot'. A knot tile can never be traced.
 */
export function createGrid(letters, specials) {
  return {
    size: SIZE,
    letters: [...letters],
    specials: { ...specials },
    /** Tiles woven by found words, in the order they were woven. */
    woven: [],
    /** The tiles of the trace in progress, in trace order. */
    trace: [],
  };
}

/** True when a tile can be traced at all (knots are blocked, everything else is open). */
export function isTraceable(grid, index) {
  return grid.specials[index] !== 'knot';
}

/** True when a tile may extend the current trace: adjacent to the last tile, unused. */
export function canExtend(grid, index) {
  if (!isTraceable(grid, index)) return false;
  if (grid.trace.includes(index)) return false;
  if (grid.trace.length === 0) return true;
  const last = grid.trace[grid.trace.length - 1];
  return neighbours(last, grid.size).includes(index);
}

/** Add a tile to the trace in progress; returns false when the tile cannot extend it. */
export function extendTrace(grid, index) {
  if (!canExtend(grid, index)) return false;
  grid.trace.push(index);
  return true;
}

/** The word the current trace spells, with wild tiles as '*'. */
export function traceWord(grid) {
  return grid.trace.map((i) => (grid.specials[i] === 'wild' ? '*' : grid.letters[i])).join('');
}

/** Clear the trace in progress (after a submit, valid or not). */
export function clearTrace(grid) {
  grid.trace = [];
}

/** Weave a found word's tiles into the board: they stay gold for the rest of the round. */
export function weaveTiles(grid, tiles) {
  for (const tile of tiles) {
    if (!grid.woven.includes(tile)) grid.woven.push(tile);
  }
}

/** True when a tile is already woven (a new word must start on one of these). */
export function isWoven(grid, index) {
  return grid.woven.includes(index);
}

/** True when the trace starts on a woven tile, as the chain rule demands. */
export function traceStartsOnWeave(grid) {
  return grid.trace.length > 0 && isWoven(grid, grid.trace[0]);
}
