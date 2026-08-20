// Core domain types. These are the contract between the data layer, the
// combo-playlist engine, and the UI — keep changes here deliberate.

/** One genre as heard in a specific city (from everynoise city listening data). */
export interface CityGenre {
  slug: string;
  name: string;
  /** 0..1 affinity: how distinctively this city listens to this genre. */
  score: number;
  /** everynoise sonic color for the genre (hex). */
  color: string;
  /** 30s preview mp3 (real Spotify CDN url), null if unknown. */
  previewUrl: string | null;
  /** Example track, e.g. `KeBlack "LAISSE MOI"`. */
  example: string | null;
  popularity: number | null;
}

export interface City {
  name: string;
  /** Unique id, pre-deduplicated (e.g. "london-england" vs "london-ontario"). */
  slug: string;
  fullName: string;
  region: string;
  country: string;
  /** Sorted by score, descending. May have as few as ONE entry. */
  genres: CityGenre[];
}

/** Full genre map entry (all 6,291 genres, not just city-linked ones). */
export interface GenreInfo {
  name: string;
  color: string;
  /** Position in the everynoise 2D similarity embedding (px). */
  x: number;
  y: number;
  popularity: number;
  previewUrl: string;
  example: string;
}

/** A playable track resolved by a MusicProvider. */
export interface Track {
  title: string;
  artist: string;
  previewUrl: string;
  genreSlug: string;
  source: 'local' | 'deezer';
}

/** One stop in a generated trip playlist. */
export interface TripStop {
  legIndex: number;
  citySlug: string;
  cityName: string;
  genre: CityGenre;
  /** Spotify playlist id for the no-auth embed, if known. */
  playlistId: string | null;
  /** True if this stop was chosen to smooth the seam between two legs. */
  isBridge: boolean;
  /** Set when a lens gap was filled with the city's nearest-to-lens genre. */
  via?: 'translated';
}

export interface ComboOptions {
  /** Max stops contributed per leg (default 5). */
  perLegLimit?: number;
  /** RNG seed; same seed + same trip => identical playlist. */
  seed?: number;
  /**
   * Taste Lens: keep only genres whose super-genre id is in this list.
   * Requires `supers`. Undefined/empty => identical output to no lens at all.
   * A leg left with <2 in-lens candidates falls back to its full pool —
   * a chapter is never empty just because a city doesn't match your taste.
   */
  lens?: string[];
  /** genre slug -> super-genre id lookup (AppData.supers). */
  supers?: Record<string, string>;
}

/** One track on a generated City Tape, with provenance. */
export interface TapeTrack {
  title: string;
  artist: string;
  previewUrl: string;
  deezerUrl: string | null;
  cover: string | null;
  genreSlug: string;
  /** Which sourcing channel found it — every track can answer "why me?". */
  why: 'exemplar' | 'related' | 'search' | 'preview';
}

/** A generated per-city playlist (see src/lib/cityTape.ts + scripts/build-city-tapes.ts). */
export interface CityTape {
  citySlug: string;
  seed: number;
  tracks: TapeTrack[];
}

/** A playable waypoint on the walk between two cities' chapters (Journey Tape). */
export interface TransitStop {
  /** City slugs of the seam this transit belongs to. */
  fromCity: string;
  toCity: string;
  genreSlug: string;
  name: string;
  color: string;
  previewUrl: string;
  example: string | null;
  playlistId: string | null;
  /** 0..1 position along the seam walk (endpoints excluded). */
  t: number;
}

/** The full journey: city stops interleaved with transit walks at the seams. */
export type JourneyItem =
  | { kind: 'stop'; stop: TripStop }
  | { kind: 'transit'; transit: TransitStop };
