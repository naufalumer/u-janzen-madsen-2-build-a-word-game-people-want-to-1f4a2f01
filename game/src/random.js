// Seeded randomness for Wordweave: every board is dealt from one integer seed, so the
// same seed always deals the same board and the screenshots always show the same game.
// mulberry32 is small, fast and deterministic across engines; the seed is a 32-bit int.
export function createRandom(seed) {
  let a = seed >>> 0;
  return {
    /** Next float in [0, 1). */
    next() {
      a |= 0;
      a = (a + 0x6d2b79f5) | 0;
      let t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    },
    /** Next integer in [0, max). */
    int(max) {
      return Math.floor(this.next() * max);
    },
    /** Next integer in [min, max). */
    range(min, max) {
      return min + this.int(max - min);
    },
    /** Pick one element of an array, uniformly. */
    pick(array) {
      return array[this.int(array.length)];
    },
    /** Fisher-Yates shuffle, in place, driven by this RNG. */
    shuffle(array) {
      for (let i = array.length - 1; i > 0; i -= 1) {
        const j = this.int(i + 1);
        const tmp = array[i];
        array[i] = array[j];
        array[j] = tmp;
      }
      return array;
    },
  };
}
