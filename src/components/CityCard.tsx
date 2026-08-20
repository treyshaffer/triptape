import { useState } from 'react';
import type { City, CityGenre } from '../lib/types';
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
  /**
   * The city's own playlist — what you see before touching anything.
   * Engine-owned seam; today it resolves to the city's defining genre.
   */
  cityPlaylist: PlaylistTarget;
  /** A single genre's playlist, shown when its tag is selected. */
  genrePlaylist(genre: CityGenre): PlaylistTarget;
  /** previewUrl of whatever is currently playing app-wide, or null. */
  playingUrl: string | null;
  onPlay(url: string | null): void;
}

/**
 * One city: its name, its genres as tags, and one playlist at a time.
 *
 * Default is the city's own playlist. Clicking a genre tag narrows to that
 * genre — the playlist swaps AND a 30s preview starts, so you get sound
 * immediately instead of waiting on the embed. Clicking it again goes back to
 * the whole city.
 */
export default function CityCard({
  city,
  cityPlaylist,
  genrePlaylist,
  playingUrl,
  onPlay,
}: CityCardProps) {
  const [showAll, setShowAll] = useState(false);
  const [selectedSlug, setSelectedSlug] = useState<string | null>(null);

  // Looking the genre up (rather than storing it) self-heals when the `city`
  // prop swaps out from under us — an unknown slug just falls back to the city.
  const selected = city.genres.find(g => g.slug === selectedSlug) ?? null;
  const target = selected ? genrePlaylist(selected) : cityPlaylist;

  const hidden = city.genres.length - VISIBLE_TAGS;
  const tags = showAll ? city.genres : city.genres.slice(0, VISIBLE_TAGS);

  function toggle(genre: CityGenre) {
    const isSelected = genre.slug === selectedSlug;
    setSelectedSlug(isSelected ? null : genre.slug);
    // Selecting starts the preview; deselecting stops it. Playing a different
    // genre replaces whatever was playing, since there is one audio channel.
    onPlay(isSelected ? null : genre.previewUrl);
  }

  return (
    <section>
      <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
        <h2 className="text-3xl font-semibold tracking-tight text-slate-900">{city.name}</h2>
        <span className="text-base text-slate-400">{city.country}</span>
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
            onClick={() => {
              setSelectedSlug(null);
              onPlay(null);
            }}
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
