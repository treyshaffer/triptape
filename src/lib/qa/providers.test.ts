import { readFileSync } from 'node:fs';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { indexData } from '../data';
import { LocalProvider } from '../providers/LocalProvider';
import { DeezerProvider } from '../providers/DeezerProvider';
import { getProvider } from '../providers/MusicProvider';
import type { AppData } from '../data';
import type { City, GenreInfo } from '../types';

/**
 * QA-CORE: provider contract. The interview constraint is that a live API must
 * never block the product, so the fallback path is what actually matters here.
 * Every request is stubbed — this suite never touches the network.
 */

const cities: City[] = JSON.parse(readFileSync('public/data/cities.json', 'utf8'));
const realGenres: Record<string, GenreInfo> = JSON.parse(readFileSync('public/data/genres.json', 'utf8'));
const rawPlaylists = JSON.parse(readFileSync('public/data/playlists.json', 'utf8'));
const realData = indexData(cities, realGenres, rawPlaylists);

const gi = (over: Partial<GenreInfo> = {}): GenreInfo => ({
  name: 'French Techno', color: '#334455', x: 10, y: 20, popularity: 55,
  previewUrl: 'https://p.scdn.co/mp3-preview/abc', example: 'KeBlack "LAISSE MOI"', ...over,
});

const fixture = (genres: Record<string, GenreInfo>, playlists: Record<string, string> = {}): AppData => ({
  cities: [], cityBySlug: new Map(), genres, playlists, geo: {}, supers: {},
});

