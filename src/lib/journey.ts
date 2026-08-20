import { buildTripMix } from './comboPlaylist.ts';
import { mulberry32, weightedPick } from './random.ts';
import type { City, ComboOptions, GenreInfo, JourneyItem, TripStop } from './types';

/**
 * Journey Tape: the Trip Mix with its seams made audible. Between two cities'
 * chapters we walk the straight line through the everynoise embedding and drop
 * playable transit stops on the genres nearest the walk — so Paris doesn't cut
 * to Nashville, it passes through whatever actually lies between them in
 * sound-space.
 *
 * buildTripMix is used as a BLACK BOX: the mix portion of the journey is
 * bit-identical to calling it directly, and transit snapping draws from an
 * isolated rng stream so it can never shift the mix's own draw sequence.
 */

/**
 * Embedding-distance per transit waypoint. Measured on real seams (seed 1):
 * paris→amsterdam = 326 → 1 waypoint; paris→tokyo = 385 → 1;
 * paris→nashville = 1643 → 3; amsterdam→berlin = 1678 → 3. clamp(…, 1, 4).
 */
const WAYPOINT_DISTANCE = 500;
/** Seeded pick happens among this many nearest eligible genres, ∝ 1/distance. */
const SNAP_CANDIDATES = 5;
/**
 * Lens fallback: a transit stop should stay local to the walk — if the nearest
 * in-lens genre is farther than this, snapping ignores the lens rather than
 * teleporting across the map to honor it.
 */
const LENS_FALLBACK_RADIUS = 600;

export function buildJourney(
  legs: City[],
  genreMap: Record<string, GenreInfo>,
  playlists: Record<string, string>,
  supers: Record<string, string>,
  opts: ComboOptions = {},
): JourneyItem[] {
  const stops = buildTripMix(legs, genreMap, playlists, opts);
  // Golden-ratio-constant xor: same seed, provably different stream than the mix's.
  const rng = mulberry32((opts.seed ?? 1) ^ 0x9e3779b9);
  const used = new Set(stops.map(s => s.genre.slug));
  const lens = opts.lens?.length ? new Set(opts.lens) : null;

  const snap = (px: number, py: number): string | null => {
    // Single pass: keep the SNAP_CANDIDATES nearest eligible genres, overall
    // and in-lens separately (squared distances; roots only where compared to
    // the radius).
    type Cand = { slug: string; d2: number };
    const top: Cand[] = [];
    const topLens: Cand[] = [];
    const push = (arr: Cand[], c: Cand) => {
      if (arr.length === SNAP_CANDIDATES && c.d2 >= arr[arr.length - 1].d2) return;
      let j = arr.length;
      while (j > 0 && arr[j - 1].d2 > c.d2) j--;
      arr.splice(j, 0, c);
      if (arr.length > SNAP_CANDIDATES) arr.pop();
    };
    for (const [slug, g] of Object.entries(genreMap)) {
      if (used.has(slug) || !g.previewUrl) continue;
      const c = { slug, d2: (g.x - px) ** 2 + (g.y - py) ** 2 };
      push(top, c);
      if (lens?.has(supers[slug])) push(topLens, c);
    }
    const pool =
      lens && topLens.length > 0 && Math.sqrt(topLens[0].d2) <= LENS_FALLBACK_RADIUS
        ? topLens
        : top;
    if (pool.length === 0) return null;
    return weightedPick(pool.map(c => ({ item: c.slug, w: 1 / (Math.sqrt(c.d2) + 1e-6) })), rng);
  };

  const transitBetween = (a: TripStop, b: TripStop): JourneyItem[] => {
    const from = genreMap[a.genre.slug];
    const to = genreMap[b.genre.slug];
    if (!from || !to) return [];
    const dist = Math.hypot(to.x - from.x, to.y - from.y);
    const n = Math.max(1, Math.min(4, Math.round(dist / WAYPOINT_DISTANCE)));
    const out: JourneyItem[] = [];
    for (let w = 0; w < n; w++) {
      const t = (w + 1) / (n + 1); // evenly spaced, endpoints excluded
      const slug = snap(from.x + (to.x - from.x) * t, from.y + (to.y - from.y) * t);
      if (!slug) continue; // nothing eligible left — skip, never throw
      used.add(slug);
      const g = genreMap[slug];
      out.push({
        kind: 'transit',
        transit: {
          fromCity: a.citySlug,
          toCity: b.citySlug,
          genreSlug: slug,
          name: g.name,
          color: g.color,
          previewUrl: g.previewUrl,
          example: g.example ?? null,
          playlistId: playlists[slug] ?? null,
          t,
        },
      });
    }
    return out;
  };

  const items: JourneyItem[] = [];
  for (let i = 0; i < stops.length; i++) {
    if (i > 0 && stops[i].legIndex !== stops[i - 1].legIndex)
      items.push(...transitBetween(stops[i - 1], stops[i]));
    items.push({ kind: 'stop', stop: stops[i] });
  }
  return items;
}
