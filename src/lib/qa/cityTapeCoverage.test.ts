import { existsSync, readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { cityTapeFromGenres, parseExample } from '../cityTape.ts';
import { isPreviewPlayable } from '../data.ts';
import type { City, CityTape, GenreInfo } from '../types';

/**
 * QA-CORE: the core promise — every city has a playable, city-specific tape.
 *
 * Generated tapes exist for only a handful of cities and their signed Deezer
 * previews expire minutes after the build, so what most cities actually show
 * is `cityTapeFromGenres`. This suite audits that every one of the 314 cities
 * ends up with something to play, and that what it plays is its own.
 */

const cities: City[] = JSON.parse(readFileSync('public/data/cities.json', 'utf8'));
const genreMap: Record<string, GenreInfo> = JSON.parse(readFileSync('public/data/genres.json', 'utf8'));

const TAPE_DIR = 'public/data/cityplaylists';
/** Mirrors App: a generated tape if it still has playable previews, else the fallback. */
function effectiveTape(city: City): CityTape {
  const path = `${TAPE_DIR}/${city.slug}.json`;
  if (existsSync(path)) {
    const generated = JSON.parse(readFileSync(path, 'utf8')) as CityTape;
    const live = generated.tracks.filter(t => isPreviewPlayable(t.previewUrl));
    if (live.length > 0) return { ...generated, tracks: live };
  }
  return cityTapeFromGenres(city);
}

describe('every city has a playable tape', () => {
  const tapes = cities.map(c => ({ city: c, tape: effectiveTape(c) }));

  it('gives all 314 cities at least one playable track', () => {
    const silent = tapes.filter(t => t.tape.tracks.length === 0).map(t => t.city.slug);
    expect(silent, `these cities show an empty tape: ${silent.join(', ')}`).toEqual([]);
    expect(tapes).toHaveLength(314);
  });

  it('gives every track a real title, artist and playable preview', () => {
    for (const { city, tape } of tapes) {
      for (const t of tape.tracks) {
        expect(t.title.trim().length, `${city.slug}: empty title`).toBeGreaterThan(0);
        expect(t.artist.trim().length, `${city.slug}: empty artist`).toBeGreaterThan(0);
        expect(isPreviewPlayable(t.previewUrl), `${city.slug}: ${t.title} is not playable`).toBe(true);
        expect(
          t.previewUrl.startsWith('https://') || t.previewUrl.startsWith('/data/'),
          `${city.slug}: odd preview url ${t.previewUrl}`,
        ).toBe(true);
      }
    }
  });

  it('never shows the raw everynoise string as a title on a fallback track', () => {
    // Checked exactly, not by shape: a correctly parsed title can still end in
    // a quoted phrase (film credits, classical works), so the regression to
    // guard is title === the whole `Artist "Title"` string, nothing looser.
    for (const { city, tape } of tapes) {
      for (const t of tape.tracks.filter(x => x.why === 'preview')) {
        const raw = genreMap[t.genreSlug]?.example;
        expect(t.title, `${city.slug}: title is the unparsed example`).not.toBe(raw);
        expect(t.artist, `${city.slug}: artist is the genre name`).not.toBe(genreMap[t.genreSlug]?.name);
      }
    }
  });

  it('parses every fallback track back to the example it came from', () => {
    for (const { city, tape } of tapes) {
      for (const t of tape.tracks.filter(x => x.why === 'preview')) {
        const ex = parseExample(genreMap[t.genreSlug]?.example ?? null);
        if (!ex) continue;
        expect(t.artist, `${city.slug}/${t.genreSlug}`).toBe(ex.artist);
        expect(t.title, `${city.slug}/${t.genreSlug}`).toBe(ex.title);
      }
    }
  });

  it('attributes every track to a genre the city actually listens to', () => {
    for (const { city, tape } of tapes) {
      const own = new Set(city.genres.map(g => g.slug));
      for (const t of tape.tracks) {
        expect(own.has(t.genreSlug), `${city.slug}: ${t.genreSlug} is not one of its genres`).toBe(true);
      }
    }
  });

  it('orders tracks by the city\'s own affinity ranking', () => {
    for (const { city, tape } of tapes) {
      const rank = new Map(city.genres.map((g, i) => [g.slug, i]));
      const firstSeen = [...new Set(tape.tracks.map(t => t.genreSlug))].map(s => rank.get(s)!);
      expect(firstSeen, `${city.slug} chapters are out of affinity order`)
        .toEqual([...firstSeen].sort((a, b) => a - b));
    }
  });

  it('never repeats a song within a city', () => {
    for (const { city, tape } of tapes) {
      const keys = tape.tracks.map(t => `${t.artist.toLowerCase()}|${t.title.toLowerCase()}`);
      expect(new Set(keys).size, `${city.slug} repeats a song`).toBe(keys.length);
    }
  });
});

describe('city tapes are distinctive, not interchangeable', () => {
  const tapes = cities.map(c => ({ city: c, tape: effectiveTape(c) }));

  it('gives almost every city a lead track no other city leads with', () => {
    const leads = new Map<string, string[]>();
    for (const { city, tape } of tapes) {
      const key = `${tape.tracks[0].artist.toLowerCase()}|${tape.tracks[0].title.toLowerCase()}`;
      leads.set(key, [...(leads.get(key) ?? []), city.slug]);
    }
    const shared = [...leads.values()].filter(v => v.length > 1);
    const citiesWithSharedLead = shared.reduce((n, v) => n + v.length, 0);
    expect(citiesWithSharedLead / cities.length, `shared lead tracks: ${shared.slice(0, 3).map(v => v.join('+')).join(', ')}`)
      .toBeLessThan(0.06);
  });

  it('keeps cross-city track reuse low overall', () => {
    const seen = new Map<string, string>();
    let total = 0;
    let repeats = 0;
    for (const { city, tape } of tapes) {
      for (const t of tape.tracks) {
        total++;
        const k = `${t.artist.toLowerCase()}|${t.title.toLowerCase()}`;
        if (seen.has(k)) repeats++;
        else seen.set(k, city.slug);
      }
    }
    expect(repeats / total, `${repeats}/${total} tracks are shared between cities`).toBeLessThan(0.12);
  });

  it('does not collapse a city onto a single artist', () => {
    for (const { city, tape } of tapes) {
      if (tape.tracks.length < 4) continue; // too short for the ratio to mean anything
      const perArtist = new Map<string, number>();
      for (const t of tape.tracks) {
        const k = t.artist.trim().toLowerCase();
        perArtist.set(k, (perArtist.get(k) ?? 0) + 1);
      }
      const top = Math.max(...perArtist.values());
      expect(top / tape.tracks.length, `${city.slug} is ${top}/${tape.tracks.length} one artist`).toBeLessThanOrEqual(0.5);
    }
  });

  it('keeps the demo route on rich, generated tapes', () => {
    for (const slug of ['paris', 'amsterdam', 'berlin']) {
      const { tape } = tapes.find(t => t.city.slug === slug)!;
      expect(tape.tracks.length, `${slug} tape is short`).toBeGreaterThanOrEqual(15);
      expect(new Set(tape.tracks.map(t => t.genreSlug)).size, `${slug} lacks genre spread`).toBeGreaterThanOrEqual(3);
      expect(tape.tracks.every(t => t.why !== 'preview'), `${slug} fell back to genre previews`).toBe(true);
    }
  });
});

describe('cityTapeFromGenres', () => {
  it('honours the track budget and skips genres with no preview', () => {
    const big = cities.find(c => c.genres.filter(g => g.previewUrl).length > 20)!;
    expect(cityTapeFromGenres(big).tracks).toHaveLength(20);
    expect(cityTapeFromGenres(big, 5).tracks).toHaveLength(5);
    for (const t of cityTapeFromGenres(big).tracks) expect(t.previewUrl).toBeTruthy();
  });

  it('is deterministic and labels its provenance', () => {
    const c = cities.find(x => x.slug === 'tokyo')!;
    expect(cityTapeFromGenres(c)).toEqual(cityTapeFromGenres(c));
    expect(cityTapeFromGenres(c).citySlug).toBe('tokyo');
    expect(cityTapeFromGenres(c).tracks.every(t => t.why === 'preview')).toBe(true);
  });

  it('splits the everynoise example into artist and title', () => {
    const c = cities.find(x => x.slug === 'reykjavik')!;
    for (const t of cityTapeFromGenres(c).tracks) {
      const ex = parseExample(genreMap[t.genreSlug].example)!;
      expect(t.artist).toBe(ex.artist);
      expect(t.title).toBe(ex.title);
    }
  });

  it('handles a one-genre city', () => {
    const tiny = cities.find(c => c.genres.filter(g => g.previewUrl).length === 1)!;
    const tape = cityTapeFromGenres(tiny);
    expect(tape.tracks).toHaveLength(1);
    expect(tape.tracks[0].previewUrl).toBeTruthy();
  });

  it('covers every city in the dataset', () => {
    for (const c of cities) {
      expect(cityTapeFromGenres(c).tracks.length, `${c.slug} has no fallback tape`).toBeGreaterThan(0);
    }
  });
});

describe('UI contract: every provenance channel has a label', () => {
  it('CityTapePanel labels every `why` value the type allows', () => {
    // A new channel added to TapeTrack['why'] without a WHY_LABEL entry renders
    // `undefined` in the badge — cheap to miss, and only visible on the rows
    // that use the new channel.
    const types = readFileSync('src/lib/types.ts', 'utf8');
    const union = /why:\s*([^;]+);/.exec(types)?.[1] ?? '';
    const whys = [...union.matchAll(/'([a-z]+)'/g)].map(m => m[1]);
    expect(whys.length, 'could not read the why union from types.ts').toBeGreaterThan(1);

    const panel = readFileSync('src/components/CityTapePanel.tsx', 'utf8');
    const labels = /const WHY_LABEL = \{([^}]*)\}/.exec(panel)?.[1] ?? '';
    for (const why of whys) {
      expect(labels, `CityTapePanel has no WHY_LABEL entry for '${why}'`).toContain(`${why}:`);
    }
  });

  it('uses only `why` values the type allows in every bundled tape', () => {
    const types = readFileSync('src/lib/types.ts', 'utf8');
    const union = /why:\s*([^;]+);/.exec(types)?.[1] ?? '';
    const allowed = new Set([...union.matchAll(/'([a-z]+)'/g)].map(m => m[1]));
    for (const city of cities) {
      for (const t of effectiveTape(city).tracks) {
        expect(allowed.has(t.why), `${city.slug}: unknown why "${t.why}"`).toBe(true);
      }
    }
  });
});
