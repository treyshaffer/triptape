import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { buildJourney } from './journey';
import { buildTripMix } from './comboPlaylist';
import type { City, CityGenre, GenreInfo } from './types';

const realCities: City[] = JSON.parse(readFileSync('public/data/cities.json', 'utf8'));
const realGenres: Record<string, GenreInfo> = JSON.parse(readFileSync('public/data/genres.json', 'utf8'));
const cityOf = (slug: string) => realCities.find(c => c.slug === slug)!;

const transits = (items: ReturnType<typeof buildJourney>) =>
  items.filter(i => i.kind === 'transit').map(i => (i.kind === 'transit' ? i.transit : never()));
const never = (): never => { throw new Error('unreachable'); };

describe('buildJourney (real data)', () => {
  const legs = [cityOf('paris'), cityOf('amsterdam'), cityOf('berlin')];

  it('is deterministic under (seed, lens)', () => {
    const a = buildJourney(legs, realGenres, {}, {}, { seed: 3 });
    const b = buildJourney(legs, realGenres, {}, {}, { seed: 3 });
    expect(a).toEqual(b);
  });

  it('mix portion is bit-identical to plain buildTripMix', () => {
    const opts = { seed: 7 };
    const journey = buildJourney(legs, realGenres, {}, {}, opts);
    const mixStops = journey.filter(i => i.kind === 'stop').map(i => (i.kind === 'stop' ? i.stop : never()));
    expect(mixStops).toEqual(buildTripMix(legs, realGenres, {}, opts));
  });

  it('never repeats a genre across the whole journey and every transit is playable', () => {
    const journey = buildJourney(legs, realGenres, {}, {}, { seed: 1 });
    const slugs = journey.map(i => (i.kind === 'stop' ? i.stop.genre.slug : i.transit.genreSlug));
    expect(new Set(slugs).size).toBe(slugs.length);
    for (const t of transits(journey)) {
      expect(t.previewUrl).toMatch(/^https:\/\//);
      expect(t.t).toBeGreaterThan(0);
      expect(t.t).toBeLessThan(1);
    }
  });

  it('transit count scales with seam distance (near pair <= far pair)', () => {
    const near = transits(buildJourney([cityOf('paris'), cityOf('amsterdam')], realGenres, {}, {}, { seed: 1 }));
    const far = transits(buildJourney([cityOf('paris'), cityOf('nashville')], realGenres, {}, {}, { seed: 1 }));
    expect(near.length).toBeGreaterThan(0);
    expect(near.length).toBeLessThanOrEqual(far.length);
    expect(far.length).toBeGreaterThanOrEqual(3);
  });

  it('single-leg trip has zero transit', () => {
    expect(transits(buildJourney([cityOf('paris')], realGenres, {}, {}, { seed: 1 }))).toHaveLength(0);
  });
});

// ---- lens-aware snapping (toy embedding) ----
const genre = (slug: string, score: number): CityGenre => ({
  slug, name: slug, score, color: '#888888', previewUrl: `https://p/${slug}`, example: null, popularity: null,
});
const toyCity = (slug: string, genres: CityGenre[]): City => ({
  name: slug, slug, fullName: slug, region: '', country: 'X', genres,
});
const gi = (x: number, y: number): GenreInfo => ({ name: 'g', color: '#888888', x, y, popularity: 1, previewUrl: 'https://p/x', example: '' });
// Cities at x=0 and x=1000; midline genres at x≈500: one rock, one electronic.
const TOY_G: Record<string, GenreInfo> = {
  a1: gi(0, 0), b1: gi(1000, 0), b2: gi(1010, 0),
  midrock: gi(340, 10), midrock2: gi(660, 10), midelec: gi(500, -10), farlens: gi(500, 5000),
};
Object.entries(TOY_G).forEach(([slug, g]) => (g.name = slug, g.previewUrl = `https://p/${slug}`));
const TOY_SUPERS = { a1: 'pop', b1: 'pop', b2: 'pop', midrock: 'rock', midrock2: 'rock', midelec: 'electronic', farlens: 'world' };
const toyLegs = [toyCity('A', [genre('a1', 0.9)]), toyCity('B', [genre('b1', 0.9), genre('b2', 0.5)])];

describe('buildJourney lens snapping (toy)', () => {
  it('respects the lens when an in-lens genre is within radius', () => {
    const t = transits(buildJourney(toyLegs, TOY_G, {}, TOY_SUPERS, { seed: 1, lens: ['rock'], supers: TOY_SUPERS }));
    expect(t.length).toBeGreaterThan(0);
    expect(t.every(x => TOY_SUPERS[x.genreSlug as keyof typeof TOY_SUPERS] === 'rock')).toBe(true);
  });

  it('falls back to unfiltered snapping when the lens has nothing within radius', () => {
    const t = transits(buildJourney(toyLegs, TOY_G, {}, TOY_SUPERS, { seed: 1, lens: ['world'], supers: TOY_SUPERS }));
    expect(t.length).toBeGreaterThan(0); // farlens (5000 away) is out of radius -> unfiltered pool
    expect(t.every(x => x.genreSlug !== 'farlens')).toBe(true);
  });
});
