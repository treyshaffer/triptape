import { readFileSync, readdirSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { buildTripTape } from '../tripTape';
import { indexData, isPreviewPlayable } from '../data.ts';
import type { City, CityTape, GenreInfo } from '../types';

/**
 * QA-CORE: the Trip Tape, exercised against the REAL city tapes and the real
 * genre map — including the fallback path, which is what 311 of the 314 cities
 * actually use today (only paris/amsterdam/berlin have generated tapes).
 */

const cities: City[] = JSON.parse(readFileSync('public/data/cities.json', 'utf8'));
const genreMap: Record<string, GenreInfo> = JSON.parse(readFileSync('public/data/genres.json', 'utf8'));
const rawPlaylists = JSON.parse(readFileSync('public/data/playlists.json', 'utf8'));
const data = indexData(cities, genreMap, rawPlaylists);
const by = (slug: string) => data.cityBySlug.get(slug)!;

const TAPE_DIR = 'public/data/cityplaylists';
/** Mirrors loadCityTape: expired previews are dropped, an empty tape is null. */
const realTapes = new Map<string, CityTape | null>(
  readdirSync(TAPE_DIR)
    .filter(f => f.endsWith('.json'))
    .map(f => {
      const tape = JSON.parse(readFileSync(`${TAPE_DIR}/${f}`, 'utf8')) as CityTape;
      const tracks = tape.tracks.filter(t => isPreviewPlayable(t.previewUrl));
      return [f.replace(/\.json$/, ''), tracks.length ? { ...tape, tracks } : null];
    }),
);

const DEMO = [by('paris'), by('amsterdam'), by('berlin')];
/**
 * Cities with no usable tape — the fallback path. Every city has a tape file
 * now that `build:tapes --all` has run, so this is derived rather than fixed:
 * a tape whose previews have all expired is pruned to nothing at load.
 */
const hasUsableTape = (slug: string) => {
  const tracks = realTapes.get(slug)?.tracks ?? [];
  return tracks.some(t => isPreviewPlayable(t.previewUrl));
};
const TAPELESS = ['tokyo', 'saopaulo', 'london-england', 'mexicocity']
  .map(by)
  .filter(c => !hasUsableTape(c.slug));

describe('buildTripTape — journey shape', () => {
  it('splits the budget evenly and keeps legs in order', () => {
    for (const seed of [1, 2, 3, 9]) {
      const entries = buildTripTape(DEMO, realTapes, genreMap, { total: 24, seed });
      expect(entries.map(e => e.legIndex)).toEqual([...entries.map(e => e.legIndex)].sort((a, b) => a - b));
      for (let i = 0; i < DEMO.length; i++) {
        expect(entries.filter(e => e.legIndex === i).length, `seed ${seed} leg ${i}`).toBe(8);
      }
    }
  });

  it('never repeats an artist or a song across the whole trip', () => {
    for (const seed of [1, 2, 3, 7, 21]) {
      const entries = buildTripTape([...DEMO, ...TAPELESS], realTapes, genreMap, { total: 30, seed });
      const artists = entries.map(e => e.track.artist.trim().toLowerCase());
      const songs = entries.map(e => `${e.track.artist.trim().toLowerCase()}|${e.track.title.trim().toLowerCase()}`);
      expect(new Set(artists).size, `seed ${seed} repeats an artist`).toBe(artists.length);
      expect(new Set(songs).size, `seed ${seed} repeats a song`).toBe(songs.length);
    }
  });

  it('flags no bridge on leg 0 and at most one, always first, on later legs', () => {
    for (const seed of [1, 4, 11]) {
      const entries = buildTripTape(DEMO, realTapes, genreMap, { total: 24, seed });
      DEMO.forEach((_, i) => {
        const chapter = entries.filter(e => e.legIndex === i);
        const bridges = chapter.filter(e => e.isBridge);
        expect(bridges.length, `seed ${seed} leg ${i}`).toBeLessThanOrEqual(i === 0 ? 0 : 1);
        if (bridges.length) expect(chapter[0].isBridge, `seed ${seed} leg ${i} bridge not first`).toBe(true);
      });
    }
  });

  it('is reproducible from its seed', () => {
    for (const seed of [1, 5, 99]) {
      expect(buildTripTape(DEMO, realTapes, genreMap, { total: 24, seed }))
        .toEqual(buildTripTape(DEMO, realTapes, genreMap, { total: 24, seed }));
    }
  });

  it('attributes every entry to the leg it came from', () => {
    const entries = buildTripTape([...DEMO, ...TAPELESS], realTapes, genreMap, { total: 28, seed: 3 });
    const legs = [...DEMO, ...TAPELESS];
    for (const e of entries) {
      expect(e.citySlug).toBe(legs[e.legIndex].slug);
      expect(e.cityName).toBe(legs[e.legIndex].name);
    }
  });
});

describe('buildTripTape — tape-less legs read like real tracks', () => {
  it('splits the everynoise example into title and artist, never the raw string', () => {
    // Regression: fallback rows used to render title="Susumu Yokota "Kirakiraboshi""
    // with artist="japanese electronic" — the raw example and the genre name.
    const entries = buildTripTape(TAPELESS, new Map(), genreMap, { total: 20, seed: 1 });
    expect(entries.length).toBeGreaterThan(0);
    for (const e of entries) {
      expect(e.track.why).toBe('preview');
      expect(e.track.title, `title still contains the raw example: ${e.track.title}`).not.toMatch(/^.+ ".*"$/);
      expect(e.track.title.trim().length).toBeGreaterThan(0);
      expect(e.track.artist.trim().length).toBeGreaterThan(0);
      // The artist must not simply be the genre's display name.
      expect(e.track.artist, `${e.track.artist} is a genre name, not an artist`)
        .not.toBe(genreMap[e.track.genreSlug]?.name);
    }
  });

  it('matches what LocalProvider resolves for the same genre', () => {
    const entries = buildTripTape([by('tokyo')], new Map(), genreMap, { total: 4, seed: 1 });
    for (const e of entries) {
      const example = genreMap[e.track.genreSlug].example;
      const m = /^(.*?) "(.*)"$/.exec(example);
      expect(e.track.artist, e.track.genreSlug).toBe(m![1]);
      expect(e.track.title, e.track.genreSlug).toBe(m![2]);
    }
  });

  it('keeps every fallback track playable', () => {
    for (const city of TAPELESS) {
      const entries = buildTripTape([city], new Map(), genreMap, { total: 6, seed: 2 });
      expect(entries.length, `${city.slug} produced nothing`).toBeGreaterThan(0);
      for (const e of entries) {
        expect(e.track.previewUrl?.startsWith('https://'), `${city.slug} :: ${e.track.title}`).toBe(true);
      }
    }
  });

  it('mixes tape-backed and fallback legs in one trip without collision', () => {
    const fallbackCity = TAPELESS[0] ?? by('tokyo');
    const entries = buildTripTape([by('paris'), fallbackCity], realTapes, genreMap, { total: 12, seed: 1 });
    const whys = new Set(entries.map(e => e.track.why));
    expect(whys.has('preview'), 'no fallback leg present').toBe(true);
    expect([...whys].some(w => w !== 'preview'), 'no tape-backed leg present').toBe(true);
    const artists = entries.map(e => e.track.artist.toLowerCase());
    expect(new Set(artists).size).toBe(artists.length);
  });
});

describe('buildTripTape — edge cases', () => {
  it('returns nothing for an empty itinerary or a zero budget', () => {
    expect(buildTripTape([], realTapes, genreMap, { total: 24 })).toEqual([]);
    expect(buildTripTape(DEMO, realTapes, genreMap, { total: 0 })).toEqual([]);
  });

  it('gives the earliest legs the remainder when the budget does not divide', () => {
    const entries = buildTripTape(DEMO, realTapes, genreMap, { total: 10, seed: 1 });
    const perLeg = DEMO.map((_, i) => entries.filter(e => e.legIndex === i).length);
    expect(perLeg.reduce((a, b) => a + b, 0)).toBe(10);
    expect(perLeg).toEqual([4, 3, 3]);
  });

  it('drops legs it has no budget for rather than throwing', () => {
    const entries = buildTripTape(DEMO, realTapes, genreMap, { total: 2, seed: 1 });
    expect(entries).toHaveLength(2);
    expect(entries.map(e => e.legIndex)).toEqual([0, 1]);
  });

  it('survives a genre map with nothing in it', () => {
    const entries = buildTripTape(DEMO, realTapes, {}, { total: 12, seed: 1 });
    expect(entries).toHaveLength(12);
    expect(entries.some(e => e.isBridge), 'bridged with no embedding to bridge on').toBe(false);
  });

  it('survives a city whose tape is explicitly null', () => {
    const nulled = new Map<string, CityTape | null>([['paris', null]]);
    const entries = buildTripTape([by('paris')], nulled, genreMap, { total: 5, seed: 1 });
    expect(entries).toHaveLength(5);
    expect(entries.every(e => e.track.why === 'preview')).toBe(true);
  });
});

describe('buildTripTape — an empty tape is not a tape', () => {
  it('falls back to genre previews when a tape has no usable tracks', () => {
    // loadCityTape prunes expired previews, so a leg can arrive with an empty
    // track list. `?? ` would have accepted that and produced a silent chapter.
    const emptied = new Map<string, CityTape | null>([
      ['paris', { citySlug: 'paris', seed: 1, tracks: [] }],
    ]);
    const entries = buildTripTape([by('paris')], emptied, genreMap, { total: 6, seed: 1 });
    expect(entries).toHaveLength(6);
    expect(entries.every(e => e.track.why === 'preview')).toBe(true);
    expect(entries.every(e => e.track.previewUrl.startsWith('https://'))).toBe(true);
  });

  it('mixes an emptied leg with a healthy one', () => {
    const mixed = new Map<string, CityTape | null>([
      ['paris', realTapes.get('paris')!],
      ['amsterdam', { citySlug: 'amsterdam', seed: 1, tracks: [] }],
    ]);
    const entries = buildTripTape([by('paris'), by('amsterdam')], mixed, genreMap, { total: 8, seed: 1 });
    expect(entries.filter(e => e.legIndex === 0)).toHaveLength(4);
    expect(entries.filter(e => e.legIndex === 1)).toHaveLength(4);
    expect(entries.filter(e => e.legIndex === 1).every(e => e.track.why === 'preview')).toBe(true);
  });
});
