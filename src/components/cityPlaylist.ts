import type { City, CityGenre } from '../lib/types';

/**
 * ENGINE HANDOFF (main session): this is the "one playlist per city" rule,
 * written here only because src/lib is yours. Please lift it into
 * `src/lib/` as-is (or better) and export it; the UI will drop this file and
 * import from there. The components already take the result as a prop, so
 * nothing in src/components has to change when you do.
 *
 * The rule: a city's playlist is the "Sound of X" for the most distinctive
 * genre that actually HAS a playlist. `city.genres` is already sorted by score
 * descending, so this is a first-match scan — no scoring of our own.
 *
 * Two cases worth knowing about:
 *  - London's #1 genre (london rap) has a playlist, so it wins outright.
 *  - Plenty of cities have a top genre with no playlist; falling through to
 *    #2 or #3 beats showing an empty card. `okinawan pop` has none at all,
 *    which is why the null case has to stay a real, designed state.
 */
export interface CityPlaylist {
  playlistId: string;
  /** The genre the playlist represents — shown as the card's subtitle. */
  genre: CityGenre;
  /** How far down the ranking we had to go. 0 = the city's defining genre. */
  rank: number;
}

export function pickCityPlaylist(
  city: City,
  playlists: Record<string, string>,
): CityPlaylist | null {
  for (let i = 0; i < city.genres.length; i++) {
    const genre = city.genres[i];
    const playlistId = playlists[genre.slug];
    if (playlistId) return { playlistId, genre, rank: i };
  }
  return null;
}
