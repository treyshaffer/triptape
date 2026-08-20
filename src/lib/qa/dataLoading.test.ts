import { existsSync, readFileSync, readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { loadCityTape, loadData } from '../data';

/**
 * QA-CORE: the startup path. `loadData`/`loadCityTape` are the only code that
 * decides what the app can show, and neither had coverage. Every request is
 * stubbed — this suite never touches the network.
 */

const PUBLIC = 'public';

/** Every `/data/` path literal that appears in app source (tests excluded). */
function referencedDataPaths(): { fixed: string[]; dynamic: string[] } {
  const fixed = new Set<string>();
  const dynamic = new Set<string>();
  const walk = (dir: string) => {
    for (const entry of readdirSync(dir)) {
      const p = join(dir, entry);
      if (statSync(p).isDirectory()) { walk(p); continue; }
      if (!/\.(ts|tsx)$/.test(entry) || /\.test\.tsx?$/.test(entry)) continue;
      // Strip comments first — a doc comment mentioning a /data/ path is not a fetch.
      const src = readFileSync(p, 'utf8')
        .replace(/\/\*[\s\S]*?\*\//g, '')
        .replace(/(^|[^:])\/\/.*$/gm, '$1');
      for (const m of src.matchAll(/['"`](\/data\/[^'"`]*)['"`]/g)) {
        (m[1].includes('${') ? dynamic : fixed).add(m[1]);
      }
    }
  };
  walk('src');
  return { fixed: [...fixed], dynamic: [...dynamic] };
}

describe('bundled data files', () => {
  it('exist on disk for every fixed /data/ path the app fetches', () => {
    const { fixed } = referencedDataPaths();
    expect(fixed.length, 'no /data/ references found — did the loader move?').toBeGreaterThan(3);
    for (const ref of fixed) {
      expect(existsSync(join(PUBLIC, ref)), `${ref} is fetched by src/ but missing from public/`).toBe(true);
    }
  });

  it('back every templated /data/ path with a real directory', () => {
    const { dynamic } = referencedDataPaths();
    for (const ref of dynamic) {
      const dir = join(PUBLIC, ref.slice(0, ref.indexOf('${')));
      expect(existsSync(dir), `${ref} resolves into ${dir}, which does not exist`).toBe(true);
    }
  });

  it('are all valid JSON', () => {
    const { fixed } = referencedDataPaths();
    for (const ref of fixed) {
      expect(() => JSON.parse(readFileSync(join(PUBLIC, ref), 'utf8')), `${ref} is not valid JSON`).not.toThrow();
    }
  });
});

describe('loadCityTape', () => {
  afterEach(() => vi.unstubAllGlobals());

  const ok = (body: unknown) =>
    vi.fn(async (url: string) => {
      void url;
      return { ok: true, status: 200, json: async () => body } as unknown as Response;
    });

  const playable = {
    title: 'Song', artist: 'Artist', previewUrl: '/data/cityplaylists/audio/1.mp3',
    deezerUrl: null, cover: null, genreSlug: 'g', why: 'exemplar' as const,
  };

  it('fetches the tape for the requested slug', async () => {
    const body = { citySlug: 'paris', seed: 1, tracks: [playable] };
    const fetchMock = ok(body);
    vi.stubGlobal('fetch', fetchMock);
    const tape = await loadCityTape('paris');
    expect(String(fetchMock.mock.calls[0][0])).toBe('/data/cityplaylists/paris.json');
    expect(tape).toEqual(body);
  });

  it('returns null for a city with no generated tape', async () => {
    vi.stubGlobal('fetch', vi.fn(async (url: string) => {
      void url;
      return { ok: false, status: 404, json: async () => ({}) } as unknown as Response;
    }));
    expect(await loadCityTape('nowhere')).toBeNull();
  });

  it('returns null rather than throwing when the request fails', async () => {
    vi.stubGlobal('fetch', vi.fn(async (): Promise<Response> => { throw new Error('offline'); }));
    expect(await loadCityTape('paris')).toBeNull();
  });

  it('returns null rather than throwing on a malformed body', async () => {
    vi.stubGlobal('fetch', vi.fn(async (): Promise<Response> => ({
      ok: true, status: 200, json: async () => { throw new SyntaxError('bad json'); },
    }) as unknown as Response));
    expect(await loadCityTape('paris')).toBeNull();
  });

  it('loads the demo-route tapes intact', async () => {
    const dir = 'public/data/cityplaylists';
    for (const slug of ['paris', 'amsterdam', 'berlin']) {
      const body = JSON.parse(readFileSync(join(dir, `${slug}.json`), 'utf8'));
      vi.stubGlobal('fetch', ok(body));
      const tape = await loadCityTape(slug);
      expect(tape?.citySlug, slug).toBe(body.citySlug);
      expect(tape?.tracks.length, `${slug} lost tracks at load`).toBe(body.tracks.length);
    }
  });

  it('never throws on any bundled tape, however stale', async () => {
    // The other 311 cities hold signed Deezer urls that expire in minutes, so
    // most load as null — that is the designed fallback, not a failure.
    const dir = 'public/data/cityplaylists';
    for (const file of readdirSync(dir).filter(f => f.endsWith('.json'))) {
      const body = JSON.parse(readFileSync(join(dir, file), 'utf8'));
      vi.stubGlobal('fetch', ok(body));
      const tape = await loadCityTape(file.replace(/\.json$/, ''));
      expect(tape === null || tape.tracks.length > 0, `${file} loaded an empty non-null tape`).toBe(true);
    }
  });
});

describe('loadData', () => {
  afterEach(() => vi.unstubAllGlobals());

  /** Serve the real bundled files, so the wiring is checked against real shapes. */
  const serveReal = () =>
    vi.fn(async (url: string) => {
      const path = join(PUBLIC, String(url));
      if (!existsSync(path)) return { ok: false, status: 404, json: async () => ({}) } as unknown as Response;
      return { ok: true, status: 200, json: async () => JSON.parse(readFileSync(path, 'utf8')) } as unknown as Response;
    });

  it('requests exactly the four startup files', async () => {
    const fetchMock = serveReal();
    vi.stubGlobal('fetch', fetchMock);
    await loadData();
    expect(fetchMock.mock.calls.map(c => String(c[0])).sort()).toEqual([
      '/data/cities.json', '/data/citygeo.json', '/data/genres.json', '/data/playlists.json',
    ]);
  });

  it('indexes the real dataset into a usable AppData', async () => {
    vi.stubGlobal('fetch', serveReal());
    const data = await loadData();
    expect(data.cities).toHaveLength(314);
    expect(data.cityBySlug.size).toBe(314);
    expect(data.cityBySlug.get('paris')?.name).toBe('Paris');
    expect(Object.keys(data.genres).length).toBe(6291);
    expect(data.geo.paris).toBeTruthy();
    // playlists are flattened from { sound } records, not passed through raw.
    const [slug, id] = Object.entries(data.playlists)[0];
    expect(typeof id, `${slug} playlist id`).toBe('string');
    expect(id).toMatch(/^[A-Za-z0-9]{22}$/);
  });

  it('rejects — rather than resolving half-loaded — when a data file is missing', async () => {
    // Documents current behaviour: App.tsx catches this and logs, leaving the
    // app on its loading state. A partial AppData would be worse.
    vi.stubGlobal('fetch', vi.fn(async (url: string) => {
      if (String(url).includes('citygeo')) {
        return { ok: false, status: 404, json: async () => { throw new SyntaxError('not json'); } } as unknown as Response;
      }
      const path = join(PUBLIC, String(url));
      return { ok: true, status: 200, json: async () => JSON.parse(readFileSync(path, 'utf8')) } as unknown as Response;
    }));
    await expect(loadData()).rejects.toBeTruthy();
  });
});

describe('loadCityTape — expired previews', () => {
  afterEach(() => vi.unstubAllGlobals());

  const signed = (secondsFromNow: number) =>
    `https://cdnt-preview.dzcdn.net/api/1/1/a/b.mp3?hdnea=exp=${Math.floor(Date.now() / 1000) + secondsFromNow}~acl=/x~hmac=deadbeef`;
  const track = (previewUrl: string, title = 'Song') => ({
    title, artist: `Artist ${title}`, previewUrl,
    deezerUrl: 'https://www.deezer.com/track/1', cover: null, genreSlug: 'g', why: 'exemplar' as const,
  });
  const serve = (body: unknown) =>
    vi.fn(async (url: string) => {
      void url;
      return { ok: true, status: 200, json: async () => body } as unknown as Response;
    });

  it('drops tracks whose Deezer signature has lapsed', async () => {
    vi.stubGlobal('fetch', serve({
      citySlug: 'x', seed: 1,
      tracks: [track(signed(-60), 'dead'), track(signed(3600), 'alive'), track('/data/cityplaylists/audio/1.mp3', 'local')],
    }));
    const tape = await loadCityTape('x');
    expect(tape?.tracks.map(t => t.title)).toEqual(['alive', 'local']);
  });

  it('returns null when every preview has expired, so the caller can fall back', async () => {
    // An all-dead tape is worse than no tape: no tape falls back to unsigned
    // genre previews, which always play.
    vi.stubGlobal('fetch', serve({
      citySlug: 'x', seed: 1, tracks: [track(signed(-1), 'a'), track(signed(-999), 'b')],
    }));
    expect(await loadCityTape('x')).toBeNull();
  });

  it('keeps localized previews forever — they carry no signature', async () => {
    vi.stubGlobal('fetch', serve({
      citySlug: 'x', seed: 1,
      tracks: [track('/data/cityplaylists/audio/1.mp3'), track('/data/cityplaylists/audio/2.mp3', 'b')],
    }));
    expect((await loadCityTape('x'))?.tracks).toHaveLength(2);
  });

  it('keeps unsigned remote previews, such as Spotify', async () => {
    vi.stubGlobal('fetch', serve({
      citySlug: 'x', seed: 1, tracks: [track('https://p.scdn.co/mp3-preview/abc')],
    }));
    expect((await loadCityTape('x'))?.tracks).toHaveLength(1);
  });

  it('keeps the demo route intact through the load path', async () => {
    // Guards the demo: if paris/amsterdam/berlin ever go stale, this goes red.
    const dir = 'public/data/cityplaylists';
    for (const slug of ['paris', 'amsterdam', 'berlin']) {
      const body = JSON.parse(readFileSync(join(dir, `${slug}.json`), 'utf8'));
      vi.stubGlobal('fetch', serve(body));
      const tape = await loadCityTape(slug);
      expect(tape, `${slug} loads as an empty/expired tape — run: npm run tapes:localize`).not.toBeNull();
      expect(tape!.tracks.length, `${slug} lost tracks to expiry`).toBe(body.tracks.length);
    }
  });
});
