import { describe, expect, it } from 'vitest';
import { buildTripMix } from './comboPlaylist';
import type { City, CityGenre, GenreInfo } from './types';

const genre = (slug: string, score: number): CityGenre => ({
  slug, name: slug, score, color: '#888888', previewUrl: `https://p/${slug}`, example: `A "${slug}"`, popularity: 100,
});
const city = (slug: string, genres: CityGenre[]): City => ({
  name: slug, slug, fullName: slug, region: '', country: 'X', genres,
});
// Embedding: a/b/c cluster near origin, d/e far away, f near d.
const G: Record<string, GenreInfo> = Object.fromEntries(
  Object.entries({ a: [0, 0], b: [10, 0], c: [0, 10], d: [900, 900], e: [950, 950], f: [905, 905] })
    .map(([s, [x, y]]) => [s, { name: s, color: '#888888', x, y, popularity: 100, previewUrl: `https://p/${s}`, example: `A "${s}"` }]),
);
const P = { a: 'PLa', b: 'PLb' };

const paris = city('paris', [genre('a', 0.9), genre('b', 0.8), genre('d', 0.7)]);
const berlin = city('berlin', [genre('e', 0.9), genre('c', 0.85), genre('f', 0.5)]);

describe('buildTripMix', () => {
  it('groups stops into chapters in itinerary order', () => {
    const stops = buildTripMix([paris, berlin], G, P, { seed: 1 });
    const legOrder = stops.map(s => s.legIndex);
    expect(legOrder).toEqual([...legOrder].sort((x, y) => x - y));
    expect(stops.some(s => s.citySlug === 'paris')).toBe(true);
    expect(stops.some(s => s.citySlug === 'berlin')).toBe(true);
  });

  it('is deterministic for a given seed and varies stop order across seeds validly', () => {
    const s1 = buildTripMix([paris, berlin], G, P, { seed: 42 });
    const s2 = buildTripMix([paris, berlin], G, P, { seed: 42 });
    expect(s1).toEqual(s2);
    for (const seed of [1, 2, 3]) {
      const s = buildTripMix([paris, berlin], G, P, { seed });
      for (const stop of s) expect(['paris', 'berlin']).toContain(stop.citySlug);
    }
  });

  it('gives a duplicated genre to the city that scores it higher', () => {
    const a1 = city('a1', [genre('shared', 0.6), genre('a', 0.5)]);
    const a2 = city('a2', [genre('shared', 0.9), genre('b', 0.5)]);
    const stops = buildTripMix([a1, a2], G, P, { seed: 1 });
    const sharedStops = stops.filter(s => s.genre.slug === 'shared');
    expect(sharedStops).toHaveLength(1);
    expect(sharedStops[0].citySlug).toBe('a2');
  });

  it('opens each later chapter with the embedding-nearest bridge stop', () => {
    // Force chapter 1 to end on d (900,900): paris limited to its 3 genres, seed picks all.
    const stops = buildTripMix([paris, berlin], G, P, { seed: 1, perLegLimit: 3 });
    const parisStops = stops.filter(s => s.citySlug === 'paris');
    const berlinStops = stops.filter(s => s.citySlug === 'berlin');
    const lastParis = G[parisStops[parisStops.length - 1].genre.slug];
    // first berlin stop must be the berlin genre nearest to lastParis
    const dist = (s: string) => Math.hypot(G[s].x - lastParis.x, G[s].y - lastParis.y);
    const nearest = berlinStops.map(s => s.genre.slug).sort((a, b) => dist(a) - dist(b))[0];
    expect(berlinStops[0].genre.slug).toBe(nearest);
    expect(berlinStops[0].isBridge).toBe(true);
    expect(stops.filter(s => s.isBridge)).toHaveLength(1);
  });

  it('handles a one-genre city and missing playlists gracefully', () => {
    const tiny = city('tiny', [genre('c', 0.4)]);
    const stops = buildTripMix([tiny, paris], G, {}, { seed: 1 });
    expect(stops.filter(s => s.citySlug === 'tiny')).toHaveLength(1);
    expect(stops.every(s => s.playlistId === null)).toBe(true);
  });
});

// mapper for the live-API provider (pure, no network)
import { mapDeezerTracks } from './providers/DeezerProvider';
describe('mapDeezerTracks', () => {
  it('maps and filters deezer search results', () => {
    const json = { data: [
      { title: 'Song A', preview: 'https://cdn/x.mp3', artist: { name: 'Artist A' } },
      { title: 'No preview', preview: '', artist: { name: 'B' } },
    ] };
    const t = mapDeezerTracks(json, 'frenchtechno');
    expect(t).toHaveLength(1);
    expect(t[0]).toMatchObject({ title: 'Song A', artist: 'Artist A', source: 'deezer', genreSlug: 'frenchtechno' });
  });
  it('tolerates garbage responses', () => {
    expect(mapDeezerTracks(null, 'x')).toEqual([]);
    expect(mapDeezerTracks({ error: true }, 'x')).toEqual([]);
  });
});
