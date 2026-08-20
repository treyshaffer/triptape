/**
 * The "one playlist per city" rule. Flagged in the source as an engine handoff,
 * so these tests pin the behaviour the engine has to preserve when it moves.
 */
import { describe, test, expect } from 'vitest';
import { pickCityPlaylist } from '../cityPlaylist';
import { cities, city, soundOf } from './fixtures';

describe('pickCityPlaylist', () => {
  test('takes the highest-scoring genre that actually has a playlist', () => {
    for (const c of cities) {
      const picked = pickCityPlaylist(c, soundOf);
      if (!picked) {
        expect(c.genres.every(g => !soundOf[g.slug])).toBe(true);
        continue;
      }
      expect(picked.playlistId).toBe(soundOf[picked.genre.slug]);
      expect(c.genres[picked.rank]).toBe(picked.genre);
      // Everything above the pick must genuinely have had no playlist.
      for (const skipped of c.genres.slice(0, picked.rank)) {
        expect(soundOf[skipped.slug]).toBeFalsy();
      }
    }
  });

  test("London's defining genre wins outright (rank 0)", () => {
    const picked = pickCityPlaylist(city('london-england'), soundOf)!;
    expect(picked).toBeTruthy();
    expect(picked.rank).toBe(0);
    expect(picked.genre.slug).toBe(city('london-england').genres[0].slug);
  });

  test('returns null when no genre has a playlist — the designed empty state', () => {
    expect(pickCityPlaylist(city('paris'), {})).toBeNull();
  });

  test('a city with no genres at all returns null rather than throwing', () => {
    expect(pickCityPlaylist({ ...city('paris'), genres: [] }, soundOf)).toBeNull();
  });

  test('falls through to a lower-ranked genre when the top one has no playlist', () => {
    const paris = city('paris');
    const third = paris.genres[2];
    const only = { [third.slug]: soundOf[third.slug] ?? 'stubPlaylistId000000000' };
    const picked = pickCityPlaylist(paris, only)!;
    expect(picked.rank).toBe(2);
    expect(picked.genre.slug).toBe(third.slug);
  });

  test('every real city resolves to a playlist or an explicit null — never a crash', () => {
    const resolved = cities.map(c => pickCityPlaylist(c, soundOf));
    expect(resolved).toHaveLength(314);
    const withPlaylist = resolved.filter(Boolean).length;
    // Not asserting an exact number (data can change) — just that the happy path
    // is the overwhelming majority, so the demo will not be a wall of empties.
    expect(withPlaylist).toBeGreaterThan(300);
  });
});
