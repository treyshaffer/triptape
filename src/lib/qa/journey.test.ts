import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { buildJourney } from '../journey.ts';
import { buildTripMix } from '../comboPlaylist.ts';
import { indexData } from '../data.ts';
import { SUPER_GENRES } from '../superGenres.ts';
import type { City, GenreInfo, JourneyItem, TransitStop } from '../types';

/**
 * QA-CORE: the Journey Tape, against the real embedding.
 *
 * The engine's headline claim is that buildTripMix is used as a black box —
 * the stop portion must be bit-identical to calling it directly — and that
 * transit stops are always playable and always locatable on the map.
 */

const cities: City[] = JSON.parse(readFileSync('public/data/cities.json', 'utf8'));
const genreMap: Record<string, GenreInfo> = JSON.parse(readFileSync('public/data/genres.json', 'utf8'));
const rawPlaylists = JSON.parse(readFileSync('public/data/playlists.json', 'utf8'));
const data = indexData(cities, genreMap, rawPlaylists);
const by = (slug: string) => data.cityBySlug.get(slug)!;

const ROUTES: City[][] = [
  [by('paris'), by('amsterdam'), by('berlin')],
  [by('paris'), by('nashville')],
  [by('tokyo'), by('seoul'), by('lagos')],
  [by('london-england'), by('saopaulo'), by('mexicocity'), by('reykjavik')],
];

const journey = (legs: City[], opts = {}) =>
  buildJourney(legs, data.genres, data.playlists, data.supers, { seed: 1, ...opts });
const stopsOf = (items: JourneyItem[]) => items.filter(i => i.kind === 'stop').map(i => i.stop);
const transitsOf = (items: JourneyItem[]): TransitStop[] =>
  items.filter(i => i.kind === 'transit').map(i => i.transit);

describe('buildJourney — buildTripMix stays a black box', () => {
  it('reproduces the Trip Mix bit-identically for the same seed', () => {
    for (const legs of ROUTES) {
      for (const seed of [1, 2, 42]) {
        expect(stopsOf(journey(legs, { seed })), `${legs.map(c => c.slug)} seed ${seed}`)
          .toEqual(buildTripMix(legs, data.genres, data.playlists, { seed }));
      }
    }
  });

  it('keeps the mix identical under a lens as well', () => {
    const lens = [SUPER_GENRES[0].id, SUPER_GENRES[1].id];
    for (const legs of ROUTES.slice(0, 2)) {
      const opts = { seed: 3, lens, supers: data.supers };
      expect(stopsOf(journey(legs, opts)))
        .toEqual(buildTripMix(legs, data.genres, data.playlists, opts));
    }
  });

  it('never lets transit snapping shift the mix across seeds', () => {
    for (const seed of [1, 2, 3, 4, 5]) {
      expect(stopsOf(journey(ROUTES[0], { seed })))
        .toEqual(buildTripMix(ROUTES[0], data.genres, data.playlists, { seed }));
    }
  });
});

