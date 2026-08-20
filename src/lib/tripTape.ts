import { parseExample } from './cityTape.ts';
import { mulberry32, weightedPick } from './random.ts';
import type { City, CityTape, GenreInfo, TapeTrack } from './types';

/**
 * Trip Tape: ONE generated playlist for the whole journey, composed from the
 * per-city tapes (real tracks) entirely client-side — no API calls.
 *
 *  1. The track budget splits evenly across legs (largest remainder) — every
 *     city gets its chapter regardless of how loud its scene is.
 *  2. Each leg draws from its City Tape, which is already affinity-ranked and
 *     cross-city-deduplicated; a seeded weighted draw over the top of that
 *     ranking gives remix variety without ever picking junk. Cities whose tape
 *     hasn't been generated fall back to their genre preview clips.
 *  3. Constraints are TRIP-wide: an artist appears at most once on the whole
 *     tape, and no song repeats — a journey should never feel like a loop.
 *  4. Each chapter opens with its track whose genre sits nearest (in the
 *     everynoise embedding) to the genre the previous chapter ended on — the
 *     same bridge idea as the Trip Mix, now over real tracks.
 */

export interface TripTapeEntry {
  track: TapeTrack;
  citySlug: string;
  cityName: string;
  legIndex: number;
  isBridge: boolean;
}

export interface TripTapeOptions {
  total?: number; // default 24
  seed?: number;
}

export function buildTripTape(
  legs: City[],
  tapes: ReadonlyMap<string, CityTape | null>,
  genreMap: Record<string, GenreInfo>,
  opts: TripTapeOptions = {},
): TripTapeEntry[] {
  const { total = 24, seed = 1 } = opts;
  if (legs.length === 0) return [];
  const rng = mulberry32(seed);

  // (1) Even split, remainder to the earliest legs.
  const base = Math.floor(total / legs.length);
  const budgets = legs.map((_, i) => base + (i < total % legs.length ? 1 : 0));

  // (2)+(3) Seeded draw per leg under trip-wide constraints.
  const seenArtists = new Set<string>();
  const seenSongs = new Set<string>();
  const chapters: TapeTrack[][] = legs.map((city, i) => {
    const tapeTracks = tapes.get(city.slug)?.tracks;
    const source: TapeTrack[] = tapeTracks?.length
      ? tapeTracks
      : city.genres
        .filter(g => g.previewUrl)
        .map(g => {
          // `example` is the everynoise `Artist "Title"` string — split it the
          // same way LocalProvider does, so a fallback row reads like a track
          // rather than showing the raw string with the genre as its artist.
          const ex = parseExample(g.example);
          return {
            title: ex?.title ?? g.name,
            artist: ex?.artist ?? 'Unknown artist',
            previewUrl: g.previewUrl!,
            deezerUrl: null,
            cover: null,
            genreSlug: g.slug,
            why: 'preview' as const,
          };
        });
    const pool = source.slice(0, budgets[i] * 2).map((t, rank) => ({ item: { t, rank }, w: 1 / (1 + rank) }));
    const picked: Array<{ t: TapeTrack; rank: number }> = [];
    while (picked.length < budgets[i] && pool.length > 0) {
      const { t, rank } = weightedPick(pool, rng);
      const artist = t.artist.trim().toLowerCase();
      const song = `${artist}|${t.title.trim().toLowerCase()}`;
      if (seenArtists.has(artist) || seenSongs.has(song)) continue;
      seenArtists.add(artist);
      seenSongs.add(song);
      picked.push({ t, rank });
    }
    // Chapters read in the tape's own affinity order, whatever the draw order was.
    return picked.sort((a, b) => a.rank - b.rank).map(p => p.t);
  });

  // (4) Bridge each seam, then flatten.
  const entries: TripTapeEntry[] = [];
  chapters.forEach((chapter, i) => {
    let bridgeIdx = -1;
    const prev = entries[entries.length - 1];
    if (i > 0 && prev && chapter.length > 1) {
      const from = genreMap[prev.track.genreSlug];
      if (from) {
        let best = Infinity;
        chapter.forEach((t, idx) => {
          const g = genreMap[t.genreSlug];
          const d = g ? Math.hypot(g.x - from.x, g.y - from.y) : Infinity;
          if (d < best) { best = d; bridgeIdx = idx; }
        });
        if (bridgeIdx > 0) chapter.unshift(chapter.splice(bridgeIdx, 1)[0]);
      }
    }
    chapter.forEach((t, idx) =>
      entries.push({
        track: t,
        citySlug: legs[i].slug,
        cityName: legs[i].name,
        legIndex: i,
        isBridge: i > 0 && idx === 0 && bridgeIdx !== -1,
      }),
    );
  });
  return entries;
}
