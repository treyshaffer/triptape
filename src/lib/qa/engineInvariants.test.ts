import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { buildTripMix } from '../comboPlaylist';
import { indexData, searchCities } from '../data';
import type { City, CityGenre, GenreInfo } from '../types';

/**
 * QA-CORE invariant suite (owned by the QA session — additive only).
 *
 * These probe the engine against the REAL bundled dataset rather than
 * fixtures, so a data regression fails here as loudly as a code regression.
 */

const cities: City[] = JSON.parse(readFileSync('public/data/cities.json', 'utf8'));
const genreMap: Record<string, GenreInfo> = JSON.parse(readFileSync('public/data/genres.json', 'utf8'));
const rawPlaylists = JSON.parse(readFileSync('public/data/playlists.json', 'utf8'));
const data = indexData(cities, genreMap, rawPlaylists);

const by = (slug: string): City => {
  const c = data.cityBySlug.get(slug);
  if (!c) throw new Error(`fixture city missing from dataset: ${slug}`);
  return c;
};

/** Deterministic sample of real routes — no Math.random, so failures reproduce. */
const ROUTES: City[][] = [
  [by('paris'), by('amsterdam'), by('berlin')],
  [by('tokyo'), by('seoul')],
  [by('london-england'), by('lagos'), by('saopaulo'), by('mexicocity')],
  [cities[7], cities[113], cities[201], cities[298], cities[42]],
];

/** Routes whose cities have more genres than a chapter holds, so the draw can vary. */
const RICH_ROUTES = ROUTES.filter(legs => legs.every(c => c.genres.length > 8));

const mix = (legs: City[], opts?: Parameters<typeof buildTripMix>[3]) =>
  buildTripMix(legs, data.genres, data.playlists, opts);

describe('buildTripMix — determinism (goal 5)', () => {
  it('same legs + same seed rebuild a deep-equal mix', () => {
    for (const legs of ROUTES) {
      for (const seed of [1, 2, 42, 12345]) {
        expect(mix(legs, { seed }), `route ${legs.map(c => c.slug)} seed ${seed}`)
          .toEqual(mix(legs, { seed }));
      }
    }
  });

  it('defaults to a stable seed when none is given', () => {
    expect(mix(ROUTES[0])).toEqual(mix(ROUTES[0]));
  });

  it('different seeds remix the pick set', () => {
    expect(RICH_ROUTES.length).toBeGreaterThan(0);
    for (const legs of RICH_ROUTES) {
      const sets = [1, 2, 3, 4, 5, 6].map(seed =>
        mix(legs, { seed }).map(s => s.genre.slug).join('|'),
      );
      expect(new Set(sets).size, `route ${legs.map(c => c.slug)} never varies`).toBeGreaterThan(1);
    }
  });

  it('picks stay inside the itinerary — a stop never invents a genre', () => {
    for (const legs of ROUTES) {
      for (const stop of mix(legs, { seed: 9 })) {
        const city = legs[stop.legIndex];
        expect(city.slug).toBe(stop.citySlug);
        expect(city.name).toBe(stop.cityName);
        expect(city.genres.some(g => g.slug === stop.genre.slug)).toBe(true);
      }
    }
  });
});

