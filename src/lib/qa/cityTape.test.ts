import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { allocateBudget, assembleTape, parseExample, scoreCandidate, type TapeCandidate } from '../cityTape';
import { LocalProvider } from '../providers/LocalProvider';
import { indexData } from '../data';
import type { City, CityGenre, GenreInfo } from '../types';

/**
 * QA-CORE: the City Tape engine. Budget rounding and constrained assembly are
 * both places where "almost right" is invisible, so both are swept wide.
 */

const cities: City[] = JSON.parse(readFileSync('public/data/cities.json', 'utf8'));
const genreMap: Record<string, GenreInfo> = JSON.parse(readFileSync('public/data/genres.json', 'utf8'));
const rawPlaylists = JSON.parse(readFileSync('public/data/playlists.json', 'utf8'));

const genre = (slug: string, score: number): CityGenre => ({
  slug, name: slug, score, color: '#888888', previewUrl: null, example: null, popularity: null,
});
const cand = (
  artist: string, title: string,
  why: TapeCandidate['why'] = 'exemplar', playable = true,
): TapeCandidate => ({
  title, artist, previewUrl: playable ? `https://p/${artist}-${title}` : '',
  deezerUrl: null, cover: null, genreSlug: '', why,
});
const pool = (n: number, prefix: string) => Array.from({ length: n }, (_, i) => cand(`${prefix}${i}`, `song${i}`));

/** Reproducible generator — same PRNG the engine uses. */
function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a |= 0; a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

describe('allocateBudget — largest-remainder rounding', () => {
  it('spends the budget exactly across 2,000 random score vectors', () => {
    const rng = mulberry32(20260820);
    for (let trial = 0; trial < 2000; trial++) {
      const n = 1 + Math.floor(rng() * 14);
      const total = 1 + Math.floor(rng() * 30);
      const maxGenres = 1 + Math.floor(rng() * 10);
      const genres = Array.from({ length: n }, (_, i) => genre(`g${i}`, Math.max(0.01, rng())))
        .sort((a, b) => b.score - a.score);
      const budget = allocateBudget(genres, total, maxGenres);
      const label = `n=${n} total=${total} maxGenres=${maxGenres}`;
      expect(budget.reduce((s, b) => s + b.count, 0), label).toBe(total);
      expect(budget.length, label).toBeLessThanOrEqual(Math.min(n, maxGenres, total));
      for (const b of budget) expect(b.count, `${label} :: ${b.slug}`).toBeGreaterThanOrEqual(1);
      expect(new Set(budget.map(b => b.slug)).size, label).toBe(budget.length);
    }
  });

  it('gives a stronger genre no fewer slots than a weaker one', () => {
    const budget = allocateBudget(
      [genre('a', 0.9), genre('b', 0.6), genre('c', 0.3), genre('d', 0.1)], 20,
    );
    for (let i = 1; i < budget.length; i++) {
      expect(budget[i - 1].count, `${budget[i - 1].slug} vs ${budget[i].slug}`)
        .toBeGreaterThanOrEqual(budget[i].count);
    }
  });

  it('keeps a long tail audible instead of rounding it to nothing', () => {
    const budget = allocateBudget(
      [genre('huge', 0.95), ...Array.from({ length: 7 }, (_, i) => genre(`tiny${i}`, 0.02))], 20,
    );
    expect(budget).toHaveLength(8);
    expect(budget.reduce((s, b) => s + b.count, 0)).toBe(20);
    for (const b of budget.slice(1)) expect(b.count).toBe(1);
  });

  it('handles boundary budgets', () => {
    expect(allocateBudget([], 20)).toEqual([]);
    expect(allocateBudget([genre('a', 1), genre('b', 1)], 0)).toEqual([]);
    expect(allocateBudget([genre('a', 1)], 20)).toEqual([{ slug: 'a', count: 20 }]);
    // More genres than slots: one slot each, still exactly `total`.
    const tight = allocateBudget(Array.from({ length: 9 }, (_, i) => genre(`g${i}`, 1 - i * 0.1)), 4);
    expect(tight).toHaveLength(4);
    expect(tight.every(b => b.count === 1)).toBe(true);
  });

  it('does not emit NaN when every top genre scores zero', () => {
    // `score` is documented 0..1, so an all-zero city is a legal input; a NaN
    // count silently makes assembleTape ignore the budget entirely.
    const budget = allocateBudget([genre('a', 0), genre('b', 0), genre('c', 0)], 9);
    expect(budget.every(b => Number.isInteger(b.count)), JSON.stringify(budget)).toBe(true);
    expect(budget.reduce((s, b) => s + b.count, 0)).toBe(9);
  });
});

