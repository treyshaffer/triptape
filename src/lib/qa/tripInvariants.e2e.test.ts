import { readFileSync, readdirSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { buildTripMix } from '../comboPlaylist';
import { buildJourney } from '../journey';
import { buildTripTape } from '../tripTape';
import { SUPER_GENRES, classifySuperGenres } from '../superGenres';
import { mulberry32 } from '../random';
import type { City, CityTape, GenreInfo } from '../types';

/**
 * End-to-end engine invariants over REAL data: random trips (2-5 legs) ×
 * random seeds × random lenses, asserting the properties every view relies on.
 * If any of these break, the UI lies to the user — they are the contract.
 */

const cities: City[] = JSON.parse(readFileSync('public/data/cities.json', 'utf8'));
const genres: Record<string, GenreInfo> = JSON.parse(readFileSync('public/data/genres.json', 'utf8'));
const playlists = Object.fromEntries(
  Object.entries(JSON.parse(readFileSync('public/data/playlists.json', 'utf8')) as Record<string, { sound: string }>)
    .map(([k, v]) => [k, v.sound]),
);
const supers = classifySuperGenres(genres);
const tapes = new Map<string, CityTape | null>(
  // .json only — the directory also holds audio/ and covers/ subdirectories
  // of localized media, and readdirSync would hand those back as entries.
  readdirSync('public/data/cityplaylists').filter(f => f.endsWith('.json')).map(f => [
    f.replace('.json', ''),
    JSON.parse(readFileSync(`public/data/cityplaylists/${f}`, 'utf8')),
  ]),
);

const rng = mulberry32(42);
const pick = <T,>(arr: T[]): T => arr[Math.floor(rng() * arr.length)];
const superIds = SUPER_GENRES.map(s => s.id);

function randomTrip() {
  const n = 2 + Math.floor(rng() * 4);
  const legs: City[] = [];
  const seen = new Set<string>();
  while (legs.length < n) {
    const c = pick(cities);
    if (!seen.has(c.slug)) { seen.add(c.slug); legs.push(c); }
  }
  const roll = rng();
  const lens = roll < 0.34 ? [] : roll < 0.67 ? [pick(superIds)] : [pick(superIds), pick(superIds)];
  return { legs, opts: { seed: 1 + Math.floor(rng() * 5), lens, supers } };
}

describe('engine invariants over random real-data trips', () => {
  it('hold for the trip mix, journey, and trip tape (60 random trips)', () => {
    for (let i = 0; i < 60; i++) {
      const { legs, opts } = randomTrip();
      const ctx = `${legs.map(l => l.slug).join(',')} seed=${opts.seed} lens=${opts.lens.join('/')}`;

      const stops = buildTripMix(legs, genres, playlists, opts);
      const slugs = stops.map(s => s.genre.slug);
      expect(new Set(slugs).size, `mix dup genre :: ${ctx}`).toBe(slugs.length);
      stops.forEach((s, k) => {
        if (k > 0) expect(s.legIndex, `mix leg order :: ${ctx}`).toBeGreaterThanOrEqual(stops[k - 1].legIndex);
        expect(legs[s.legIndex].slug, `mix city mismatch :: ${ctx}`).toBe(s.citySlug);
        expect(legs[s.legIndex].genres.some(g => g.slug === s.genre.slug), `mix foreign genre :: ${ctx}`).toBe(true);
      });
      if (opts.lens.length === 0) expect(stops.every(s => !('via' in s)), `via without lens :: ${ctx}`).toBe(true);
      expect(buildTripMix(legs, genres, playlists, opts), `mix nondeterministic :: ${ctx}`).toEqual(stops);

      const journey = buildJourney(legs, genres, playlists, supers, opts);
      const jStops = journey.filter(x => x.kind === 'stop').map(x => (x.kind === 'stop' ? x.stop : null));
      expect(jStops, `journey mix drift :: ${ctx}`).toEqual(stops);
      const jSlugs = journey.map(x => (x.kind === 'stop' ? x.stop.genre.slug : x.transit.genreSlug));
      expect(new Set(jSlugs).size, `journey dup genre :: ${ctx}`).toBe(jSlugs.length);
      for (const x of journey)
        if (x.kind === 'transit') {
          expect(x.transit.previewUrl, `transit unplayable :: ${ctx}`).toBeTruthy();
          expect(x.transit.t).toBeGreaterThan(0);
          expect(x.transit.t).toBeLessThan(1);
        }

      const tape = buildTripTape(legs, tapes, genres, { seed: opts.seed });
      const artists = tape.map(e => e.track.artist.toLowerCase());
      expect(new Set(artists).size, `tape dup artist :: ${ctx}`).toBe(artists.length);
      expect(tape.every(e => e.track.previewUrl), `tape unplayable :: ${ctx}`).toBe(true);
    }
  });
});