describe('buildTripMix — journey ordering and bridges (goals 1 and 3)', () => {
  it('emits chapters in itinerary order, contiguously', () => {
    for (const legs of ROUTES) {
      for (const seed of [1, 7, 77]) {
        const legOrder = mix(legs, { seed }).map(s => s.legIndex);
        expect(legOrder, `route ${legs.map(c => c.slug)}`).toEqual([...legOrder].sort((a, b) => a - b));
      }
    }
  });

  it('flags no bridge on leg 0 and at most one per later leg', () => {
    for (const legs of ROUTES) {
      for (const seed of [1, 2, 3, 8, 64]) {
        const stops = mix(legs, { seed });
        legs.forEach((_, i) => {
          const chapter = stops.filter(s => s.legIndex === i);
          const bridges = chapter.filter(s => s.isBridge).length;
          if (i === 0) expect(bridges, `leg 0 of ${legs.map(c => c.slug)}`).toBe(0);
          else expect(bridges, `leg ${i} of ${legs.map(c => c.slug)}`).toBeLessThanOrEqual(1);
        });
      }
    }
  });

  it('puts the bridge stop first in its chapter', () => {
    for (const legs of ROUTES) {
      for (const seed of [1, 5, 21]) {
        const stops = mix(legs, { seed });
        legs.forEach((_, i) => {
          const chapter = stops.filter(s => s.legIndex === i);
          const at = chapter.findIndex(s => s.isBridge);
          if (at !== -1) expect(at, `leg ${i} bridge not first`).toBe(0);
        });
      }
    }
  });

  it('picks the embedding-nearest candidate as the bridge', () => {
    for (const legs of ROUTES) {
      const stops = mix(legs, { seed: 3 });
      for (let i = 1; i < legs.length; i++) {
        const chapter = stops.filter(s => s.legIndex === i);
        if (!chapter[0]?.isBridge) continue;
        const prevChapter = stops.filter(s => s.legIndex === i - 1);
        const prev = data.genres[prevChapter[prevChapter.length - 1].genre.slug];
        const d = (slug: string) => Math.hypot(data.genres[slug].x - prev.x, data.genres[slug].y - prev.y);
        const best = Math.min(...chapter.map(s => d(s.genre.slug)));
        expect(d(chapter[0].genre.slug), `leg ${i} bridge is not nearest`).toBeCloseTo(best, 9);
      }
    }
  });

  it('keeps the non-bridge tail of every chapter in descending score order', () => {
    for (const legs of ROUTES) {
      const stops = mix(legs, { seed: 11 });
      legs.forEach((_, i) => {
        const tail = stops.filter(s => s.legIndex === i).slice(1);
        for (let k = 1; k < tail.length; k++) {
          expect(tail[k - 1].genre.score >= tail[k].genre.score, `leg ${i} tail unsorted`).toBe(true);
        }
      });
    }
  });
});

describe('buildTripMix — cross-leg dedup (goal 4)', () => {
  it('never plays the same genre in two chapters', () => {
    for (const legs of ROUTES) {
      for (const seed of [1, 4, 16]) {
        const slugs = mix(legs, { seed }).map(s => s.genre.slug);
        expect(new Set(slugs).size, `route ${legs.map(c => c.slug)} seed ${seed}`).toBe(slugs.length);
      }
    }
  });

  it('awards a shared genre to the city that scores it highest', () => {
    for (const legs of ROUTES) {
      for (const stop of mix(legs, { seed: 6 })) {
        const bestScore = Math.max(
          ...legs.map(c => c.genres.find(g => g.slug === stop.genre.slug)?.score ?? -1),
        );
        expect(stop.genre.score, `${stop.genre.slug} owned by the weaker city`).toBe(bestScore);
      }
    }
  });

  it('respects per-leg normalization: a small city still gets a chapter', () => {
    // Amsterdam (few genres) next to London (many) must not be drowned out.
    const stops = mix([by('london-england'), by('amsterdam')], { seed: 2 });
    expect(stops.filter(s => s.citySlug === 'amsterdam').length).toBe(5);
  });
});

describe('buildTripMix — edge cases', () => {
  it('returns nothing for an empty itinerary', () => {
    expect(mix([], { seed: 1 })).toEqual([]);
  });

  it('handles a single-city trip with no bridge', () => {
    const stops = mix([by('paris')], { seed: 1 });
    expect(stops.length).toBe(5);
    expect(stops.every(s => s.legIndex === 0)).toBe(true);
    expect(stops.some(s => s.isBridge)).toBe(false);
  });

  it('caps a chapter at the city genre count when perLegLimit overshoots', () => {
    const tiny = cities.filter(c => c.genres.length <= 3).slice(0, 3);
    expect(tiny.length, 'dataset should still contain a tiny city').toBeGreaterThan(0);
    for (const c of tiny) {
      const stops = mix([c], { seed: 1, perLegLimit: 500 });
      expect(stops.length, `${c.slug}`).toBe(c.genres.length);
      expect(new Set(stops.map(s => s.genre.slug)).size).toBe(stops.length);
    }
  });

  it('handles a one-genre city mid-route without losing later legs', () => {
    const one = cities.find(c => c.genres.length === 1);
    expect(one, 'dataset should contain a one-genre city').toBeTruthy();
    const legs = [by('paris'), one!, by('berlin')];
    const stops = mix(legs, { seed: 1 });
    expect(stops.filter(s => s.legIndex === 1).length).toBe(1);
    expect(stops.filter(s => s.legIndex === 2).length).toBeGreaterThan(0);
    const order = stops.map(s => s.legIndex);
    expect(order).toEqual([...order].sort((a, b) => a - b));
  });

  it('degrades to an empty mix for a non-positive perLegLimit', () => {
    expect(mix(ROUTES[0], { seed: 1, perLegLimit: 0 })).toEqual([]);
  });

  it('resolves playlistId to null rather than undefined when unknown', () => {
    for (const stop of mix(ROUTES[0], { seed: 1 })) {
      expect(stop.playlistId === null || typeof stop.playlistId === 'string').toBe(true);
      if (stop.playlistId !== null) expect(stop.playlistId).toMatch(/^[A-Za-z0-9]{22}$/);
    }
  });

  it('does not mutate the caller\'s city genre arrays', () => {
    const legs = [by('paris'), by('berlin')];
    const before = legs.map(c => c.genres.map(g => g.slug).join(','));
    mix(legs, { seed: 1 });
    mix(legs, { seed: 2 });
    expect(legs.map(c => c.genres.map(g => g.slug).join(','))).toEqual(before);
  });
});