describe('buildJourney — transit stops are usable by the UI', () => {
  it('are playable, named, coloured and locatable on the embedding', () => {
    for (const legs of ROUTES) {
      for (const t of transitsOf(journey(legs))) {
        expect(t.previewUrl?.startsWith('https://'), `${t.genreSlug} preview`).toBe(true);
        expect(t.name.length, `${t.genreSlug} name`).toBeGreaterThan(0);
        expect(t.color, `${t.genreSlug} color`).toMatch(/^#[0-9a-fA-F]{6}$/);
        // TripMap positions transit via genreMap[genreSlug] — it must resolve.
        const g = genreMap[t.genreSlug];
        expect(g, `${t.genreSlug} missing from the genre map`).toBeTruthy();
        expect(Number.isFinite(g.x) && Number.isFinite(g.y)).toBe(true);
        expect(t.playlistId === null || /^[A-Za-z0-9]{22}$/.test(t.playlistId), `${t.genreSlug} playlistId`).toBe(true);
      }
    }
  });

  it('sit strictly between the seam endpoints, in ascending order', () => {
    for (const legs of ROUTES) {
      const items = journey(legs);
      const bySeam = new Map<string, number[]>();
      for (const t of transitsOf(items)) {
        expect(t.t, `${t.genreSlug} t out of range`).toBeGreaterThan(0);
        expect(t.t).toBeLessThan(1);
        const key = `${t.fromCity}->${t.toCity}`;
        bySeam.set(key, [...(bySeam.get(key) ?? []), t.t]);
      }
      for (const [seam, ts] of bySeam) {
        expect(ts, `${seam} transit positions are not ascending`).toEqual([...ts].sort((a, b) => a - b));
        expect(new Set(ts).size, `${seam} has duplicate positions`).toBe(ts.length);
      }
    }
  });

  it('name the seam they actually bridge', () => {
    for (const legs of ROUTES) {
      const items = journey(legs);
      items.forEach((item, i) => {
        if (item.kind !== 'transit') return;
        const before = stopsOf(items.slice(0, i)).at(-1);
        const after = stopsOf(items.slice(i)).at(0);
        expect(item.transit.fromCity, 'transit fromCity').toBe(before!.citySlug);
        expect(item.transit.toCity, 'transit toCity').toBe(after!.citySlug);
        expect(before!.legIndex).toBeLessThan(after!.legIndex);
      });
    }
  });

  it('appear only at seams, never inside a chapter', () => {
    for (const legs of ROUTES) {
      const items = journey(legs);
      items.forEach((item, i) => {
        if (item.kind !== 'transit') return;
        const before = stopsOf(items.slice(0, i)).at(-1);
        const after = stopsOf(items.slice(i)).at(0);
        expect(before, 'transit before any stop').toBeTruthy();
        expect(after, 'transit after the last stop').toBeTruthy();
      });
    }
  });

  it('caps waypoints per seam and gives every seam at least one', () => {
    for (const legs of ROUTES) {
      const items = journey(legs);
      const counts = new Map<string, number>();
      for (const t of transitsOf(items)) {
        const key = `${t.fromCity}->${t.toCity}`;
        counts.set(key, (counts.get(key) ?? 0) + 1);
      }
      for (const [seam, n] of counts) expect(n, `${seam} waypoints`).toBeLessThanOrEqual(4);
      expect(counts.size, `${legs.map(c => c.slug)} produced no transit at all`).toBe(legs.length - 1);
    }
  });

  it('never reuses a genre already heard anywhere in the journey', () => {
    for (const legs of ROUTES) {
      for (const seed of [1, 2, 7]) {
        const items = journey(legs, { seed });
        const slugs = [
          ...stopsOf(items).map(s => s.genre.slug),
          ...transitsOf(items).map(t => t.genreSlug),
        ];
        expect(new Set(slugs).size, `${legs.map(c => c.slug)} seed ${seed} repeats a genre`).toBe(slugs.length);
      }
    }
  });
});

describe('buildJourney — determinism and the lens', () => {
  it('is reproducible from its seed', () => {
    for (const legs of ROUTES) {
      for (const seed of [1, 8, 500]) {
        expect(journey(legs, { seed })).toEqual(journey(legs, { seed }));
      }
    }
  });

  it('varies transit picks across seeds', () => {
    const picks = [1, 2, 3, 4, 5, 6].map(seed => transitsOf(journey(ROUTES[3], { seed })).map(t => t.genreSlug).join('|'));
    expect(new Set(picks).size, 'transit never varies with the seed').toBeGreaterThan(1);
  });

  it('prefers in-lens transit genres when one is close enough', () => {
    const lens = [SUPER_GENRES[0].id];
    const withLens = transitsOf(journey(ROUTES[0], { seed: 4, lens, supers: data.supers }));
    expect(withLens.length).toBeGreaterThan(0);
    const inLens = withLens.filter(t => data.supers[t.genreSlug] === lens[0]).length;
    expect(inLens, 'lens had no influence on transit selection').toBeGreaterThan(0);
  });

  it('treats an empty lens exactly like no lens', () => {
    expect(journey(ROUTES[0], { seed: 5, lens: [], supers: data.supers }))
      .toEqual(journey(ROUTES[0], { seed: 5 }));
  });
});

describe('buildJourney — edge cases', () => {
  it('returns nothing for an empty itinerary', () => {
    expect(journey([])).toEqual([]);
  });

  it('emits no transit for a single-city trip', () => {
    const items = journey([by('paris')]);
    expect(transitsOf(items)).toEqual([]);
    expect(stopsOf(items).length).toBeGreaterThan(0);
  });

  it('survives an empty genre map without throwing', () => {
    const items = buildJourney(ROUTES[0], {}, data.playlists, data.supers, { seed: 1 });
    expect(transitsOf(items)).toEqual([]);
    expect(stopsOf(items).length).toBeGreaterThan(0);
  });

  it('survives missing supers when a lens is requested', () => {
    const items = buildJourney(ROUTES[0], data.genres, data.playlists, {}, { seed: 1, lens: ['electronic'] });
    expect(items.length).toBeGreaterThan(0);
    for (const t of transitsOf(items)) expect(t.previewUrl.startsWith('https://')).toBe(true);
  });

  it('handles a revisited city on both sides of a seam', () => {
    const items = journey([by('paris'), by('berlin'), by('paris')]);
    expect(transitsOf(items).length).toBeGreaterThanOrEqual(2);
    const slugs = [...stopsOf(items).map(s => s.genre.slug), ...transitsOf(items).map(t => t.genreSlug)];
    expect(new Set(slugs).size).toBe(slugs.length);
  });
});
