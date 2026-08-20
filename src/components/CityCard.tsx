import { useState } from 'react';
import type { City } from '../lib/types';
import GenreChip from './GenreChip';
import SpotifyEmbed from './SpotifyEmbed';

const VISIBLE_TAGS = 6;

export interface CityCardProps {
  city: City;
  /**
   * The city's ONE playlist, resolved upstream. Deliberately a plain id rather
   * than a genre object so the engine can move from "sound of the city's top
   * genre" to a real blended city playlist without touching this component.
   */
  playlistId: string | null;
  /** What that playlist is, e.g. "the sound of london rap". Titles the embed. */
  playlistLabel: string;
  /** previewUrl of whatever is currently playing app-wide, or null. */
  playingUrl: string | null;
  onPlay(url: string | null): void;
}

/**
 * One city: its name, its genres as tags, and a single playlist.
 *
 * Genre tags are labels, not navigation — tapping one auditions a 30s preview
 * but never swaps the playlist. That is the whole point of one-playlist-per-city.
 */
export default function CityCard({
  city,
  playlistId,
  playlistLabel,
  playingUrl,
  onPlay,
}: CityCardProps) {
  const [showAll, setShowAll] = useState(false);

  const hidden = city.genres.length - VISIBLE_TAGS;
  const tags = showAll ? city.genres : city.genres.slice(0, VISIBLE_TAGS);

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
            playing={Boolean(genre.previewUrl) && genre.previewUrl === playingUrl}
            onPlay={() => onPlay(genre.previewUrl === playingUrl ? null : genre.previewUrl)}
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

      <p className="mt-6 mb-2 text-xs text-slate-400">{playlistLabel}</p>
      <SpotifyEmbed playlistId={playlistId} genreName={playlistLabel} />
    </section>
  );
}