describe('searchCities — ranking contract', () => {
  const mk = (name: string, country: string, n: number): City => ({
    name, slug: name.toLowerCase().replace(/\s+/g, '-'), fullName: name, region: '', country,
    genres: Array.from({ length: n }, (_, i): CityGenre => ({
      slug: `g${i}`, name: `g${i}`, score: 1 - i * 0.01,
      color: '#888888', previewUrl: null, example: null, popularity: null,
    })),
  });

  it('orders name-prefix, then word-prefix, then substring, then country', () => {
    const set = [
      mk('Zed', 'Berlandia', 3),   // country-prefix   -> tier 3
      mk('Umber', 'X', 3),         // substring "ber"  -> tier 2
      mk('New Berlin', 'X', 3),    // word-prefix      -> tier 1
      mk('Berlin', 'X', 3),        // name-prefix      -> tier 0
    ];
    expect(searchCities(set, 'ber').map(c => c.name)).toEqual(['Berlin', 'New Berlin', 'Umber', 'Zed']);
  });

  it('breaks ties inside a tier by genre richness', () => {
    const set = [mk('Alpha', 'X', 2), mk('Alto', 'X', 40), mk('Alba', 'X', 9)];
    expect(searchCities(set, 'al').map(c => c.name)).toEqual(['Alto', 'Alba', 'Alpha']);
  });

  it('is case- and whitespace-insensitive', () => {
    expect(searchCities(cities, '  PaRiS  ').map(c => c.slug)).toEqual(searchCities(cities, 'paris').map(c => c.slug));
  });

  it('returns nothing for an empty or blank query', () => {
    expect(searchCities(cities, '')).toEqual([]);
    expect(searchCities(cities, '   ')).toEqual([]);
    expect(searchCities(cities, '\t\n')).toEqual([]);
  });

  it('returns nothing for a query that matches no city', () => {
    expect(searchCities(cities, 'qqzzxx')).toEqual([]);
  });

  it('honours the limit, including 0', () => {
    expect(searchCities(cities, 'a', 3)).toHaveLength(3);
    expect(searchCities(cities, 'a', 0)).toHaveLength(0);
    expect(searchCities(cities, 'a').length).toBeLessThanOrEqual(8);
  });

  it('matches country by prefix first, substring as the final tier', () => {
    const set = [mk('Nowhere', 'United Kingdom', 3), mk('Uni City', 'Elsewhere', 3)];
    expect(searchCities(set, 'united')).toHaveLength(1);
    expect(searchCities(set, 'kingdom')).toHaveLength(1); // substring tier (matches the live typeahead)
    expect(searchCities(set, 'uni')[0].name).toBe('Uni City'); // name tiers still outrank country
  });

  it('finds every demo-route city by its own name', () => {
    for (const slug of ['paris', 'amsterdam', 'berlin']) {
      const city = by(slug);
      expect(searchCities(cities, city.name).map(c => c.slug)).toContain(slug);
    }
  });
});

