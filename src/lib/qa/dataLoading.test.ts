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
      const src = readFileSync(p, 'utf8');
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

  it('fetches the tape for the requested slug', async () => {
    const fetchMock = ok({ citySlug: 'paris', seed: 1, tracks: [] });
    vi.stubGlobal('fetch', fetchMock);
    const tape = await loadCityTape('paris');
    expect(String(fetchMock.mock.calls[0][0])).toBe('/data/cityplaylists/paris.json');
    expect(tape).toEqual({ citySlug: 'paris', seed: 1, tracks: [] });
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

  it('loads every tape that has actually been generated', async () => {
    const dir = 'public/data/cityplaylists';
    for (const file of readdirSync(dir).filter(f => f.endsWith('.json'))) {
      const body = JSON.parse(readFileSync(join(dir, file), 'utf8'));
      vi.stubGlobal('fetch', ok(body));
      const tape = await loadCityTape(file.replace(/\.json$/, ''));
      expect(tape?.citySlug, file).toBe(body.citySlug);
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
