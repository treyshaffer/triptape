import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { buildTripMix } from '../comboPlaylist';
import { indexData } from '../data';
import type { City, GenreInfo } from '../types';

/**
 * QA-CORE regression: a round-trip itinerary (Paris → Berlin → Paris).
 *
 * Cross-leg dedup (goal 4) is about *cities* — "the city that listens to it
 * most distinctively" — so a revisited city must still get a chapter. Keying
 * ownership on the leg index instead gave the first visit every genre and the
 * second visit none, rendering a blank leg in the carousel.
 */

const cities: City[] = JSON.parse(readFileSync('public/data/cities.json', 'utf8'));
const genreMap: Record<string, GenreInfo> = JSON.parse(readFileSync('public/data/genres.json', 'utf8'));
const rawPlaylists = JSON.parse(readFileSync('public/data/playlists.json', 'utf8'));
const data = indexData(cities, genreMap, rawPlaylists);
const by = (slug: string) => data.cityBySlug.get(slug)!;
const mix = (legs: City[], seed: number) => buildTripMix(legs, data.genres, data.playlists, { seed });

describe('buildTripMix — revisited city', () => {
  const legs = [by('paris'), by('berlin'), by('paris')];

  it('gives the return visit a full chapter', () => {
    for (const seed of [1, 2, 3, 9, 42]) {
      const stops = mix(legs, seed);
      legs.forEach((city, i) => {
        expect(stops.filter(s => s.legIndex === i).length, `leg ${i} (${city.slug}) seed ${seed}`).toBe(5);
      });
    }
  });

  it('does not replay the genres from the first visit', () => {
    for (const seed of [1, 2, 3, 9, 42]) {
      const slugs = mix(legs, seed).map(s => s.genre.slug);
      expect(new Set(slugs).size, `seed ${seed} repeats a genre`).toBe(slugs.length);
    }
  });

  it('keeps both visits drawing from the same city catalogue', () => {
    const paris = by('paris');
    for (const stop of mix(legs, 7)) {
      if (stop.legIndex === 2) expect(paris.genres.some(g => g.slug === stop.genre.slug)).toBe(true);
    }
  });

  it('still bridges the seam into the return visit', () => {
    for (const seed of [1, 4, 8]) {
      const stops = mix(legs, seed);
      const chapter = stops.filter(s => s.legIndex === 2);
      expect(chapter.filter(s => s.isBridge).length).toBeLessThanOrEqual(1);
      if (chapter.some(s => s.isBridge)) expect(chapter[0].isBridge).toBe(true);
    }
  });

  it('stays deterministic for a repeated city', () => {
    expect(mix(legs, 11)).toEqual(mix(legs, 11));
  });

  it('handles the same city three times over', () => {
    const thrice = [by('paris'), by('paris'), by('paris')];
    const stops = mix(thrice, 1);
    expect(stops).toHaveLength(15);
    expect(new Set(stops.map(s => s.genre.slug)).size).toBe(15);
  });
});
