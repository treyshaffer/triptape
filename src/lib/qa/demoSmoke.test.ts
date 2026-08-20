import { existsSync, readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { buildTripMix } from '../comboPlaylist.ts';
import { buildJourney } from '../journey.ts';
import { buildTripTape } from '../tripTape.ts';
import { cityTapeFromGenres } from '../cityTape.ts';
import { indexData, isPreviewPlayable, searchCities } from '../data.ts';
import { LocalProvider } from '../providers/LocalProvider.ts';
import type { City, CityTape, GenreInfo } from '../types';

/**
 * QA-CORE: end-to-end smoke over the exact demo path.
 *
 * Every surface the demo touches must produce audio. Anything that resolves to
 * a dead or missing preview is a button that silently does nothing on stage.
 */

const cities: City[] = JSON.parse(readFileSync('public/data/cities.json', 'utf8'));
const genreMap: Record<string, GenreInfo> = JSON.parse(readFileSync('public/data/genres.json', 'utf8'));
const rawPlaylists = JSON.parse(readFileSync('public/data/playlists.json', 'utf8'));
const geo = JSON.parse(readFileSync('public/data/citygeo.json', 'utf8'));
const data = indexData(cities, genreMap, rawPlaylists, geo);
const by = (slug: string) => data.cityBySlug.get(slug)!;

const ROUTE_SLUGS = ['paris', 'amsterdam', 'berlin'];
const LEGS = ROUTE_SLUGS.map(by);
const SEED = 1;

/** Exactly what App puts in its `tapes` map. */
function effectiveTape(city: City): CityTape | null {
  const path = `public/data/cityplaylists/${city.slug}.json`;
  if (existsSync(path)) {
    const generated = JSON.parse(readFileSync(path, 'utf8')) as CityTape;
    const live = generated.tracks.filter(t => isPreviewPlayable(t.previewUrl));
    if (live.length > 0) return { ...generated, tracks: live };
  }
  const fallback = cityTapeFromGenres(city);
  return fallback.tracks.length > 0 ? fallback : null;
}
const tapes = new Map<string, CityTape | null>(LEGS.map(c => [c.slug, effectiveTape(c)]));

/** A localized url resolves to a file; anything else must be live https. */
const audible = (url: string | null | undefined): boolean => {
  if (!url) return false;
  if (url.startsWith('/data/')) return existsSync(`public${url}`);
  return url.startsWith('https://') && isPreviewPlayable(url);
};

describe('demo smoke — the itinerary builds', () => {
  it('finds each demo city by typing its name', () => {
    for (const slug of ROUTE_SLUGS) {
      expect(searchCities(cities, by(slug).name).map(c => c.slug), slug).toContain(slug);
    }
  });

  it('has geo coordinates for the world map', () => {
    for (const slug of ROUTE_SLUGS) expect(data.geo[slug], slug).toBeTruthy();
  });
});

describe('demo smoke — every surface makes sound', () => {
  it('Trip Mix: every stop plays and most carry a Spotify embed', () => {
    const stops = buildTripMix(LEGS, data.genres, data.playlists, { seed: SEED });
    expect(stops).toHaveLength(15);
    for (const s of stops) {
      expect(audible(s.genre.previewUrl), `trip mix stop ${s.genre.slug} is silent`).toBe(true);
    }
    const embedded = stops.filter(s => s.playlistId).length;
    expect(embedded, 'no trip-mix stop has a playlist embed').toBeGreaterThan(stops.length / 2);
  });

  it('City Tape: every leg has one, and every row plays', () => {
    for (const city of LEGS) {
      const tape = tapes.get(city.slug);
      expect(tape, `${city.slug} has no tape at all`).toBeTruthy();
      expect(tape!.tracks.length, `${city.slug} tape is empty`).toBeGreaterThan(0);
      for (const t of tape!.tracks) {
        expect(audible(t.previewUrl), `${city.slug} tape row "${t.title}" is silent`).toBe(true);
      }
    }
  });

  it('City sampler: the one-leg mix plays for every leg', () => {
    for (const city of LEGS) {
      const sampler = buildTripMix([city], data.genres, data.playlists, { seed: SEED, perLegLimit: 8 });
      expect(sampler.length, `${city.slug} sampler is empty`).toBeGreaterThan(0);
      for (const s of sampler) {
        expect(audible(s.genre.previewUrl), `${city.slug} sampler ${s.genre.slug} is silent`).toBe(true);
      }
    }
  });

  it('Trip Tape: the whole-journey playlist plays end to end', () => {
    const entries = buildTripTape(LEGS, tapes, data.genres, { total: 24, seed: SEED });
    expect(entries).toHaveLength(24);
    for (const e of entries) {
      expect(audible(e.track.previewUrl), `trip tape "${e.track.title}" is silent`).toBe(true);
    }
    expect(new Set(entries.map(e => e.legIndex)).size, 'a leg is missing from the trip tape').toBe(LEGS.length);
  });

  it('Journey: both stops and transit waypoints play', () => {
    const items = buildJourney(LEGS, data.genres, data.playlists, data.supers, { seed: SEED });
    const stops = items.filter(i => i.kind === 'stop');
    const transit = items.filter(i => i.kind === 'transit');
    expect(stops.length).toBe(15);
    expect(transit.length, 'the journey has no transit waypoints').toBeGreaterThan(0);
    for (const i of items) {
      const url = i.kind === 'stop' ? i.stop.genre.previewUrl : i.transit.previewUrl;
      expect(audible(url), `journey item is silent`).toBe(true);
    }
  });

  it('Genre chips: every chip on every demo city card plays', () => {
    for (const city of LEGS) {
      for (const g of city.genres) {
        expect(audible(g.previewUrl), `${city.slug}/${g.slug} chip is silent`).toBe(true);
      }
    }
  });

  it('Provider: resolves a real track for every genre on the route', async () => {
    const provider = new LocalProvider(data);
    for (const city of LEGS) {
      for (const g of city.genres.slice(0, 12)) {
        const [track] = await provider.tracksForGenre(g.slug);
        expect(track, `${city.slug}/${g.slug} resolved nothing`).toBeTruthy();
        expect(audible(track.previewUrl), `${city.slug}/${g.slug} track is silent`).toBe(true);
      }
    }
  });
});

describe('demo smoke — "Play all" queues are never empty', () => {
  it('Trip Mix, Trip Tape and each City Tape all yield a playable queue', () => {
    const queues: Array<[string, Array<string | null>]> = [
      ['trip mix', buildTripMix(LEGS, data.genres, data.playlists, { seed: SEED }).map(s => s.genre.previewUrl)],
      ['trip tape', buildTripTape(LEGS, tapes, data.genres, { total: 24, seed: SEED }).map(e => e.track.previewUrl)],
      ...LEGS.map(c => [`${c.slug} tape`, (tapes.get(c.slug)?.tracks ?? []).map(t => t.previewUrl)] as [string, string[]]),
    ];
    for (const [name, queue] of queues) {
      const playable = queue.filter(audible);
      expect(playable.length, `"${name}" would start silent`).toBeGreaterThan(0);
      expect(playable.length, `"${name}" has dead entries: ${queue.length - playable.length}`).toBe(queue.length);
    }
  });
});

describe('demo smoke — a city picked at random off the map still works', () => {
  // The map invites clicking anything, so the long tail matters as much as the route.
  // NB: 'malm' is Malmö — the slugifier drops accented characters entirely.
  const SAMPLE = ['tokyo', 'saopaulo', 'reykjavik', 'lagos', 'seoul', 'mexicocity', 'london-england', 'malm'];

  it('gives every sampled city a playable tape and a playable mix', () => {
    for (const slug of SAMPLE) {
      const city = data.cityBySlug.get(slug);
      expect(city, `${slug} is not in the dataset`).toBeTruthy();
      const tape = effectiveTape(city!);
      expect(tape?.tracks.length, `${slug} has no playable tape`).toBeGreaterThan(0);
      for (const t of tape!.tracks) expect(audible(t.previewUrl), `${slug}: "${t.title}" silent`).toBe(true);

      const mix = buildTripMix([city!], data.genres, data.playlists, { seed: SEED });
      expect(mix.length, `${slug} mix is empty`).toBeGreaterThan(0);
      for (const s of mix) expect(audible(s.genre.previewUrl), `${slug} mix silent`).toBe(true);
    }
  });

  it('builds a working two-city trip from the route into the long tail', () => {
    for (const slug of SAMPLE) {
      const legs = [by('paris'), data.cityBySlug.get(slug)!];
      const localTapes = new Map(legs.map(c => [c.slug, effectiveTape(c)]));
      const entries = buildTripTape(legs, localTapes, data.genres, { total: 12, seed: SEED });
      expect(entries.length, `paris->${slug} trip tape is empty`).toBeGreaterThan(0);
      for (const e of entries) expect(audible(e.track.previewUrl), `paris->${slug}: silent row`).toBe(true);
      expect(new Set(entries.map(e => e.legIndex)).size, `paris->${slug} dropped a leg`).toBe(2);
    }
  });
});