describe('bundled dataset — extended contract', () => {
  it('every playlist id is a 22-char Spotify base62 id', () => {
    const ids = Object.values(data.playlists);
    expect(ids.length).toBeGreaterThan(0);
    for (const id of ids) expect(id).toMatch(/^[A-Za-z0-9]{22}$/);
  });

  it('every genre-map entry has finite embedding coords, a hex colour and an https preview', () => {
    const entries = Object.entries(data.genres);
    expect(entries.length).toBe(6291);
    for (const [slug, g] of entries) {
      expect(Number.isFinite(g.x) && Number.isFinite(g.y), `${slug} has a non-finite coord`).toBe(true);
      expect(g.color, slug).toMatch(/^#[0-9a-fA-F]{6}$/);
      expect(g.previewUrl === null || g.previewUrl.startsWith('https://'), `${slug} preview is not https`).toBe(true);
      expect(typeof g.name === 'string' && g.name.length > 0, `${slug} has no name`).toBe(true);
    }
  });

  it('city genres are uniquely slugged with scores in 0..1 and https previews', () => {
    for (const c of cities) {
      const slugs = c.genres.map(g => g.slug);
      expect(new Set(slugs).size, `${c.slug} repeats a genre`).toBe(slugs.length);
      for (const g of c.genres) {
        expect(g.score >= 0 && g.score <= 1, `${c.slug}/${g.slug} score out of range`).toBe(true);
        expect(g.previewUrl === null || g.previewUrl.startsWith('https://'), `${c.slug}/${g.slug}`).toBe(true);
        expect(g.color, `${c.slug}/${g.slug}`).toMatch(/^#[0-9a-fA-F]{6}$/);
      }
    }
  });

  it('city slugs are unique and every city has a name and country', () => {
    const slugs = cities.map(c => c.slug);
    expect(new Set(slugs).size).toBe(slugs.length);
    for (const c of cities) {
      expect(c.name.length, c.slug).toBeGreaterThan(0);
      expect(c.country.length, c.slug).toBeGreaterThan(0);
      expect(c.fullName.length, c.slug).toBeGreaterThan(0);
    }
  });

  it('indexData flattens raw playlist records to their "sound" id', () => {
    const [slug, raw] = Object.entries(rawPlaylists as Record<string, { sound: string }>)[0];
    expect(data.playlists[slug]).toBe(raw.sound);
  });
});

describe('buildTripMix — remix and robustness', () => {
  it('changes the mix on every consecutive Remix click for a genre-rich trip', () => {
    // App.tsx remixes with `setSeed(s => s + 1)`, so neighbouring seeds are the
    // ones a demo actually hits — a no-op click reads as a broken button.
    const legs = ROUTES[0];
    for (let seed = 1; seed <= 20; seed++) {
      const a = mix(legs, { seed }).map(s => s.genre.slug).join('|');
      const b = mix(legs, { seed: seed + 1 }).map(s => s.genre.slug).join('|');
      expect(a, `seed ${seed} and ${seed + 1} produce the same mix`).not.toBe(b);
    }
  });

  it('accepts seed 0 and negative or fractional seeds without throwing', () => {
    for (const seed of [0, -1, -2147483648, 1.5, 2 ** 31]) {
      const stops = mix(ROUTES[0], { seed });
      expect(stops.length, `seed ${seed}`).toBeGreaterThan(0);
      expect(mix(ROUTES[0], { seed }), `seed ${seed} is not reproducible`).toEqual(stops);
    }
  });

  it('survives a genre map that is missing entries', () => {
    for (const genres of [{}, Object.fromEntries(Object.entries(data.genres).slice(0, 50))]) {
      const stops = buildTripMix(ROUTES[0], genres, data.playlists, { seed: 1 });
      expect(stops.length).toBeGreaterThan(0);
      const order = stops.map(s => s.legIndex);
      expect(order).toEqual([...order].sort((a, b) => a - b));
      ROUTES[0].forEach((_, i) => {
        const chapter = stops.filter(s => s.legIndex === i);
        expect(chapter.filter(s => s.isBridge).length).toBeLessThanOrEqual(i === 0 ? 0 : 1);
      });
    }
  });

  it('keeps later legs intact when a city contributes nothing', () => {
    const empty: City = { name: 'Ghost', slug: 'ghost', fullName: 'Ghost', region: '', country: 'X', genres: [] };
    const legs = [by('paris'), empty, by('berlin')];
    const stops = mix(legs, { seed: 1 });
    expect(stops.filter(s => s.legIndex === 1)).toEqual([]);
    expect(stops.filter(s => s.legIndex === 2).length).toBeGreaterThan(0);
    const order = stops.map(s => s.legIndex);
    expect(order).toEqual([...order].sort((a, b) => a - b));
  });

  it('holds every invariant on a long 12-leg itinerary', () => {
    const legs = Array.from({ length: 12 }, (_, i) => cities[i * 13]);
    const stops = mix(legs, { seed: 4 });
    const order = stops.map(s => s.legIndex);
    expect(order).toEqual([...order].sort((a, b) => a - b));
    const slugs = stops.map(s => s.genre.slug);
    expect(new Set(slugs).size).toBe(slugs.length);
    legs.forEach((_, i) => {
      const chapter = stops.filter(s => s.legIndex === i);
      expect(chapter.length, `leg ${i} is empty`).toBeGreaterThan(0);
      const bridges = chapter.filter(s => s.isBridge);
      expect(bridges.length).toBeLessThanOrEqual(i === 0 ? 0 : 1);
      if (bridges.length) expect(chapter[0].isBridge).toBe(true);
    });
  });
});

describe('buildTripMix — "The Sound of <city>" sampler (one-leg reuse, App.tsx)', () => {
  // App.tsx builds a per-city sampler as `buildTripMix([city], …, { perLegLimit: 8 })`,
  // so every one of the 314 cities is now a possible engine input on its own.
  const SAMPLER = { perLegLimit: 8 } as const;

  it('produces a non-empty, bridge-free, deduped sampler for every city', () => {
    for (const city of cities) {
      const stops = mix([city], { seed: 1, ...SAMPLER });
      expect(stops.length, `${city.slug} sampler is empty`).toBe(Math.min(8, city.genres.length));
      expect(stops.every(s => s.legIndex === 0), city.slug).toBe(true);
      expect(stops.some(s => s.isBridge), `${city.slug} flagged a bridge on a one-leg mix`).toBe(false);
      expect(new Set(stops.map(s => s.genre.slug)).size, `${city.slug} repeats a genre`).toBe(stops.length);
    }
  });

  it('gives every city sampler at least one playable preview', () => {
    for (const city of cities) {
      const stops = mix([city], { seed: 1, ...SAMPLER });
      expect(stops.some(s => s.genre.previewUrl), `${city.slug} has nothing to play`).toBe(true);
      // playAll() queues on previewUrl, so a repeat inside one sampler would
      // make the radio and the chip highlighting ambiguous.
      const urls = stops.map(s => s.genre.previewUrl).filter(Boolean);
      expect(new Set(urls).size, `${city.slug} repeats a preview url`).toBe(urls.length);
    }
  });

  it('is reproducible per city and per seed', () => {
    for (const city of [by('paris'), by('amsterdam'), by('berlin'), by('tokyo'), cities[200]]) {
      for (const seed of [1, 2, 3]) {
        expect(mix([city], { seed, ...SAMPLER }), `${city.slug} seed ${seed}`)
          .toEqual(mix([city], { seed, ...SAMPLER }));
      }
    }
  });

  it('matches the trip mix on genre ownership for a single-city trip', () => {
    // With one leg there is nothing to dedup against, so the sampler may draw
    // from the city's whole catalogue.
    for (const city of [by('paris'), by('berlin')]) {
      const stops = mix([city], { seed: 5, ...SAMPLER });
      for (const s of stops) expect(city.genres.some(g => g.slug === s.genre.slug)).toBe(true);
    }
  });
});

describe('buildTripMix — the weighted draw is honest (goals 2 and 5)', () => {
  const g = (slug: string, score: number): CityGenre => ({
    slug, name: slug, score, color: '#888888',
    previewUrl: `https://p/${slug}`, example: `A "${slug}"`, popularity: 1,
  });
  const synth = (slug: string, gs: CityGenre[]): City =>
    ({ name: slug, slug, fullName: slug, region: '', country: 'X', genres: gs });

  it('includes a candidate more often the higher it scores', () => {
    // 10 candidates scoring 1.0 down to 0.1, 5 drawn per mix, 1,500 seeds.
    const city = synth('c', Array.from({ length: 10 }, (_, i) => g(`s${i}`, 1 - i * 0.1)));
    const SEEDS = 1500;
    const hits = new Map<string, number>();
    for (let seed = 1; seed <= SEEDS; seed++) {
      for (const stop of buildTripMix([city], data.genres, {}, { seed, perLegLimit: 5 })) {
        hits.set(stop.genre.slug, (hits.get(stop.genre.slug) ?? 0) + 1);
      }
    }
    const rate = (i: number) => (hits.get(`s${i}`) ?? 0) / SEEDS;
    // Monotonic, with a little slack for sampling noise between neighbours.
    for (let i = 1; i < 10; i++) {
      expect(rate(i), `s${i} (${rate(i).toFixed(3)}) outdrew s${i - 1} (${rate(i - 1).toFixed(3)})`)
        .toBeLessThanOrEqual(rate(i - 1) + 0.05);
    }
    expect(rate(0)).toBeGreaterThan(0.8);
    expect(rate(9)).toBeLessThan(0.15);
    expect(rate(0) - rate(9), 'the draw barely distinguishes strong from weak genres').toBeGreaterThan(0.5);
  });

  it('normalizes per leg so a low-scoring city is not crowded out', () => {
    // Same shape of catalogue, an order of magnitude apart in raw score.
    const loud = synth('loud', Array.from({ length: 10 }, (_, i) => g(`L${i}`, 1 - i * 0.05)));
    const quiet = synth('quiet', Array.from({ length: 10 }, (_, i) => g(`Q${i}`, 0.1 - i * 0.005)));
    for (const seed of [1, 2, 3, 4, 5]) {
      const stops = buildTripMix([loud, quiet], data.genres, {}, { seed, perLegLimit: 4 });
      expect(stops.filter(s => s.legIndex === 1).length, `seed ${seed} starved the quiet city`).toBe(4);
    }
  });

  it('does not divide by zero when every candidate scores zero', () => {
    const flat = synth('flat', ['a', 'b', 'c'].map(s => g(s, 0)));
    const stops = buildTripMix([flat], data.genres, {}, { seed: 1, perLegLimit: 2 });
    expect(stops).toHaveLength(2);
    expect(new Set(stops.map(s => s.genre.slug)).size).toBe(2);
    expect(stops.every(s => Number.isFinite(s.genre.score))).toBe(true);
  });
});

describe('indexData', () => {
  it('flattens an empty dataset without throwing', () => {
    const empty = indexData([], {}, {});
    expect(empty.cities).toEqual([]);
    expect(empty.cityBySlug.size).toBe(0);
    expect(empty.playlists).toEqual({});
  });

  it('indexes every city by slug, last one winning on a collision', () => {
    const mkCity = (slug: string, genre: string): City => ({
      name: slug, slug, fullName: slug, region: '', country: 'X',
      genres: [{ slug: genre, name: genre, score: 1, color: '#888888', previewUrl: null, example: null, popularity: null }],
    });
    const idx = indexData([mkCity('d', 'a'), mkCity('d', 'b')], {}, {});
    expect(idx.cities).toHaveLength(2);
    expect(idx.cityBySlug.size).toBe(1);
    expect(idx.cityBySlug.get('d')!.genres[0].slug).toBe('b');
  });

  it('keeps the genre map by reference rather than copying it', () => {
    expect(indexData([], genreMap, {}).genres).toBe(genreMap);
  });
});

describe('searchCities — accent folding', () => {
  it('finds the placeholder\'s own suggestion, "São Paulo"', () => {
    // ItineraryBuilder's placeholder reads: Search a city — Paris, Tokyo, São Paulo…
    // The dataset stores it ASCII, so an accented query used to return nothing.
    expect(searchCities(cities, 'São Paulo').map(c => c.slug)).toContain('saopaulo');
    expect(searchCities(cities, 'são').map(c => c.slug)).toContain('saopaulo');
    expect(searchCities(cities, 'sao paulo').map(c => c.slug)).toContain('saopaulo');
  });

  it('finds accented city names from an ASCII query', () => {
    for (const [query, slug] of [['malmo', 'Malmö'], ['umea', 'Umeå'], ['orebro', 'Örebro']] as const) {
      const names = searchCities(cities, query).map(c => c.name);
      expect(names, `typing "${query}" should find ${slug}`).toContain(slug);
    }
  });

  it('still finds an accented city typed with its accents', () => {
    expect(searchCities(cities, 'Malmö').map(c => c.name)).toContain('Malmö');
    expect(searchCities(cities, 'Örebro').map(c => c.name)).toContain('Örebro');
  });

  it('leaves unaccented ranking untouched', () => {
    expect(searchCities(cities, 'paris').map(c => c.slug)).toContain('paris');
    expect(searchCities(cities, 'berlin').map(c => c.slug)).toContain('berlin');
    expect(searchCities(cities, 'qqzzxx')).toEqual([]);
  });
});
