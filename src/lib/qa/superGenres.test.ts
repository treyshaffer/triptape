import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { SUPER_GENRES, classifySuperGenres, lensDistance, lensMembers } from '../superGenres.ts';
import type { GenreInfo } from '../types';

/**
 * QA-CORE: the Taste Lens taxonomy. `lensDistance` drives taste translation —
 * which genre fills a gap when a city has too few in-lens matches — so it runs
 * on the demo path every time a lens is active.
 */

const genreMap: Record<string, GenreInfo> = JSON.parse(readFileSync('public/data/genres.json', 'utf8'));
const supers = classifySuperGenres(genreMap);
const IDS = SUPER_GENRES.map(s => s.id);

const gi = (x: number, y: number, name = 'g'): GenreInfo =>
  ({ name, color: '#888888', x, y, popularity: 1, previewUrl: 'https://p/x', example: 'A "B"' });

describe('SUPER_GENRES table', () => {
  it('has unique ids and labels, and no empty keyword list', () => {
    expect(new Set(IDS).size).toBe(IDS.length);
    expect(new Set(SUPER_GENRES.map(s => s.label)).size).toBe(SUPER_GENRES.length);
    for (const s of SUPER_GENRES) {
      expect(s.keywords.length, `${s.id} has no keywords`).toBeGreaterThan(0);
      for (const kw of s.keywords) expect(kw, `${s.id}`).toBe(kw.toLowerCase());
    }
  });
});

describe('classifySuperGenres', () => {
  it('labels every genre with a known super', () => {
    const known = new Set(IDS);
    for (const slug of Object.keys(genreMap)) {
      expect(known.has(supers[slug]), `${slug} -> "${supers[slug]}"`).toBe(true);
    }
  });

  it('is deterministic', () => {
    expect(classifySuperGenres(genreMap)).toEqual(supers);
  });

  it('honours the declared keyword precedence', () => {
    // 'pop punk' must hit rock's 'punk' before pop's 'pop'.
    const map = { pp: gi(0, 0, 'pop punk'), sr: gi(1, 1, 'soul rap'), tec: gi(2, 2, 'german techno') };
    const out = classifySuperGenres(map);
    expect(out.pp).toBe('rock');
    expect(out.sr, 'rnb is declared before hiphop').toBe('rnb');
    expect(out.tec).toBe('electronic');
  });

  it('falls back to kNN for names no keyword matches', () => {
    // 'zzqq' has no keyword; its neighbours are all jazz, so it should follow.
    const map: Record<string, GenreInfo> = {
      j1: gi(0, 0, 'jazz'), j2: gi(1, 0, 'bebop'), j3: gi(0, 1, 'swing'),
      far: gi(9000, 9000, 'techno'),
      zzqq: gi(1, 1, 'zzqq'),
    };
    expect(classifySuperGenres(map, 3).zzqq).toBe('jazz');
  });

  it('never throws on an empty or keyword-less map', () => {
    expect(classifySuperGenres({})).toEqual({});
    const out = classifySuperGenres({ a: gi(0, 0, 'zzqq'), b: gi(1, 1, 'xxyy') });
    for (const id of Object.values(out)) expect(IDS).toContain(id);
  });

  it('spreads the 6,291 genres across every super without one swallowing the map', () => {
    const counts = new Map<string, number>();
    for (const id of Object.values(supers)) counts.set(id, (counts.get(id) ?? 0) + 1);
    for (const id of IDS) expect(counts.get(id) ?? 0, `super "${id}" is empty`).toBeGreaterThan(0);
    const total = Object.keys(supers).length;
    const biggest = Math.max(...counts.values());
    expect(biggest / total, `one super holds ${biggest}/${total} of all genres`).toBeLessThan(0.5);
  });
});

describe('lensMembers', () => {
  it('returns the embedding points of every genre in the lens', () => {
    const members = lensMembers(['electronic'], supers, genreMap);
    const expected = Object.keys(genreMap).filter(s => supers[s] === 'electronic').length;
    expect(members).toHaveLength(expected);
    for (const m of members) expect(Number.isFinite(m.x) && Number.isFinite(m.y)).toBe(true);
  });

  it('unions across several supers and returns nothing for an empty lens', () => {
    const a = lensMembers(['electronic'], supers, genreMap).length;
    const b = lensMembers(['jazz'], supers, genreMap).length;
    expect(lensMembers(['electronic', 'jazz'], supers, genreMap)).toHaveLength(a + b);
    expect(lensMembers([], supers, genreMap)).toEqual([]);
    expect(lensMembers(['nope'], supers, genreMap)).toEqual([]);
  });
});

describe('lensDistance', () => {
  const map = { a: gi(0, 0, 'techno'), b: gi(3, 4, 'jazz'), c: gi(30, 40, 'zzqq') };
  const s = { a: 'electronic', b: 'jazz', c: 'pop' };

  it('is zero for a genre already inside the lens', () => {
    expect(lensDistance('a', ['electronic'], s, map)).toBe(0);
    expect(lensDistance('a', ['electronic', 'jazz'], s, map)).toBe(0);
  });

  it('measures euclidean distance to the nearest lens member', () => {
    expect(lensDistance('b', ['electronic'], s, map)).toBeCloseTo(5, 9);
    expect(lensDistance('c', ['electronic'], s, map)).toBeCloseTo(50, 9);
  });

  it('takes the nearest when the lens spans several supers', () => {
    expect(lensDistance('c', ['electronic', 'jazz'], s, map)).toBeCloseTo(45, 9);
  });

  it('is Infinity when the lens has no members or the genre is unknown', () => {
    expect(lensDistance('b', ['nope'], s, map)).toBe(Infinity);
    expect(lensDistance('missing', ['electronic'], s, map)).toBe(Infinity);
    expect(lensDistance('b', [], s, map)).toBe(Infinity);
  });

  it('gives the same answer with and without a precomputed member list', () => {
    const members = lensMembers(['electronic'], s, map);
    for (const slug of ['a', 'b', 'c']) {
      expect(lensDistance(slug, ['electronic'], s, map, members))
        .toBe(lensDistance(slug, ['electronic'], s, map));
    }
  });

  it('ranks real genres sensibly against a real lens', () => {
    // Every genre is either in-lens (0) or a finite distance away — nothing
    // should be unreachable, or taste translation would have nothing to pick.
    const members = lensMembers(['electronic'], supers, genreMap);
    let infinite = 0;
    for (const slug of Object.keys(genreMap)) {
      const d = lensDistance(slug, ['electronic'], supers, genreMap, members);
      if (!Number.isFinite(d)) infinite++;
      expect(d).toBeGreaterThanOrEqual(0);
    }
    expect(infinite, 'some genres are unreachable from the electronic lens').toBe(0);
  });
});
