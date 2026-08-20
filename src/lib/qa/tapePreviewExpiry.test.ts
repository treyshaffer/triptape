import { readFileSync, readdirSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { isPreviewPlayable } from '../data.ts';
import type { City, CityTape, GenreInfo } from '../types';

/**
 * QA-CORE: no city may end up silent.
 *
 * Deezer CDN previews are Akamai-signed (`?hdnea=exp=…`) and lapse within
 * minutes of the build, so a committed tape full of them plays nothing.
 * Two mechanisms keep the app audible, and this file guards both:
 *   - the cities we actually demo have their previews localized into public/,
 *     so they can never expire;
 *   - every other city's tape is pruned at load, falling back to the unsigned
 *     Spotify genre previews, which have no expiry at all.
 */

const DIR = 'public/data/cityplaylists';
const DEMO = ['paris', 'amsterdam', 'berlin'];
const LOCAL_PREFIX = '/data/cityplaylists/audio/';

const cities: City[] = JSON.parse(readFileSync('public/data/cities.json', 'utf8'));
const genreMap: Record<string, GenreInfo> = JSON.parse(readFileSync('public/data/genres.json', 'utf8'));
const tapes = readdirSync(DIR)
  .filter(f => f.endsWith('.json'))
  .map(file => ({ file, slug: file.replace(/\.json$/, ''), tape: JSON.parse(readFileSync(`${DIR}/${file}`, 'utf8')) as CityTape }));

const expiryOf = (url: string): number | null => {
  const m = /[?&]hdnea=exp=(\d+)/.exec(url ?? '');
  return m ? Number(m[1]) : null;
};

describe('demo-route tapes are permanent', () => {
  it('exist and are fully localized', () => {
    for (const slug of DEMO) {
      const entry = tapes.find(t => t.slug === slug);
      expect(entry, `no tape for ${slug}`).toBeTruthy();
      expect(entry!.tape.tracks.length, `${slug} tape is empty`).toBeGreaterThanOrEqual(15);
      for (const t of entry!.tape.tracks) {
        expect(
          t.previewUrl.startsWith(LOCAL_PREFIX),
          `${slug}: "${t.title}" is still a remote url — run: npm run tapes:localize`,
        ).toBe(true);
      }
    }
  });

  it('carry no expiring signature', () => {
    for (const slug of DEMO) {
      for (const t of tapes.find(x => x.slug === slug)!.tape.tracks) {
        expect(expiryOf(t.previewUrl), `${slug}: "${t.title}" is signed and will expire`).toBeNull();
      }
    }
  });

  it('survive the load-time expiry prune with every track intact', () => {
    for (const slug of DEMO) {
      const { tape } = tapes.find(x => x.slug === slug)!;
      const kept = tape.tracks.filter(t => isPreviewPlayable(t.previewUrl));
      expect(kept.length, `${slug} loses tracks at load`).toBe(tape.tracks.length);
    }
  });
});

describe('every city stays audible', () => {
  // The real guarantee: whatever state its tape is in, a city can always play
  // something — either its tape, or the genre previews it falls back to.
  it('has a playable path for all 314 cities', () => {
    const silent: string[] = [];
    for (const city of cities) {
      const entry = tapes.find(t => t.slug === city.slug);
      const liveTape = (entry?.tape.tracks ?? []).filter(t => isPreviewPlayable(t.previewUrl));
      const fallback = city.genres.filter(g => g.previewUrl);
      if (liveTape.length === 0 && fallback.length === 0) silent.push(city.slug);
    }
    expect(silent, `these cities can play nothing at all: ${silent.join(', ')}`).toEqual([]);
  });

  it('gives every city an unsigned fallback that cannot expire', () => {
    for (const city of cities) {
      const fallback = city.genres.filter(g => g.previewUrl);
      expect(fallback.length, `${city.slug} has no genre preview to fall back on`).toBeGreaterThan(0);
      for (const g of fallback) {
        expect(expiryOf(g.previewUrl!), `${city.slug}/${g.slug} fallback is signed`).toBeNull();
      }
    }
  });

  it('confirms Spotify genre previews are unsigned across the whole map', () => {
    for (const [slug, g] of Object.entries(genreMap)) {
      expect(expiryOf(g.previewUrl), `${slug} preview is now signed — it will rot like the tapes`).toBeNull();
    }
  });
});

describe('the long tail of non-demo tapes', () => {
  it('is allowed to hold remote urls, because they get pruned at load', () => {
    // Not an assertion about freshness — just that anything signed is
    // recognised as expirable, so isPreviewPlayable can drop it.
    for (const { file, tape } of tapes) {
      for (const t of tape.tracks) {
        const signed = expiryOf(t.previewUrl) !== null;
        const local = t.previewUrl.startsWith(LOCAL_PREFIX);
        expect(signed || local, `${file}: "${t.title}" is neither localized nor a signed url we can reason about`).toBe(true);
      }
    }
  });

  it('keeps every track re-resolvable so previews can be rebuilt or localized', () => {
    for (const { file, tape } of tapes) {
      for (const t of tape.tracks) {
        expect(t.deezerUrl, `${file}: "${t.title}" has no deezerUrl`).toMatch(/^https:\/\/www\.deezer\.com\/track\/\d+$/);
      }
    }
  });
});
