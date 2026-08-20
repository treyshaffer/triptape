import { feature } from 'topojson-client';
import type { Topology } from 'topojson-specification';
import { classifySuperGenres } from './superGenres.ts';
import type { City, CityTape, GenreInfo } from './types';

/** Everything the app needs, loaded once at startup. */
export interface AppData {
  cities: City[];
  cityBySlug: Map<string, City>;
  genres: Record<string, GenreInfo>;
  /** genre slug -> "The Sound of X" Spotify playlist id */
  playlists: Record<string, string>;
  /** city slug -> lat/lon (GeoNames join, see scripts/build-geo.mjs) */
  geo: Record<string, { lat: number; lon: number }>;
  /** genre slug -> super-genre id (Taste Lens; see src/lib/superGenres.ts) */
  supers: Record<string, string>;
}

export function indexData(
  cities: City[],
  genres: Record<string, GenreInfo>,
  rawPlaylists: Record<string, { sound: string }>,
  geo: Record<string, { lat: number; lon: number }> = {},
): AppData {
  const playlists: Record<string, string> = {};
  for (const [slug, p] of Object.entries(rawPlaylists)) playlists[slug] = p.sound;
  return {
    cities,
    cityBySlug: new Map(cities.map(c => [c.slug, c])),
    genres,
    playlists,
    geo,
    supers: classifySuperGenres(genres),
  };
}

export async function loadData(): Promise<AppData> {
  const [cities, genres, playlists, geo] = await Promise.all([
    fetch('/data/cities.json').then(r => r.json()),
    fetch('/data/genres.json').then(r => r.json()),
    fetch('/data/playlists.json').then(r => r.json()),
    fetch('/data/citygeo.json').then(r => r.json()),
  ]);
  return indexData(cities, genres, playlists, geo);
}

/**
 * Fold accents so the typeahead matches in both directions: typing `malmo`
 * finds "Malmö", and typing `São Paulo` finds the dataset's ASCII "Sao Paulo".
 */
export const foldAccents = (s: string): string =>
  s.normalize('NFD').replace(/\p{Diacritic}/gu, '').toLowerCase();

/**
 * Rank cities for the itinerary typeahead.
 * name-prefix > name-word-prefix > name-substring > country-prefix >
 * country-substring; ties break by genre richness so the interesting cities
 * surface first. This is THE search — ItineraryBuilder consumes it via a prop.
 */
export function searchCities(cities: City[], query: string, limit = 8): City[] {
  const q = foldAccents(query.trim());
  if (!q) return [];
  const scored: Array<[number, City]> = [];
  for (const c of cities) {
    const name = foldAccents(c.name);
    const country = foldAccents(c.country);
    let rank: number | null = null;
    if (name.startsWith(q)) rank = 0;
    else if (name.split(/\s+/).some(w => w.startsWith(q))) rank = 1;
    else if (name.includes(q)) rank = 2;
    else if (country.startsWith(q)) rank = 3;
    else if (country.includes(q)) rank = 4;
    if (rank !== null) scored.push([rank * 1000 - c.genres.length, c]);
  }
  return scored.sort((a, b) => a[0] - b[0]).slice(0, limit).map(([, c]) => c);
}

/**
 * Is this preview url still playable?
 *
 * Deezer CDN previews are Akamai-signed (`?hdnea=exp=<unix>`) and lapse within
 * minutes of being built. Once lapsed the file 403s, so the row plays nothing
 * and shows no error. Localized previews (`/data/...`) and any unsigned url
 * have no expiry and are always playable.
 */
export function isPreviewPlayable(url: string | null | undefined, now = Date.now()): boolean {
  const m = /[?&]hdnea=exp=(\d+)/.exec(url ?? '');
  return m ? Number(m[1]) * 1000 > now : Boolean(url);
}

/** Generated City Tape, if one has been built for this city (404 -> null). */
export async function loadCityTape(slug: string): Promise<CityTape | null> {
  try {
    const res = await fetch(`/data/cityplaylists/${slug}.json`);
    if (!res.ok) return null;
    const tape: CityTape = await res.json();
    const tracks = tape.tracks.filter(t => isPreviewPlayable(t.previewUrl));
    // A tape whose previews have all expired is worse than no tape at all:
    // returning null lets the caller fall back to the unsigned genre previews,
    // which never expire. Half-expired tapes just lose the dead rows.
    return tracks.length > 0 ? { ...tape, tracks } : null;
  } catch {
    return null;
  }
}

export type LandOutline = GeoJSON.FeatureCollection | GeoJSON.Feature;

/** World land silhouette (world-atlas 110m) for the WorldMap backdrop. */
export async function loadLandOutline(): Promise<LandOutline> {
  const topo: Topology = await fetch('/data/land-110m.json').then(r => r.json());
  return feature(topo, topo.objects.land);
}
