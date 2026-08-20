import { mulberry32 } from './random.ts';
import type { City, CityGenre, CityTape, TapeTrack } from './types';

/**
 * City Tape assembly: turn a city's scored genre tags + pools of real candidate
 * tracks into ONE generated playlist that is unique to the city — not a scrape
 * of anyone else's playlist.
 *
 * The generation pipeline (I/O lives in scripts/build-city-tapes.ts; everything
 * here is pure and unit-tested):
 *  1. allocateBudget  — split the track budget across the city's top genres,
 *     proportional to affinity, largest-remainder rounding, every genre ≥ 1.
 *  2. scoreCandidate  — channel trust × city affinity × cross-city uniqueness
 *     (artists already claimed by other cities' pools decay 0.5^n — everynoise's
 *     distinctiveness idea, re-applied at track level).
 *  3. assembleTape    — fill each genre chapter best-first under constraints
 *     (preview required, ≤2 tracks/artist, no duplicate songs), spill unused
 *     slots to the next genres, seeded tie-breaks for reproducible remixes.
 */

export const CHANNEL_WEIGHT = { exemplar: 1.0, related: 0.8, search: 0.6, preview: 0.3 } as const;

/** A sourced track before selection: a TapeTrack whose `why` is its channel. */
export type TapeCandidate = TapeTrack;

export interface TapeOptions {
  total?: number;       // playlist length (default 20)
  maxGenres?: number;   // budget spread cap (default 8)
  maxPerArtist?: number;// per-city artist cap (default 2)
  seed?: number;
}

/** everynoise example format: `KeBlack "LAISSE MOI"` -> { artist, title }. */
export function parseExample(example: string | null): { artist: string; title: string } | null {
  const m = example?.match(/^(.*?) "(.*)"$/);
  return m ? { artist: m[1], title: m[2] } : null;
}

/**
 * Split `total` slots across the top `maxGenres` genres, proportional to score.
 * Largest-remainder rounding; every included genre gets at least one slot
 * (small cities stay audible inside their own playlist).
 */
export function allocateBudget(
  genres: CityGenre[],
  total = 20,
  maxGenres = 8,
): Array<{ slug: string; count: number }> {
  const top = genres.slice(0, maxGenres);
  if (top.length === 0) return [];
  if (top.length >= total) return top.slice(0, total).map(g => ({ slug: g.slug, count: 1 }));

  // `|| 1` keeps a city whose top genres all score 0 from producing NaN counts
  // (which would silently blow past `total` in assembleTape). No effect otherwise.
  const sum = top.reduce((s, g) => s + g.score, 0) || 1;
  const raw = top.map(g => ({ slug: g.slug, exact: (g.score / sum) * total }));
  const counts = raw.map(r => ({ slug: r.slug, count: Math.max(1, Math.floor(r.exact)), rem: r.exact % 1 }));
  let assigned = counts.reduce((s, c) => s + c.count, 0);
  // Largest remainder up; largest count down — until we hit the budget exactly.
  const byRem = [...counts].sort((a, b) => b.rem - a.rem);
  for (let i = 0; assigned < total; i = (i + 1) % byRem.length, assigned++) byRem[i].count++;
  const byCount = [...counts].sort((a, b) => b.count - a.count);
  for (let i = 0; assigned > total; i = (i + 1) % byCount.length) {
    if (byCount[i].count > 1) { byCount[i].count--; assigned--; }
  }
  return counts.map(({ slug, count }) => ({ slug, count }));
}

export function scoreCandidate(
  candidate: TapeCandidate,
  genreScore: number,
  artistCountElsewhere: number,
): number {
  return CHANNEL_WEIGHT[candidate.why] * genreScore * 0.5 ** artistCountElsewhere;
}

const normArtist = (s: string) => s.trim().toLowerCase();
const songKey = (t: TapeCandidate) => `${normArtist(t.artist)}|${t.title.trim().toLowerCase()}`;

export function assembleTape(
  citySlug: string,
  genres: CityGenre[],
  candidatesByGenre: Record<string, TapeCandidate[]>,
  artistCountsElsewhere: Record<string, number>,
  opts: TapeOptions = {},
): CityTape {
  const { total = 20, maxGenres = 8, maxPerArtist = 2, seed = 1 } = opts;
  const rng = mulberry32(seed);
  const sourced = genres.filter(g => (candidatesByGenre[g.slug] ?? []).some(c => c.previewUrl));
  const budget = allocateBudget(sourced, total, maxGenres);
  const scoreOf = new Map(genres.map(g => [g.slug, g.score]));

  const seenSongs = new Set<string>();
  const artistUse = new Map<string, number>();
  const tracks: TapeTrack[] = [];

  const takeFrom = (slug: string, want: number): number => {
    const ranked = (candidatesByGenre[slug] ?? [])
      .filter(c => c.previewUrl)
      .map(c => ({
        c,
        // seeded micro-jitter breaks ties reproducibly without disturbing real ordering
        s: scoreCandidate(c, scoreOf.get(slug) ?? 0, artistCountsElsewhere[normArtist(c.artist)] ?? 0) + rng() * 1e-6,
      }))
      .sort((a, b) => b.s - a.s);
    let taken = 0;
    for (const { c } of ranked) {
      if (taken >= want) break;
      const artist = normArtist(c.artist);
      if (seenSongs.has(songKey(c)) || (artistUse.get(artist) ?? 0) >= maxPerArtist) continue;
      seenSongs.add(songKey(c));
      artistUse.set(artist, (artistUse.get(artist) ?? 0) + 1);
      tracks.push({ ...c, genreSlug: slug });
      taken++;
    }
    return taken;
  };

  // First pass: fill each genre chapter to its budget; track shortfalls.
  let shortfall = 0;
  for (const b of budget) shortfall += b.count - takeFrom(b.slug, b.count);
  // Spill pass: unused slots go to the strongest genres that still have depth.
  for (const b of budget) {
    if (shortfall <= 0) break;
    shortfall -= takeFrom(b.slug, shortfall);
  }
  return { citySlug, seed, tracks };
}


/**
 * Fallback City Tape, built from the city's own genre preview clips.
 *
 * A generated tape is better — real tracks, multiple per genre — but there is
 * only one for a handful of cities, and Deezer's signed preview urls expire
 * minutes after the build. Rather than leave the other ~300 cities with no
 * tape at all, assemble one from what the bundled dataset always has: each
 * genre's example track and its unsigned Spotify preview, which never expires.
 *
 * Ordered by affinity like a generated tape, and city-specific by construction
 * — 309 of the 314 cities have a top genre no other city shares.
 */
export function cityTapeFromGenres(city: City, total = 20): CityTape {
  const tracks: TapeTrack[] = [];
  for (const g of city.genres) {
    if (tracks.length >= total) break;
    if (!g.previewUrl) continue;
    const ex = parseExample(g.example);
    tracks.push({
      title: ex?.title ?? g.name,
      artist: ex?.artist ?? 'Unknown artist',
      previewUrl: g.previewUrl,
      deezerUrl: null,
      cover: null,
      genreSlug: g.slug,
      why: 'preview',
    });
  }
  return { citySlug: city.slug, seed: 0, tracks };
}
