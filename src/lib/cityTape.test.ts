import { describe, expect, it } from 'vitest';
import { allocateBudget, assembleTape, parseExample, scoreCandidate, type TapeCandidate } from './cityTape';
import type { CityGenre } from './types';

const genre = (slug: string, score: number): CityGenre => ({
  slug, name: slug, score, color: '#888888', previewUrl: null, example: null, popularity: null,
});
const cand = (artist: string, title: string, why: TapeCandidate['why'] = 'exemplar'): TapeCandidate => ({
  title, artist, previewUrl: `https://p/${artist}-${title}`, deezerUrl: null, cover: null, genreSlug: '', why,
});
const pool = (n: number, prefix: string, why: TapeCandidate['why'] = 'exemplar') =>
  Array.from({ length: n }, (_, i) => cand(`${prefix}-artist-${i}`, `song-${i}`, why));

describe('allocateBudget', () => {
  it('splits proportionally, sums to total, gives every genre at least 1', () => {
    const b = allocateBudget([genre('a', 0.9), genre('b', 0.45), genre('c', 0.1)], 20);
    expect(b.reduce((s, x) => s + x.count, 0)).toBe(20);
    expect(b[0].count).toBeGreaterThan(b[1].count);
    expect(b[2].count).toBeGreaterThanOrEqual(1);
  });
  it('caps genres and survives a one-genre city', () => {
    expect(allocateBudget(Array.from({ length: 12 }, (_, i) => genre('g' + i, 1)), 20, 8)).toHaveLength(8);
    expect(allocateBudget([genre('only', 0.4)], 20)).toEqual([{ slug: 'only', count: 20 }]);
  });
});

describe('scoreCandidate', () => {
  it('prefers trusted channels and penalizes artists common elsewhere', () => {
    const g = 0.8;
    expect(scoreCandidate(cand('x', 't', 'exemplar'), g, 0)).toBeGreaterThan(scoreCandidate(cand('x', 't', 'search'), g, 0));
    expect(scoreCandidate(cand('x', 't', 'exemplar'), g, 2)).toBeCloseTo(scoreCandidate(cand('x', 't', 'exemplar'), g, 0) / 4);
  });
});

describe('assembleTape', () => {
  const genres = [genre('big', 0.9), genre('small', 0.3)];
  it('fills chapters in genre order, respects artist cap and dedupe, is deterministic', () => {
    const dupHeavy = [cand('same', 'one'), cand('same', 'two'), cand('same', 'three'), cand('other', 'four'), cand('same', 'one')];
    const t1 = assembleTape('x', genres, { big: dupHeavy, small: pool(3, 's') }, {}, { total: 6, seed: 7 });
    const t2 = assembleTape('x', genres, { big: dupHeavy, small: pool(3, 's') }, {}, { total: 6, seed: 7 });
    expect(t1).toEqual(t2);
    expect(t1.tracks.filter(tr => tr.artist === 'same')).toHaveLength(2); // cap
    const keys = t1.tracks.map(tr => tr.artist + tr.title);
    expect(new Set(keys).size).toBe(keys.length); // dedupe
    expect(t1.tracks[0].genreSlug).toBe('big'); // strongest chapter first
  });
  it('spills unfilled slots from thin genres into deeper ones', () => {
    const t = assembleTape('x', genres, { big: pool(30, 'b'), small: pool(1, 's') }, {}, { total: 10 });
    expect(t.tracks).toHaveLength(10);
    expect(t.tracks.filter(tr => tr.genreSlug === 'big').length).toBeGreaterThanOrEqual(9);
  });
  it('cross-city uniqueness flips who gets picked', () => {
    const rivals = [cand('global-star', 'hit', 'exemplar'), cand('local-hero', 'deep-cut', 'related')];
    const t = assembleTape('x', [genre('g', 0.8)], { g: rivals }, { 'global-star': 3 }, { total: 1 });
    expect(t.tracks[0].artist).toBe('local-hero');
  });
});

describe('parseExample', () => {
  it('parses the everynoise example format', () => {
    expect(parseExample('KeBlack "LAISSE MOI"')).toEqual({ artist: 'KeBlack', title: 'LAISSE MOI' });
    expect(parseExample(null)).toBeNull();
  });
});
