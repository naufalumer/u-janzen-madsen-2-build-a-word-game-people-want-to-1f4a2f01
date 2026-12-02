// Scoring for Wordweave: short words keep the chain alive, long words pay.
// A word scores its length squared times the chain multiplier; a gem tile in the word
// doubles it; a grand weave (6+ letters) adds a flat +25 bonus. The chain multiplier
// climbs one step per word in an unbroken chain (x1, x2, ... x5) and resets to x1 when
// a word is invalid or does not start on the weave.

export const MIN_WORD = 3;
export const GRAND_MIN = 6;
export const GRAND_BONUS = 25;
export const MAX_CHAIN = 5;

/** Points for a word of `length` letters at chain step `chain` (1-based). */
export function wordPoints(length, chain, hasGem) {
  const step = Math.max(1, Math.min(chain, MAX_CHAIN));
  let points = length * length * step;
  if (hasGem) points *= 2;
  if (length >= GRAND_MIN) points += GRAND_BONUS;
  return points;
}

/** True when a word of this length is a grand weave. */
export function isGrandWeave(length) {
  return length >= GRAND_MIN;
}

/** The chain step after a word is found: one higher, capped at MAX_CHAIN. */
export function nextChain(chain) {
  return Math.min(chain + 1, MAX_CHAIN);
}