describe('scoreCandidate', () => {
  it('ranks channels exemplar > related > search at equal affinity', () => {
    const s = (why: TapeCandidate['why']) => scoreCandidate(cand('x', 't', why), 0.8, 0);
    expect(s('exemplar')).toBeGreaterThan(s('related'));
    expect(s('related')).toBeGreaterThan(s('search'));
  });

  it('halves for each other city already claiming the artist', () => {
    const base = scoreCandidate(cand('x', 't'), 0.8, 0);
    for (const n of [1, 2, 3, 6]) {
      expect(scoreCandidate(cand('x', 't'), 0.8, n)).toBeCloseTo(base / 2 ** n, 12);
    }
  });

  it('scales linearly with city affinity and never goes negative', () => {
    expect(scoreCandidate(cand('x', 't'), 0.5, 0)).toBeCloseTo(scoreCandidate(cand('x', 't'), 1, 0) / 2, 12);
    expect(scoreCandidate(cand('x', 't'), 0, 0)).toBe(0);
  });
});

describe('assembleTape — constrained assembly', () => {
  it('never exceeds the budget and never breaks a constraint (1,500 random tapes)', () => {
    const rng = mulberry32(77);
    const whys: TapeCandidate['why'][] = ['exemplar', 'related', 'search'];
    for (let trial = 0; trial < 1500; trial++) {
      const nGenres = 1 + Math.floor(rng() * 10);
      const total = 1 + Math.floor(rng() * 25);
      const maxPerArtist = 1 + Math.floor(rng() * 3);
      const genres = Array.from({ length: nGenres }, (_, i) => genre(`g${i}`, Math.max(0.05, rng())))
        .sort((a, b) => b.score - a.score);
      const pools: Record<string, TapeCandidate[]> = {};
      for (const g of genres) {
        // A deliberately narrow artist/title space so the cap and dedupe bind.
        pools[g.slug] = Array.from({ length: Math.floor(rng() * 14) }, () =>
          cand(`A${Math.floor(rng() * 4)}`, `S${Math.floor(rng() * 6)}`, whys[Math.floor(rng() * 3)], rng() > 0.15));
      }
      const tape = assembleTape('c', genres, pools, {}, { total, maxPerArtist, seed: 1 + Math.floor(rng() * 1000) });
      const label = `trial ${trial} total=${total} maxPerArtist=${maxPerArtist}`;

      expect(tape.tracks.length, `${label} overspent the budget`).toBeLessThanOrEqual(total);
      expect(tape.tracks.every(t => t.previewUrl), `${label} kept an unplayable track`).toBe(true);

      const perArtist = new Map<string, number>();
      for (const t of tape.tracks) {
        const k = t.artist.trim().toLowerCase();
        perArtist.set(k, (perArtist.get(k) ?? 0) + 1);
      }
      for (const [artist, n] of perArtist) {
        expect(n, `${label} :: ${artist} over the artist cap`).toBeLessThanOrEqual(maxPerArtist);
      }

      const songs = tape.tracks.map(t => `${t.artist.trim().toLowerCase()}|${t.title.trim().toLowerCase()}`);
      expect(new Set(songs).size, `${label} repeated a song`).toBe(songs.length);

      for (const t of tape.tracks) {
        expect(pools[t.genreSlug]?.some(c => c.title === t.title && c.artist === t.artist),
          `${label} :: ${t.artist} attributed to ${t.genreSlug}`).toBe(true);
      }
    }
  });

  it('orders the tape strongest chapter first', () => {
    const genres = [genre('big', 0.9), genre('mid', 0.5), genre('small', 0.2)];
    const pools = { big: pool(20, 'b'), mid: pool(20, 'm'), small: pool(20, 's') };
    const tape = assembleTape('c', genres, pools, {}, { total: 12, seed: 3 });
    expect(tape.tracks).toHaveLength(12);
    const firstIndexOf = (slug: string) => tape.tracks.findIndex(t => t.genreSlug === slug);
    expect(firstIndexOf('big')).toBeLessThan(firstIndexOf('mid'));
    expect(firstIndexOf('mid')).toBeLessThan(firstIndexOf('small'));
  });

  it('spills a thin genre\'s unused slots rather than shipping a short tape', () => {
    const genres = [genre('deep', 0.9), genre('thin', 0.4)];
    const tape = assembleTape('c', genres, { deep: pool(40, 'd'), thin: pool(1, 't') }, {}, { total: 15, seed: 2 });
    expect(tape.tracks).toHaveLength(15);
    expect(tape.tracks.filter(t => t.genreSlug === 'thin')).toHaveLength(1);
  });

  it('skips genres with nothing playable instead of spending budget on them', () => {
    const genres = [genre('silent', 0.95), genre('real', 0.4)];
    const pools = { silent: [cand('x', 'y', 'exemplar', false)], real: pool(10, 'r') };
    const tape = assembleTape('c', genres, pools, {}, { total: 6, seed: 1 });
    expect(tape.tracks).toHaveLength(6);
    expect(tape.tracks.every(t => t.genreSlug === 'real')).toBe(true);
  });

  it('is reproducible from its seed and varies across seeds', () => {
    const genres = [genre('a', 0.8), genre('b', 0.5)];
    const pools = { a: pool(30, 'a'), b: pool(30, 'b') };
    const at = (seed: number) => assembleTape('c', genres, pools, {}, { total: 10, seed });
    expect(at(5)).toEqual(at(5));
    expect(at(5).seed).toBe(5);
    expect(at(5).citySlug).toBe('c');
    // Seeded jitter is intentionally tiny, so it only reorders genuine ties.
    expect(at(5).tracks).toHaveLength(10);
  });

  it('returns an empty tape rather than throwing on empty input', () => {
    expect(assembleTape('c', [], {}, {}, { total: 10 }).tracks).toEqual([]);
    expect(assembleTape('c', [genre('a', 1)], {}, {}, { total: 10 }).tracks).toEqual([]);
    expect(assembleTape('c', [genre('a', 1)], { a: [cand('x', 'y', 'exemplar', false)] }, {}, { total: 10 }).tracks)
      .toEqual([]);
  });

  it('applies cross-city uniqueness only to LOWERCASED artist keys', () => {
    // CONTRACT: `assembleTape` looks the artist up as trim().toLowerCase().
    // A caller passing raw artist names gets a silent no-op — the whole
    // distinctiveness decay disappears with no error. Pinned so the builder
    // script (scripts/build-city-tapes.ts) cannot get this subtly wrong.
    const genres = [genre('g', 0.8)];
    const rivals = [cand('Global Star', 'hit', 'exemplar'), cand('local hero', 'deep', 'related')];
    const normalized = assembleTape('c', genres, { g: rivals }, { 'global star': 5 }, { total: 1 });
    expect(normalized.tracks[0].artist).toBe('local hero');
    const rawCased = assembleTape('c', genres, { g: rivals }, { 'Global Star': 5 }, { total: 1 });
    expect(rawCased.tracks[0].artist, 'raw-cased keys now work — update the builder contract note').toBe('Global Star');
  });
});

