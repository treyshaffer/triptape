import { describe, expect, it } from 'vitest';
import { buildTripTape } from './tripTape';
import type { City, CityTape, GenreInfo, TapeTrack } from './types';

const city = (slug: string, genreSlugs: string[]): City => ({
  name: slug, slug, fullName: slug, region: '', country: 'X',
  genres: genreSlugs.map((g, i) => ({ slug: g, name: g, score: 1 - i * 0.1, color: '#888888', previewUrl: `https://p/${slug}-${g}`, example: null, popularity: null })),
});
const track = (artist: string, title: string, genreSlug: string): TapeTrack => ({
  title, artist, previewUrl: `https://t/${artist}-${title}`, deezerUrl: null, cover: null, genreSlug, why: 'exemplar',
});
const tape = (citySlug: string, tracks: TapeTrack[]): CityTape => ({ citySlug, seed: 1, tracks });
const G: Record<string, GenreInfo> = Object.fromEntries(
  Object.entries({ a: [0, 0], b: [10, 0], far: [999, 999], nearB: [12, 2] }).map(([s, [x, y]]) => [
    s, { name: s, color: '#888888', x, y, popularity: 1, previewUrl: 'https://p/' + s, example: '' },
  ]),
);

describe('buildTripTape', () => {
  const legs = [city('one', ['a', 'b']), city('two', ['far', 'nearB'])];
  const tapes = new Map<string, CityTape | null>([
    ['one', tape('one', [track('a1', 's1', 'a'), track('a2', 's2', 'b'), track('a3', 's3', 'a')])],
    ['two', tape('two', [track('b1', 'x1', 'far'), track('b2', 'x2', 'nearB'), track('b3', 'x3', 'far')])],
  ]);

  it('splits the budget across legs and keeps journey order', () => {
    const e = buildTripTape(legs, tapes, G, { total: 4, seed: 1 });
    expect(e.filter(x => x.legIndex === 0)).toHaveLength(2);
    expect(e.filter(x => x.legIndex === 1)).toHaveLength(2);
    expect(e.map(x => x.legIndex)).toEqual([0, 0, 1, 1]);
  });

  it('never repeats an artist across the whole trip and is deterministic', () => {
    const dupTapes = new Map(tapes);
    dupTapes.set('two', tape('two', [track('a1', 'other', 'far'), track('b2', 'x2', 'nearB'), track('b3', 'x3', 'far')]));
    const e1 = buildTripTape(legs, dupTapes, G, { total: 6, seed: 5 });
    const artists = e1.map(x => x.track.artist);
    expect(new Set(artists).size).toBe(artists.length);
    expect(buildTripTape(legs, dupTapes, G, { total: 6, seed: 5 })).toEqual(e1);
  });

  it('falls back to genre previews for legs without a tape', () => {
    const e = buildTripTape(legs, new Map([['one', tapes.get('one')!]]), G, { total: 4, seed: 1 });
    const legTwo = e.filter(x => x.legIndex === 1);
    expect(legTwo.length).toBeGreaterThan(0);
    expect(legTwo.every(x => x.track.why === 'preview')).toBe(true);
  });

  it('opens later chapters with the embedding-nearest bridge track', () => {
    const e = buildTripTape(legs, tapes, G, { total: 6, seed: 2 });
    const legTwo = e.filter(x => x.legIndex === 1);
    // leg one ends in genre a or b (near origin) -> nearB (12,2) beats far (999,999)
    expect(legTwo[0].track.genreSlug).toBe('nearB');
    expect(legTwo[0].isBridge).toBe(true);
  });
});
