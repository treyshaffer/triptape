import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { buildTripMix } from '../comboPlaylist.ts';
import { indexData } from '../data.ts';
import { SUPER_GENRES } from '../superGenres.ts';
import type { City, GenreInfo } from '../types';

/**
 * QA-CORE: Taste Lens + taste translation, and how they compose with the
 * revisited-city fix — the two features touch the same candidate list.
 */

const cities: City[] = JSON.parse(readFileSync('public/data/cities.json', 'utf8'));
const genreMap: Record<string, GenreInfo> = JSON.parse(readFileSync('public/data/genres.json', 'utf8'));
const rawPlaylists = JSON.parse(readFileSync('public/data/playlists.json', 'utf8'));
const data = indexData(cities, genreMap, rawPlaylists);
const by = (slug: string) => data.cityBySlug.get(slug)!;
const ALL_SUPERS = SUPER_GENRES.map(s => s.id);

const mix = (legs: City[], opts: Record<string, unknown> = {}) =>
  buildTripMix(legs, data.genres, data.playlists, { seed: 1, ...opts });
const withLens = (legs: City[], lens: string[], opts: Record<string, unknown> = {}) =>
  mix(legs, { lens, supers: data.supers, ...opts });

const DEMO = [by('paris'), by('amsterdam'), by('berlin')];

describe('super-genre classification', () => {
  it('labels every genre in the map with exactly one known super', () => {
    const ids = new Set(ALL_SUPERS);
    const slugs = Object.keys(genreMap);
    expect(slugs.length).toBe(6291);
    for (const slug of slugs) {
      const s = data.supers[slug];
      expect(s, `${slug} has no super-genre`).toBeTruthy();
      expect(ids.has(s), `${slug} -> unknown super "${s}"`).toBe(true);
    }
  });

  it('is deterministic across runs', () => {
    const again = indexData(cities, genreMap, rawPlaylists).supers;
    expect(again).toEqual(data.supers);
  });

  it('uses every super for something', () => {
    const used = new Set(Object.values(data.supers));
    for (const id of ALL_SUPERS) expect(used.has(id), `super "${id}" labels nothing`).toBe(true);
  });
});

describe('taste lens', () => {
  it('leaves the mix untouched when no lens is set or the lens is empty', () => {
    expect(withLens(DEMO, [])).toEqual(mix(DEMO));
    expect(mix(DEMO, { supers: data.supers })).toEqual(mix(DEMO));
  });

  it('is a no-op when the lens selects everything', () => {
    const all = withLens(DEMO, ALL_SUPERS);
    expect(all.map(s => s.genre.slug)).toEqual(mix(DEMO).map(s => s.genre.slug));
    expect(all.every(s => !s.via), 'nothing should be translated when every super is in-lens').toBe(true);
  });

  it('never empties a chapter, whichever single super is chosen', () => {
    for (const id of ALL_SUPERS) {
      const stops = withLens(DEMO, [id]);
      DEMO.forEach((city, i) => {
        expect(stops.filter(s => s.legIndex === i).length, `lens "${id}" starved ${city.slug}`).toBe(5);
      });
    }
  });

  it('prefers in-lens genres and marks only the gap-fills as translated', () => {
    for (const id of ALL_SUPERS) {
      const stops = withLens(DEMO, [id]);
      for (const s of stops) {
        const inLens = data.supers[s.genre.slug] === id;
        if (s.via === 'translated') {
          expect(inLens, `${s.genre.slug} is in-lens but flagged translated`).toBe(false);
        } else {
          expect(inLens, `${s.genre.slug} is out-of-lens but not flagged translated`).toBe(true);
        }
      }
    }
  });

  it('keeps every engine invariant under a lens', () => {
    for (const id of ALL_SUPERS) {
      for (const seed of [1, 5]) {
        const stops = withLens(DEMO, [id], { seed });
        const order = stops.map(s => s.legIndex);
        expect(order, `lens ${id}`).toEqual([...order].sort((a, b) => a - b));
        const slugs = stops.map(s => s.genre.slug);
        expect(new Set(slugs).size, `lens ${id} repeats a genre`).toBe(slugs.length);
        DEMO.forEach((_, i) => {
          const chapter = stops.filter(s => s.legIndex === i);
          expect(chapter.filter(s => s.isBridge).length).toBeLessThanOrEqual(i === 0 ? 0 : 1);
        });
      }
    }
  });

  it('is reproducible per seed under every lens', () => {
    for (const id of ALL_SUPERS) {
      expect(withLens(DEMO, [id], { seed: 7 })).toEqual(withLens(DEMO, [id], { seed: 7 }));
    }
  });

  it('still remixes under a lens the cities are rich in', () => {
    // Taste translation is deterministic by design ("closest-first IS the
    // semantics, no RNG"), so remix variety comes only from the seeded draw
    // over in-lens candidates. A lens with plenty of native matches must still
    // vary; see the QA-BUGS note for the narrow-lens case, where it cannot.
    const richness = (id: string) =>
      Math.min(...DEMO.map(c => c.genres.filter(g => data.supers[g.slug] === id).length));
    const rich = ALL_SUPERS.filter(id => richness(id) >= 3);
    expect(rich.length, 'no lens is rich enough on the demo route to test remix').toBeGreaterThan(0);
    for (const id of rich) {
      const sets = [1, 2, 3, 4, 5, 6].map(seed => withLens(DEMO, [id], { seed }).map(s => s.genre.slug).join('|'));
      expect(new Set(sets).size, `lens "${id}" never varies across seeds`).toBeGreaterThan(1);
    }
  });

  it('goes fully deterministic exactly when translation dominates the chapter', () => {
    // Pins the cause, so the day this changes it is a deliberate change.
    for (const id of ALL_SUPERS) {
      const stops = withLens(DEMO, [id], { seed: 1 });
      const translatedShare = stops.filter(s => s.via === 'translated').length / stops.length;
      const distinct = new Set([1, 2, 3, 4, 5, 6, 7, 8]
        .map(seed => withLens(DEMO, [id], { seed }).map(s => s.genre.slug).join('|'))).size;
      if (distinct === 1) {
        expect(translatedShare, `lens "${id}" is frozen but barely translated`).toBeGreaterThan(0.5);
      }
    }
  });
});

describe('taste lens composed with a revisited city', () => {
  const ROUND_TRIP = [by('paris'), by('berlin'), by('paris')];

  it('still gives the return visit a full, distinct chapter', () => {
    for (const id of ALL_SUPERS) {
      const stops = withLens(ROUND_TRIP, [id]);
      ROUND_TRIP.forEach((_, i) => {
        expect(stops.filter(s => s.legIndex === i).length, `lens "${id}" leg ${i}`).toBe(5);
      });
      const slugs = stops.map(s => s.genre.slug);
      expect(new Set(slugs).size, `lens "${id}" repeats a genre across the round trip`).toBe(slugs.length);
    }
  });

  it('does not let a translated genre reappear on the return visit', () => {
    // spent.add runs after translation precisely so this holds.
    for (const id of ALL_SUPERS) {
      const stops = withLens(ROUND_TRIP, [id]);
      const translated = stops.filter(s => s.via === 'translated').map(s => s.genre.slug);
      expect(new Set(translated).size, `lens "${id}" repeats a translated genre`).toBe(translated.length);
    }
  });
});
