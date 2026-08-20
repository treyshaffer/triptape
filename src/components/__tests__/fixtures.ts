/**
 * Shared realistic props for the component render tests, built from the SHIPPING
 * data in public/data/ rather than hand-written mocks — the components are
 * props-driven, so the only interesting inputs are the ones production feeds them.
 *
 * Loaded via `import.meta.glob` (vite resolves it, and it typechecks under the
 * app tsconfig, which has no node types and no resolveJsonModule).
 */
import type { City, CityGenre, GenreInfo, TripStop } from '../../lib/types';

const data = import.meta.glob('../../../public/data/*.json', {
  eager: true,
  import: 'default',
}) as Record<string, unknown>;

export const cities = data['../../../public/data/cities.json'] as City[];
/** Keyed by genre slug — all 6,291 everynoise genres, not just city-linked ones. */
export const genres = data['../../../public/data/genres.json'] as Record<string, GenreInfo>;
export const playlists = data['../../../public/data/playlists.json'] as Record<
  string,
  { sound: string; all: string[] }
>;
/** slug -> lat/lon from the GeoNames join; 314/314 cities. */
export const geo = data['../../../public/data/citygeo.json'] as Record<
  string,
  { lat: number; lon: number }
>;

/** playlists.json shape flattened to the `Record<slug, id>` cityPlaylist.ts wants. */
export const soundOf: Record<string, string> = Object.fromEntries(
  Object.entries(playlists).map(([slug, p]) => [slug, p.sound]),
);

export function city(slug: string): City {
  const found = cities.find(c => c.slug === slug);
  if (!found) throw new Error(`fixture city "${slug}" missing from cities.json`);
  return found;
}

/** A real genre with previewUrl forced to null — the data has none, the type allows it. */
export function withoutPreview(genre: CityGenre): CityGenre {
  return { ...genre, previewUrl: null };
}

export function stop(
  c: City,
  legIndex: number,
  genreIndex: number,
  extra: Partial<TripStop> = {},
): TripStop {
  const genre = c.genres[genreIndex];
  return {
    legIndex,
    citySlug: c.slug,
    cityName: c.name,
    genre,
    playlistId: soundOf[genre.slug] ?? null,
    isBridge: false,
    ...extra,
  };
}

/** Paris → Amsterdam → Berlin, with a bridge stop on the Amsterdam leg. */
export function parisAmsterdamBerlinStops(): TripStop[] {
  const [p, a, b] = [city('paris'), city('amsterdam'), city('berlin')];
  return [
    stop(p, 0, 0),
    stop(p, 0, 1),
    stop(a, 1, 0),
    stop(a, 1, 3, { isBridge: true }),
    stop(b, 2, 0),
    stop(b, 2, 2),
  ];
}

export const itineraryCities = cities.map(c => ({
  slug: c.slug,
  name: c.name,
  country: c.country,
  genreCount: c.genres.length,
}));

/**
 * CityCard's props as of `ui@36c2cae` (cityMix + drawer). This contract has moved
 * four times in an hour, so every test builds its props from here — when it moves
 * again, this is the only thing that has to change.
 */
export function cardProps(c: City, onPlay: (url: string | null) => void, playingUrl: string | null = null) {
  return {
    city: c,
    cityMix: cityMixFor(c),
    onPlayCityMix: () => {},
    playingUrl,
    onPlay,
    onOpenGenre: () => {},
  };
}

/**
 * Stand-in for the engine's "Sound of <city>" walk: the city's top genres in
 * order, as TripStops on one leg. Real genres, real preview urls — only the
 * weighting is not the engine's.
 */
export function cityMixFor(c: City, count = 8): TripStop[] {
  return c.genres.slice(0, count).map((_, i) => stop(c, 0, i));
}

/** A genre-level playlist resolver, wired the way the app wires it. */
export const genrePlaylistFor = (g: CityGenre) => ({
  playlistId: soundOf[g.slug] ?? null,
  label: `the sound of ${g.name}`,
});

/** The `cityPlaylist` prop TripTape takes, wired the way the app wires it. */
export function cityPlaylistFor(c: City): { playlistId: string | null; label: string } {
  const hit = c.genres.find(g => soundOf[g.slug]);
  return hit
    ? { playlistId: soundOf[hit.slug], label: `the sound of ${hit.name}` }
    : { playlistId: null, label: `the sound of ${c.name}` };
}
