import { useState } from 'react';
import type { City, CityGenre, TripStop } from '../lib/types';
import GenreChip from './GenreChip';
import SpotifyEmbed from './SpotifyEmbed';

const VISIBLE_TAGS = 6;

/** What the embed should show: an id plus what to call it. */
export interface PlaylistTarget {
  playlistId: string | null;
  label: string;
}

export interface CityCardProps {
  city: City;
  /** The city's own playlist — what you see before touching anything. */
  cityPlaylist: PlaylistTarget;
  /** A single genre's playlist, shown when its tag is selected. */
  genrePlaylist(genre: CityGenre): PlaylistTarget;
  /** previewUrl of whatever is currently playing app-wide, or null. */
  playingUrl: string | null;
  onPlay(url: string | null): void;
  /**
   * "The Sound of <city>" sampler: a weighted draw over the city's genres,
   * built by the engine (a city card is just a one-leg trip mix). Ordered as
   * it plays. Omit to hide the sampler control.
   */
  cityMix?: TripStop[];
  /** Start the sampler radio — it auto-advances through cityMix previews. */
  onPlayCityMix?(): void;
}

/**
 * One city: its name, its genres as tags, and one playlist at a time.
 *
 * Default is the city's own playlist. Clicking a genre tag narrows to that
 * genre — the playlist swaps AND its preview starts. Clicking it again, or
 * "all of <city>", goes back.
 *
 * The sampler is the other way in: it walks the city's genres by weight, and
 * because it drives the same `playingUrl`, the tags light up as it goes.
 */
export default function CityCard({
  city,
  cityPlaylist,
  genrePlaylist,
  playingUrl,
  onPlay,
  cityMix = [],
  onPlayCityMix,
}: CityCardProps) {
  const [showAll, setShowAll] = useState(false);
  const [selectedSlug, setSelectedSlug] = useState<string | null>(null);

  // Looking the genre up (rather than storing it) self-heals when the `city`
  // prop swaps out from under us — an unknown slug just falls back to the city.
  const selected = city.genres.find(g => g.slug === selectedSlug) ?? null;
  const target = selected ? genrePlaylist(selected) : cityPlaylist;

  const hidden = city.genres.length - VISIBLE_TAGS;
  const tags = showAll ? city.genres : city.genres.slice(0, VISIBLE_TAGS);

  const playableMix = cityMix.filter(s => s.genre.previewUrl).length;
  const mixPlaying = cityMix.some(s => s.genre.previewUrl && s.genre.previewUrl === playingUrl);

  function toggle(genre: CityGenre) {
    const isSelected = genre.slug === selectedSlug;
    setSelectedSlug(isSelected ? null : genre.slug);
    // Selecting starts the preview; deselecting stops it. Playing a different
    // genre replaces whatever was playing — there is one audio channel.
    onPlay(isSelected ? null : genre.previewUrl);
  }

  function reset() {
    setSelectedSlug(null);
    onPlay(null);
  }

  return (
    <section>
      <div className="flex flex-wrap items-baseline gap-x-3 gap-y-2">
        <h2 className="text-3xl font-semibold tracking-tight text-slate-900">{city.name}</h2>
        <span className="text-base text-slate-400">{city.country}</span>

        {onPlayCityMix && playableMix > 0 && (
          <button
            type="button"
            onClick={() => (mixPlaying ? onPlay(null) : onPlayCityMix())}
            title={`A weighted ${playableMix}-track sampler across ${city.name}'s genres`}
            className={`ml-auto shrink-0 cursor-pointer rounded-full px-4 py-1.5 text-sm transition duration-200 ${
              mixPlaying
                ? 'bg-slate-900 text-white hover:bg-slate-700'
                : 'border border-slate-200 text-slate-600 hover:border-slate-900 hover:text-slate-900'
            }`}
          >
            <span aria-hidden="true">{mixPlaying ? '⏹' : '▶'}</span>{' '}
            {mixPlaying ? 'Stop' : `Play the sound of ${city.name}`}
          </button>
        )}
      </div>

      <div className="mt-3 flex flex-wrap items-center gap-1.5">
        {tags.map(genre => (
          <GenreChip
            key={genre.slug}
            genre={genre}
            selected={genre.slug === selectedSlug}
            playing={Boolean(genre.previewUrl) && genre.previewUrl === playingUrl}
            onSelect={() => toggle(genre)}
          />
        ))}

        {hidden > 0 && (
          <button
            type="button"
            onClick={() => setShowAll(v => !v)}
            className="cursor-pointer rounded-full px-2 py-1 text-xs text-slate-400 transition duration-200 hover:text-slate-900"
          >
            {showAll ? 'show fewer' : `+${hidden} more`}
          </button>
        )}
      </div>

      <div className="mt-6 mb-2 flex items-baseline gap-3">
        <p className="min-w-0 flex-1 truncate text-xs text-slate-400">{target.label}</p>
        {selected && (
          <button
            type="button"
            onClick={reset}
            className="shrink-0 cursor-pointer text-xs text-slate-400 transition duration-200 hover:text-slate-900"
          >
            ← all of {city.name}
          </button>
        )}
      </div>

      <SpotifyEmbed playlistId={target.playlistId} genreName={target.label} />
    </section>
  );
}