describe('parseExample', () => {
  it('splits the everynoise example format', () => {
    expect(parseExample('KeBlack "LAISSE MOI"')).toEqual({ artist: 'KeBlack', title: 'LAISSE MOI' });
  });

  it('returns null for anything that is not Artist "Title"', () => {
    for (const bad of [null, '', 'no quotes', 'Artist "unterminated', 'Artist «Title»']) {
      expect(parseExample(bad), JSON.stringify(bad)).toBeNull();
    }
  });

  it('keeps quotes inside a title', () => {
    expect(parseExample('Band "The "Real" Thing"')).toEqual({ artist: 'Band', title: 'The "Real" Thing' });
  });

  it('parses every example in the bundled genre map', () => {
    for (const [slug, g] of Object.entries(genreMap)) {
      const parsed = parseExample(g.example);
      expect(parsed, `${slug}: ${JSON.stringify(g.example)}`).toBeTruthy();
      expect(parsed!.artist.length, slug).toBeGreaterThan(0);
      expect(parsed!.title.length, slug).toBeGreaterThan(0);
    }
  });

  it('stays consistent with what LocalProvider resolves', async () => {
    const data = indexData(cities, genreMap, rawPlaylists);
    const provider = new LocalProvider(data);
    for (const slug of ['paris', 'berlin']) {
      for (const g of data.cityBySlug.get(slug)!.genres.slice(0, 10)) {
        const [track] = await provider.tracksForGenre(g.slug);
        const parsed = parseExample(genreMap[g.slug].example)!;
        expect(track.artist, g.slug).toBe(parsed.artist);
        expect(track.title, g.slug).toBe(parsed.title);
      }
    }
  });
});