describe('LocalProvider', () => {
  it('splits the everynoise example into artist and title', async () => {
    const p = new LocalProvider(fixture({ frenchtechno: gi() }));
    expect(await p.tracksForGenre('frenchtechno')).toEqual([{
      title: 'LAISSE MOI',
      artist: 'KeBlack',
      previewUrl: 'https://p.scdn.co/mp3-preview/abc',
      genreSlug: 'frenchtechno',
      source: 'local',
    }]);
  });

  it('falls back to the genre name when the example is not Artist "Title"', async () => {
    const p = new LocalProvider(fixture({ x: gi({ example: 'no quotes here' }) }));
    const [t] = await p.tracksForGenre('x');
    expect(t).toMatchObject({ title: 'French Techno', artist: 'Unknown artist' });
  });

  it('returns nothing for an unknown genre or one with no preview', async () => {
    const p = new LocalProvider(fixture({ nopreview: gi({ previewUrl: '' }) }));
    expect(await p.tracksForGenre('nope')).toEqual([]);
    expect(await p.tracksForGenre('nopreview')).toEqual([]);
  });

  it('resolves playlist ids, or null when unknown', () => {
    const p = new LocalProvider(fixture({ a: gi() }, { a: 'PL_A' }));
    expect(p.playlistForGenre('a')).toBe('PL_A');
    expect(p.playlistForGenre('b')).toBeNull();
  });

  it('resolves a real track for every genre on the demo route', async () => {
    const p = new LocalProvider(realData);
    for (const slug of ['paris', 'amsterdam', 'berlin']) {
      for (const g of realData.cityBySlug.get(slug)!.genres) {
        const [t] = await p.tracksForGenre(g.slug);
        expect(t, `${slug}/${g.slug} resolved no track`).toBeTruthy();
        expect(t.previewUrl).toMatch(/^https:\/\//);
        expect(t.title.length, `${g.slug} empty title`).toBeGreaterThan(0);
        expect(p.playlistForGenre(g.slug), `${g.slug} has no playlist`).toBeTruthy();
      }
    }
  });
});

describe('DeezerProvider — live API never blocks the product', () => {
  const data = fixture({ frenchtechno: gi() }, { frenchtechno: 'PL_FT' });
  const okBody = {
    data: [
      { title: 'Song A', preview: 'https://cdn.deezer/a.mp3', artist: { name: 'Artist A' } },
      { title: 'Song B', preview: 'https://cdn.deezer/b.mp3', artist: { name: 'Artist B' } },
    ],
  };
  const respond = (body: unknown, ok = true, status = 200) =>
    vi.fn(async (url: string) => {
      void url;
      return { ok, status, json: async () => body } as unknown as Response;
    });

  beforeEach(() => vi.unstubAllGlobals());
  afterEach(() => vi.unstubAllGlobals());

  it('returns live tracks when the API answers', async () => {
    vi.stubGlobal('fetch', respond(okBody));
    const tracks = await new DeezerProvider(data).tracksForGenre('frenchtechno');
    expect(tracks).toHaveLength(2);
    expect(tracks.every(t => t.source === 'deezer')).toBe(true);
    expect(tracks.every(t => t.genreSlug === 'frenchtechno')).toBe(true);
  });

  it('searches the quoted genre name through the same-origin proxy', async () => {
    const fetchMock = respond(okBody);
    vi.stubGlobal('fetch', fetchMock);
    await new DeezerProvider(data).tracksForGenre('frenchtechno', 3);
    const url = String(fetchMock.mock.calls[0][0]);
    expect(url.startsWith('/api/deezer/')).toBe(true);
    expect(url).toContain('limit=3');
    expect(decodeURIComponent(url)).toContain('"French Techno"');
  });

  it('falls back to local data on an HTTP error', async () => {
    vi.stubGlobal('fetch', respond({}, false, 503));
    const tracks = await new DeezerProvider(data).tracksForGenre('frenchtechno');
    expect(tracks).toEqual(await new LocalProvider(data).tracksForGenre('frenchtechno'));
  });

  it('falls back to local data when the request throws', async () => {
    vi.stubGlobal('fetch', vi.fn(async (): Promise<Response> => { throw new Error('offline'); }));
    const tracks = await new DeezerProvider(data).tracksForGenre('frenchtechno');
    expect(tracks.map(t => t.source)).toEqual(['local']);
  });

  it('falls back to local data on an empty or malformed payload', async () => {
    for (const body of [{ data: [] }, { error: { message: 'quota' } }, null, 'nonsense']) {
      vi.stubGlobal('fetch', respond(body));
      const tracks = await new DeezerProvider(data).tracksForGenre('frenchtechno');
      expect(tracks.map(t => t.source), JSON.stringify(body)).toEqual(['local']);
    }
  });

  it('falls back to local data when the body is not JSON at all', async () => {
    vi.stubGlobal('fetch', vi.fn(async (): Promise<Response> => ({
      ok: true, status: 200, json: async () => { throw new SyntaxError('bad json'); },
    }) as unknown as Response));
    const tracks = await new DeezerProvider(data).tracksForGenre('frenchtechno');
    expect(tracks.map(t => t.source)).toEqual(['local']);
  });

  it('short-circuits an unknown genre without calling the API', async () => {
    const fetchMock = respond(okBody);
    vi.stubGlobal('fetch', fetchMock);
    expect(await new DeezerProvider(data).tracksForGenre('unknown-genre')).toEqual([]);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('takes playlist ids from the bundled dataset, not the API', async () => {
    vi.stubGlobal('fetch', vi.fn(async (): Promise<Response> => { throw new Error('offline'); }));
    const p = new DeezerProvider(data);
    expect(p.playlistForGenre('frenchtechno')).toBe('PL_FT');
    expect(p.playlistForGenre('nope')).toBeNull();
  });
});

describe('getProvider', () => {
  const data = fixture({ a: gi() }, { a: 'PL_A' });

  it('defaults to the bundled dataset', () => {
    expect(getProvider(data)).toBeInstanceOf(LocalProvider);
    expect(getProvider(data, 'local')).toBeInstanceOf(LocalProvider);
  });

  it('opts into the live API only when asked', () => {
    expect(getProvider(data, 'deezer')).toBeInstanceOf(DeezerProvider);
  });

  it('gives both providers the same playlist answers', () => {
    expect(getProvider(data, 'deezer').playlistForGenre('a')).toBe(getProvider(data, 'local').playlistForGenre('a'));
  });
});
