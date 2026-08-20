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

// ---- Taste Lens in the Trip Mix ----
const genre = (slug: string, score: number): CityGenre => ({
  slug, name: slug, score, color: '#888888', previewUrl: `https://p/${slug}`, example: null, popularity: null,
});
const city = (slug: string, genres: CityGenre[]): City => ({
  name: slug, slug, fullName: slug, region: '', country: 'X', genres,
});
const G: Record<string, GenreInfo> = Object.fromEntries(
  ['r1', 'r2', 'r3', 'e1', 'e2'].map((s, i) => [s, { name: s, color: '#888888', x: i, y: 0, popularity: 1, previewUrl: `https://p/${s}`, example: '' }]),
);
const TOY_SUPERS = { r1: 'rock', r2: 'rock', r3: 'rock', e1: 'electronic', e2: 'electronic' };
const mixed = city('mixed', [genre('e1', 0.9), genre('r1', 0.8), genre('e2', 0.7), genre('r2', 0.6), genre('r3', 0.5)]);
const electroOnly = city('electro', [genre('e1', 0.9), genre('e2', 0.7)]);

describe('ComboOptions.lens', () => {
  it('keeps only in-lens genres when a leg has enough of them', () => {
    const stops = buildTripMix([mixed], G, {}, { seed: 1, lens: ['rock'], supers: TOY_SUPERS });
    expect(stops.length).toBeGreaterThan(0);
    expect(stops.every(s => TOY_SUPERS[s.genre.slug as keyof typeof TOY_SUPERS] === 'rock')).toBe(true);
  });

  it('falls back to the full pool when <2 candidates match — never an empty chapter', () => {
    const stops = buildTripMix([electroOnly], G, {}, { seed: 1, lens: ['rock'], supers: TOY_SUPERS });
    expect(stops.length).toBeGreaterThan(0); // electro city still plays, unlensed
    expect(stops.some(s => s.genre.slug.startsWith('e'))).toBe(true);
  });

  it('undefined and empty lens are bit-for-bit identical to no lens', () => {
    const base = buildTripMix([mixed, electroOnly], G, {}, { seed: 9 });
    expect(buildTripMix([mixed, electroOnly], G, {}, { seed: 9, lens: undefined, supers: TOY_SUPERS })).toEqual(base);
    expect(buildTripMix([mixed, electroOnly], G, {}, { seed: 9, lens: [], supers: TOY_SUPERS })).toEqual(base);
    expect(buildTripMix([mixed, electroOnly], G, {}, { seed: 9, lens: ['rock'] })).toEqual(base); // no supers -> lens inert
  });

  it('is deterministic under (seed, lens)', () => {
    const a = buildTripMix([mixed], G, {}, { seed: 4, lens: ['rock'], supers: TOY_SUPERS });
    const b = buildTripMix([mixed], G, {}, { seed: 4, lens: ['rock'], supers: TOY_SUPERS });
    expect(a).toEqual(b);
  });
});
