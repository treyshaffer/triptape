import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { buildTripMix } from '../comboPlaylist';
import { indexData } from '../data';
import type { City, GenreInfo, TripStop } from '../types';

/**
 * QA-CORE: sweep every engine invariant across many real routes at once.
 *
 * Routes are drawn with the engine's own mulberry32 from a fixed seed, so this
 * is a wide sweep, not a flaky one — a failure names the exact route and seed.
 */

const cities: City[] = JSON.parse(readFileSync('public/data/cities.json', 'utf8'));
const genreMap: Record<string, GenreInfo> = JSON.parse(readFileSync('public/data/genres.json', 'utf8'));
const rawPlaylists = JSON.parse(readFileSync('public/data/playlists.json', 'utf8'));
const data = indexData(cities, genreMap, rawPlaylists);

/** Same PRNG the engine uses — keeps route generation reproducible. */
function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a |= 0; a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

interface Case { legs: City[]; seed: number; perLegLimit: number }

/** 300 distinct routes: 1–6 distinct cities, varied limits and seeds. */
function cases(): Case[] {
  const rng = mulberry32(20260820);
  const out: Case[] = [];
  for (let n = 0; n < 300; n++) {
    const count = 1 + Math.floor(rng() * 6);
    const legs: City[] = [];
    const used = new Set<string>();
    while (legs.length < count) {
      const c = cities[Math.floor(rng() * cities.length)];
      if (used.has(c.slug)) continue;
      used.add(c.slug);
      legs.push(c);
    }
    out.push({ legs, seed: 1 + Math.floor(rng() * 10000), perLegLimit: 1 + Math.floor(rng() * 9) });
  }
  return out;
}

const ALL = cases();
const label = (c: Case) => `${c.legs.map(l => l.slug).join('→')} seed=${c.seed} limit=${c.perLegLimit}`;
const run = (c: Case) => buildTripMix(c.legs, data.genres, data.playlists, { seed: c.seed, perLegLimit: c.perLegLimit });
const chapterOf = (stops: TripStop[], i: number) => stops.filter(s => s.legIndex === i);

describe('buildTripMix — 300-route invariant sweep', () => {
  it('covers a genuine spread of route shapes', () => {
    expect(ALL).toHaveLength(300);
    expect(new Set(ALL.map(c => c.legs.length)).size).toBeGreaterThan(4);
    expect(new Set(ALL.flatMap(c => c.legs.map(l => l.slug))).size).toBeGreaterThan(150);
  });

  it('keeps chapters in itinerary order on every route', () => {
    for (const c of ALL) {
      const order = run(c).map(s => s.legIndex);
      expect(order, label(c)).toEqual([...order].sort((a, b) => a - b));
    }
  });

  it('never repeats a genre across chapters on any route', () => {
    for (const c of ALL) {
      const slugs = run(c).map(s => s.genre.slug);
      expect(new Set(slugs).size, label(c)).toBe(slugs.length);
    }
  });

  it('always awards a genre to the city that scores it highest', () => {
    for (const c of ALL) {
      for (const stop of run(c)) {
        const best = Math.max(...c.legs.map(l => l.genres.find(g => g.slug === stop.genre.slug)?.score ?? -1));
        expect(stop.genre.score, `${label(c)} :: ${stop.genre.slug}`).toBe(best);
      }
    }
  });

  it('flags zero bridges on leg 0 and at most one on every later leg, always first', () => {
    for (const c of ALL) {
      const stops = run(c);
      c.legs.forEach((_, i) => {
        const chapter = chapterOf(stops, i);
        const bridges = chapter.filter(s => s.isBridge);
        expect(bridges.length, `${label(c)} leg ${i}`).toBeLessThanOrEqual(i === 0 ? 0 : 1);
        if (bridges.length) expect(chapter[0].isBridge, `${label(c)} leg ${i} bridge not first`).toBe(true);
      });
    }
  });

  it('holds every chapter to the leg limit and to real genres of its own city', () => {
    for (const c of ALL) {
      const stops = run(c);
      c.legs.forEach((city, i) => {
        const chapter = chapterOf(stops, i);
        expect(chapter.length, `${label(c)} leg ${i} overshot the limit`).toBeLessThanOrEqual(c.perLegLimit);
        for (const stop of chapter) {
          expect(stop.citySlug, label(c)).toBe(city.slug);
          expect(city.genres.some(g => g.slug === stop.genre.slug), `${label(c)} ${stop.genre.slug}`).toBe(true);
        }
      });
    }
  });

  it('sorts every chapter after its bridge by descending score', () => {
    for (const c of ALL) {
      const stops = run(c);
      c.legs.forEach((_, i) => {
        const tail = chapterOf(stops, i).slice(1);
        for (let k = 1; k < tail.length; k++) {
          expect(tail[k - 1].genre.score >= tail[k].genre.score, `${label(c)} leg ${i}`).toBe(true);
        }
      });
    }
  });

  it('emits a well-formed stop every time', () => {
    for (const c of ALL) {
      for (const stop of run(c)) {
        expect(typeof stop.cityName === 'string' && stop.cityName.length > 0, label(c)).toBe(true);
        expect(stop.playlistId === null || /^[A-Za-z0-9]{22}$/.test(stop.playlistId), label(c)).toBe(true);
        expect(typeof stop.isBridge, label(c)).toBe('boolean');
        expect(Number.isInteger(stop.legIndex) && stop.legIndex >= 0, label(c)).toBe(true);
        expect(stop.genre.previewUrl === null || stop.genre.previewUrl.startsWith('https://'), label(c)).toBe(true);
      }
    }
  });

  it('reproduces every route exactly from its seed', () => {
    for (const c of ALL) expect(run(c), label(c)).toEqual(run(c));
  });

  it('gives every city on every route at least one stop', () => {
    for (const c of ALL) {
      const stops = run(c);
      c.legs.forEach((city, i) => {
        expect(chapterOf(stops, i).length, `${label(c)} :: ${city.slug} got no stops`).toBeGreaterThan(0);
      });
    }
  });
});
