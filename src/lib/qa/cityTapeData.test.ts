import { existsSync, readFileSync, readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { indexData } from '../data';
import type { City, CityTape, GenreInfo } from '../types';

/**
 * QA-CORE: contract for the GENERATED tapes in public/data/cityplaylists/.
 *
 * These are build artefacts of scripts/build-city-tapes.ts, so they can drift
 * from the engine's guarantees without any code change failing. The directory
 * is globbed rather than hardcoded — new cities are picked up automatically.
 */

const DIR = 'public/data/cityplaylists';
const cities: City[] = JSON.parse(readFileSync('public/data/cities.json', 'utf8'));
const genreMap: Record<string, GenreInfo> = JSON.parse(readFileSync('public/data/genres.json', 'utf8'));
const rawPlaylists = JSON.parse(readFileSync('public/data/playlists.json', 'utf8'));
const data = indexData(cities, genreMap, rawPlaylists);

const files = existsSync(DIR) ? readdirSync(DIR).filter(f => f.endsWith('.json')) : [];
const tapes: Array<{ file: string; slug: string; tape: CityTape }> = files.map(file => ({
  file,
  slug: file.replace(/\.json$/, ''),
  tape: JSON.parse(readFileSync(`${DIR}/${file}`, 'utf8')),
}));

const MAX_PER_ARTIST = 2;
const LOCAL_PREFIX = '/data/cityplaylists/audio/';
/** Cities we actually demo — these have their media localized into public/. */
const DEMO = ['paris', 'amsterdam', 'berlin'];
const isDemo = (slug: string) => DEMO.includes(slug);
/** `build:tapes --all` can emit a tape with no sourceable tracks; that is fine,
 *  loadCityTape turns it into null and the city falls back to genre previews. */
const nonEmpty = () => tapes.filter(t => t.tape.tracks.length > 0);
const COVER_PREFIX = '/data/cityplaylists/covers/';
const normArtist = (s: string) => s.trim().toLowerCase();
const songKey = (t: { artist: string; title: string }) => `${normArtist(t.artist)}|${t.title.trim().toLowerCase()}`;

describe('generated city tapes', () => {
  it('exist for every city on the demo route', () => {
    for (const slug of ['paris', 'amsterdam', 'berlin']) {
      expect(files, `no generated tape for ${slug}`).toContain(`${slug}.json`);
    }
  });

  it('name themselves after their own file and a real city', () => {
    for (const { file, slug, tape } of tapes) {
      expect(tape.citySlug, `${file} citySlug mismatch`).toBe(slug);
      expect(data.cityBySlug.has(slug), `${file} is not a city in cities.json`).toBe(true);
      expect(Number.isFinite(tape.seed), `${file} has no usable seed`).toBe(true);
    }
  });

  it('carry a full, playable track list on the demo route', () => {
    for (const { file, tape } of tapes.filter(t => isDemo(t.slug))) {
      expect(tape.tracks.length, `${file} is short`).toBeGreaterThanOrEqual(15);
      for (const t of tape.tracks) {
        expect(t.previewUrl?.startsWith(LOCAL_PREFIX), `${file} :: ${t.title} preview is not localized`).toBe(true);
        expect(t.title.trim().length, `${file} :: empty title`).toBeGreaterThan(0);
        expect(t.artist.trim().length, `${file} :: empty artist`).toBeGreaterThan(0);
        expect(['exemplar', 'related', 'search'], `${file} :: ${t.title} why`).toContain(t.why);
        // deezerUrl is an attribution link the user clicks — it stays remote.
        expect(t.deezerUrl === null || t.deezerUrl.startsWith('https://'), `${file} :: deezerUrl`).toBe(true);
        expect(t.cover === null || t.cover.startsWith(COVER_PREFIX), `${file} :: ${t.title} cover is not localized`).toBe(true);
      }
    }
  });

  it('respect the artist cap and never repeat a song within a city', () => {
    for (const { file, tape } of tapes) {
      const perArtist = new Map<string, number>();
      for (const t of tape.tracks) {
        const k = normArtist(t.artist);
        perArtist.set(k, (perArtist.get(k) ?? 0) + 1);
      }
      for (const [artist, n] of perArtist) {
        expect(n, `${file} :: ${artist} appears ${n} times`).toBeLessThanOrEqual(MAX_PER_ARTIST);
      }
      const songs = tape.tracks.map(songKey);
      expect(new Set(songs).size, `${file} repeats a song`).toBe(songs.length);
    }
  });

  it('only use genres the city actually listens to', () => {
    for (const { file, slug, tape } of tapes) {
      const own = new Set(data.cityBySlug.get(slug)!.genres.map(g => g.slug));
      for (const t of tape.tracks) {
        expect(own.has(t.genreSlug), `${file} :: ${t.genreSlug} is not a ${slug} genre`).toBe(true);
        expect(genreMap[t.genreSlug], `${file} :: ${t.genreSlug} missing from genres.json`).toBeTruthy();
      }
    }
  });

  it('spread the demo route across several genres rather than collapsing onto one', () => {
    for (const { file, tape } of tapes.filter(t => isDemo(t.slug))) {
      const used = new Set(tape.tracks.map(t => t.genreSlug));
      expect(used.size, `${file} draws on only ${used.size} genre(s)`).toBeGreaterThanOrEqual(3);
    }
  });

  it('never emit a tape with tracks but no genre attribution', () => {
    for (const { file, tape } of nonEmpty()) {
      expect(new Set(tape.tracks.map(t => t.genreSlug)).size, `${file}`).toBeGreaterThanOrEqual(1);
    }
  });

  it('order each tape by its genre chapters, strongest city genre first', () => {
    for (const { file, slug, tape } of tapes) {
      const rank = new Map(data.cityBySlug.get(slug)!.genres.map((g, i) => [g.slug, i]));
      const firstAppearance = [...new Set(tape.tracks.map(t => t.genreSlug))].map(s => rank.get(s)!);
      expect(firstAppearance, `${file} chapters are out of affinity order`)
        .toEqual([...firstAppearance].sort((a, b) => a - b));
    }
  });

  it('back every demo-route preview with a real audio file on disk', () => {
    for (const { file, tape } of tapes.filter(t => isDemo(t.slug))) {
      for (const t of tape.tracks) {
        const path = join('public', t.previewUrl);
        expect(existsSync(path), `${file} :: ${t.title} points at missing ${path}`).toBe(true);
        // A 30s 128kbps preview is ~450KB; anything tiny is a truncated download.
        expect(statSync(path).size, `${file} :: ${t.title} audio looks truncated`).toBeGreaterThan(50_000);
      }
    }
  });

  it('back every demo-route cover with a real image on disk', () => {
    for (const { file, tape } of tapes.filter(t => isDemo(t.slug))) {
      for (const t of tape.tracks) {
        if (!t.cover) continue;
        const path = join('public', t.cover);
        expect(existsSync(path), `${file} :: ${t.title} cover missing at ${path}`).toBe(true);
        expect(statSync(path).size, `${file} :: ${t.title} cover looks truncated`).toBeGreaterThan(1_000);
      }
    }
  });

  it('loads no third-party resource at runtime for the demo route', () => {
    for (const { file, tape } of tapes.filter(t => isDemo(t.slug))) {
      for (const t of tape.tracks) {
        for (const [field, value] of [['previewUrl', t.previewUrl], ['cover', t.cover]] as const) {
          expect(value === null || value.startsWith('/data/'), `${file} :: ${t.title} ${field} is remote: ${value}`).toBe(true);
        }
      }
    }
  });

  it('leaves every track re-resolvable if a preview ever needs rebuilding', () => {
    for (const { file, tape } of tapes) {
      for (const t of tape.tracks) {
        expect(t.deezerUrl, `${file} :: ${t.title}`).toMatch(/^https:\/\/www\.deezer\.com\/track\/\d+$/);
      }
    }
  });

  it('keeps the demo cities sounding distinct — the point of the uniqueness decay', () => {
    const demo = tapes.filter(t => isDemo(t.slug));
    for (let i = 0; i < demo.length; i++) {
      for (let j = i + 1; j < demo.length; j++) {
        const a = new Set(demo[i].tape.tracks.map(t => normArtist(t.artist)));
        const shared = demo[j].tape.tracks.filter(t => a.has(normArtist(t.artist)));
        expect(shared.length, `${demo[i].slug} and ${demo[j].slug} share ${shared.map(t => t.artist).join(', ')}`)
          .toBe(0);
      }
    }
  });

  it('keeps cross-city song reuse rare across the whole 314-city corpus', () => {
    // The 0.5^n decay suppresses reuse but cannot eliminate it once every city
    // is generated — a shared track between two distant cities is honest. This
    // pins the rate so a regression in the decay shows up as a jump.
    const seen = new Map<string, string>();
    const repeats: string[] = [];
    let total = 0;
    for (const { slug, tape } of tapes) {
      for (const t of tape.tracks) {
        total++;
        const k = songKey(t);
        if (seen.has(k)) repeats.push(`${t.artist} – ${t.title} (${seen.get(k)} + ${slug})`);
        else seen.set(k, slug);
      }
    }
    const rate = repeats.length / Math.max(total, 1);
    expect(rate, `${repeats.length}/${total} tracks repeat across cities:\n${repeats.slice(0, 5).join('\n')}`)
      .toBeLessThan(0.08);
  });
});
