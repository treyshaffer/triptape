import type { City, CityGenre, ComboOptions, GenreInfo, TripStop } from './types';

/**
 * Build the "Trip Mix": one generated playlist tracing the whole itinerary.
 *
 * The design goals, in order:
 *  1. It reads as a JOURNEY — stops are grouped into per-city chapters in
 *     itinerary order, never shuffled across the trip.
 *  2. Small cities aren't drowned out — scores are normalized within each leg
 *     before selection (Amsterdam's 21 genres compete fairly with London's 165).
 *  3. Chapter seams sound smooth — each new city opens with its genre that sits
 *     closest, in the everynoise 2D sound-similarity embedding, to the genre the
 *     previous city ended on. That stop is flagged `isBridge`.
 *  4. A genre heard in several cities plays only in the city that listens to it
 *     most distinctively (highest raw score).
 *  5. Remixable but reproducible — a seeded RNG picks from a wider candidate
 *     pool with score-weighted probability, so every seed is a fresh-but-honest
 *     variation and the same seed always rebuilds the same mix.
 */
export function buildTripMix(
  legs: City[],
  genreMap: Record<string, GenreInfo>,
  playlists: Record<string, string>,
  opts: ComboOptions = {},
): TripStop[] {
  const perLeg = opts.perLegLimit ?? 5;
  const rng = mulberry32(opts.seed ?? 1);

  // (4) Resolve cross-leg duplicates: the highest-scoring leg keeps the genre.
  const owner = new Map<string, { leg: number; score: number }>();
  legs.forEach((city, leg) => {
    for (const g of city.genres) {
      const cur = owner.get(g.slug);
      if (!cur || cur.score < g.score) owner.set(g.slug, { leg, score: g.score });
    }
  });

  const chapters: CityGenre[][] = legs.map((city, i) => {
    let candidates = city.genres.filter(g => owner.get(g.slug)!.leg === i);
    // Taste Lens: keep in-lens genres, but never let a leg go (near-)silent —
    // fewer than 2 matches falls back to the leg's full pool.
    if (opts.lens?.length && opts.supers) {
      const inLens = candidates.filter(g => opts.lens!.includes(opts.supers![g.slug]));
      if (inLens.length >= 2) candidates = inLens;
    }
    // (2) Normalize within the leg so selection weights are comparable city-to-city.
    const max = candidates[0]?.score ?? 1;
    // (5) Weighted sample without replacement from the top 2×perLeg candidates.
    const pool = candidates.slice(0, perLeg * 2).map(g => ({ item: g, w: (g.score / max) ** SCORE_SHARPEN }));
    const picked: CityGenre[] = [];
    while (picked.length < perLeg && pool.length > 0) picked.push(weightedPick(pool, rng));
    picked.sort((a, b) => b.score - a.score); // chapters read strongest-first
    return picked;
  });

  // (3) Bridge each seam: open chapter i with the pick sonically nearest to the
  // end of chapter i-1, using the everynoise map coordinates as an embedding.
  const stops: TripStop[] = [];
  for (let i = 0; i < chapters.length; i++) {
    const chapter = chapters[i];
    let bridgeSlug: string | null = null;
    if (i > 0 && stops.length > 0 && chapter.length > 1) {
      const prev = genreMap[stops[stops.length - 1].genre.slug];
      const nearest = chapter.reduce((best, g) => {
        const gi = genreMap[g.slug];
        if (!gi || !prev) return best;
        const d = Math.hypot(gi.x - prev.x, gi.y - prev.y);
        return d < best.d ? { d, g } : best;
      }, { d: Infinity, g: chapter[0] });
      bridgeSlug = nearest.g.slug;
      const at = chapter.findIndex(g => g.slug === bridgeSlug);
      chapter.unshift(chapter.splice(at, 1)[0]); // bridge opens the chapter; rest keep score order
    }
    for (const g of chapter) {
      stops.push({
        legIndex: i,
        citySlug: legs[i].slug,
        cityName: legs[i].name,
        genre: g,
        playlistId: playlists[g.slug] ?? null,
        isBridge: g.slug === bridgeSlug,
      });
    }
  }
  return stops;
}

/** Squaring favors a leg's strongest genres in the draw while leaving remix variety. */
const SCORE_SHARPEN = 2;

/** Roulette-wheel draw: pick (and remove) one item with probability ∝ weight. */
function weightedPick<T>(pool: Array<{ item: T; w: number }>, rng: () => number): T {
  let r = rng() * pool.reduce((sum, p) => sum + p.w, 0);
  let idx = pool.findIndex(p => (r -= p.w) <= 0);
  if (idx === -1) idx = pool.length - 1; // float-rounding edge
  return pool.splice(idx, 1)[0].item;
}

/** Tiny deterministic PRNG — good enough for remix variety, trivially seedable. */
function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a |= 0; a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
