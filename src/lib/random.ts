/** Shared seeded-randomness utilities (deterministic given seed). */

/** Tiny deterministic PRNG — good enough for remix variety, trivially seedable. */
export function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a |= 0; a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Roulette-wheel draw: pick (and remove) one item with probability ∝ weight. */
export function weightedPick<T>(pool: Array<{ item: T; w: number }>, rng: () => number): T {
  let r = rng() * pool.reduce((sum, p) => sum + p.w, 0);
  let idx = pool.findIndex(p => (r -= p.w) <= 0);
  if (idx === -1) idx = pool.length - 1; // float-rounding edge
  return pool.splice(idx, 1)[0].item;
}
