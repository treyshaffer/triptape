import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { buildTripMix } from './comboPlaylist';
import { SUPER_GENRES, classifySuperGenres } from './superGenres';
import type { City, CityGenre, GenreInfo } from './types';

const realGenres: Record<string, GenreInfo> = JSON.parse(readFileSync('public/data/genres.json', 'utf8'));
const supers = classifySuperGenres(realGenres);
const ids = new Set(SUPER_GENRES.map(s => s.id));

describe('classifySuperGenres', () => {
  it('labels every one of the 6,291 genres with a known super', () => {
    expect(Object.keys(supers)).toHaveLength(Object.keys(realGenres).length);
    for (const v of Object.values(supers)) expect(ids.has(v)).toBe(true);
  });

  it('keyword pass: sanity classifications', () => {
    expect(supers['indierock']).toBe('rock');
    expect(supers['germantechno']).toBe('electronic');
    expect(supers['ukdrill']).toBe('hiphop');
    expect(supers['rbfrancais']).toBe('rnb');
  });

  it('kNN pass: keyword-less genres get a stable propagated label', () => {
    // 'chanson' has no keyword on purpose — it must be labeled via its
    // neighborhood in the embedding, identically on every run.
    expect(supers['chanson']).toBeTruthy();
    expect(ids.has(supers['chanson'])).toBe(true);
    expect(classifySuperGenres(realGenres)['chanson']).toBe(supers['chanson']);
  });
});

// ---- Taste Lens + taste translation in the Trip Mix ----
const genre = (slug: string, score: number): CityGenre => ({
  slug, name: slug, score, color: '#888888', previewUrl: `https://p/${slug}`, example: null, popularity: null,
});
const city = (slug: string, genres: CityGenre[]): City => ({
  name: slug, slug, fullName: slug, region: '', country: 'X', genres,
});
// rock cluster near origin; electronic genres marching away from it.
const G: Record<string, GenreInfo> = Object.fromEntries(
  Object.entries({ r1: 0, r2: 10, e1: 100, e2: 200, e3: 300 }).map(([s, x]) => [
    s, { name: s, color: '#888888', x, y: 0, popularity: 1, previewUrl: `https://p/${s}`, example: '' },
  ]),
);
const TOY_SUPERS = { r1: 'rock', r2: 'rock', e1: 'electronic', e2: 'electronic', e3: 'electronic' };
const electroOnly = city('electro', [genre('e3', 0.9), genre('e2', 0.7), genre('e1', 0.5)]);
const mixed = city('mixed', [genre('r1', 0.9), genre('e1', 0.8), genre('e2', 0.6)]);

describe('ComboOptions.lens with taste translation', () => {
  it('a city with zero native matches still fills a full chapter, all translated, closest-first', () => {
    const stops = buildTripMix([electroOnly], G, {}, { seed: 1, perLegLimit: 3, lens: ['rock'], supers: TOY_SUPERS });
    expect(stops).toHaveLength(3);
    expect(stops.every(s => s.via === 'translated')).toBe(true);
    // lensDistance order e1 < e2 < e3 beats the city's own score order (e3 highest).
    expect(stops.map(s => s.genre.slug)).toEqual(['e1', 'e2', 'e3']);
  });

  it('mixed case: native picks first (sampled as before), gaps translated', () => {
    const stops = buildTripMix([mixed], G, {}, { seed: 1, perLegLimit: 3, lens: ['rock'], supers: TOY_SUPERS });
    expect(stops.map(s => s.genre.slug)).toEqual(['r1', 'e1', 'e2']);
    expect(stops[0].via).toBeUndefined();
    expect(stops.slice(1).every(s => s.via === 'translated')).toBe(true);
  });

  it('is deterministic under (seed, lens)', () => {
    const a = buildTripMix([mixed, electroOnly], G, {}, { seed: 4, lens: ['rock'], supers: TOY_SUPERS });
    const b = buildTripMix([mixed, electroOnly], G, {}, { seed: 4, lens: ['rock'], supers: TOY_SUPERS });
    expect(a).toEqual(b);
  });

  it('undefined and empty lens are bit-for-bit identical to no lens, with no via flags', () => {
    const base = buildTripMix([mixed, electroOnly], G, {}, { seed: 9 });
    expect(base.every(s => !('via' in s))).toBe(true);
    expect(buildTripMix([mixed, electroOnly], G, {}, { seed: 9, lens: undefined, supers: TOY_SUPERS })).toEqual(base);
    expect(buildTripMix([mixed, electroOnly], G, {}, { seed: 9, lens: [], supers: TOY_SUPERS })).toEqual(base);
    expect(buildTripMix([mixed, electroOnly], G, {}, { seed: 9, lens: ['rock'] })).toEqual(base); // no supers -> lens inert
  });
});

describe('lensDistance', () => {
  it('is 0 for in-lens genres and nearest-member distance otherwise', async () => {
    const { lensDistance, lensMembers } = await import('./superGenres');
    const members = lensMembers(['rock'], TOY_SUPERS, G);
    expect(lensDistance('r1', ['rock'], TOY_SUPERS, G, members)).toBe(0);
    expect(lensDistance('e1', ['rock'], TOY_SUPERS, G, members)).toBe(90); // e1(100) -> r2(10)
    expect(lensDistance('e1', ['jazz'], TOY_SUPERS, G)).toBe(Infinity); // no members
  });
});
