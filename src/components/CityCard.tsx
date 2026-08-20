import { useState } from 'react';
import type { City, CityGenre, TripStop } from '../lib/types';
import GenreChip from './GenreChip';
import CityMix from './CityMix';
import { alpha, cityColor, spectrum } from './tint';

const VISIBLE_TAGS = 6;

/** What a Spotify embed should show: an id plus what to call it. */
export interface PlaylistTarget {
  playlistId: string | null;
  label: string;
}

export interface CityCardProps {
  city: City;
  /**
   * "The Sound of <city>": the engine's weighted walk across the city's genres.
   * This is the main playlist of the view — not a per-genre one.
   */
  cityMix: TripStop[];
  /** Play the city mix from the top, auto-advancing. */
  onPlayCityMix(): void;
  /** previewUrl of whatever is currently playing app-wide, or null. */
  playingUrl: string | null;
  onPlay(url: string | null): void;
  /** Clicking a tag opens that genre on its own, in a drawer. */
  onOpenGenre(genre: CityGenre): void;
  /**
   * True for genres outside the active Taste Lens. Kept as a predicate rather
   * than a lens id so this component never has to know what a super-genre is —
   * the owner of the lens state answers the question.
   */
  isDimmed?(genre: CityGenre): boolean;
  /** The genre currently open in the drawer, if it belongs to this city. */
  openGenreSlug?: string | null;
}

/**
 * One city: its name, its genres as tags, and its own playlist underneath.
 *
 * The city's sound is the thing on the page. A genre tag is a way *out* of
 * that into a single genre — it opens a drawer rather than replacing what you
 * are looking at, so you never lose the city while exploring it.
 */
export default function CityCard({
  city,
  cityMix,
  onPlayCityMix,
  playingUrl,
  onPlay,
  onOpenGenre,
  openGenreSlug,
  isDimmed,
}: CityCardProps) {
  const [showAll, setShowAll] = useState(false);

  const hidden = city.genres.length - VISIBLE_TAGS;
  const tags = showAll ? city.genres : city.genres.slice(0, VISIBLE_TAGS);

  const palette = city.genres.map(g => g.color);
  const top = cityColor(city.slug);

  return (
    <section className="relative">
      {/* The city's own colour, barely there — enough to feel different from
          the next city without turning the page into a theme. */}
      {top && (
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -top-10 -left-10 h-40 w-80 rounded-full blur-3xl"
          style={{ background: alpha(top, 0.13) }}
        />
      )}

      <div className="relative flex flex-wrap items-baseline gap-x-3 gap-y-1">
        <h2 className="text-3xl font-semibold tracking-tight text-slate-900">{city.name}</h2>
        <span className="text-base text-slate-400">{city.country}</span>
      </div>

      {/* The city's palette in one line: its top genres, in rank order. */}
      <div
        aria-hidden="true"
        className="relative mt-3 h-[3px] w-24 rounded-full"
        style={{ background: spectrum(palette) }}
      />

      <div className="relative mt-4 flex flex-wrap items-center gap-1.5">
        {tags.map(genre => (
          <GenreChip
            key={genre.slug}
            genre={genre}
            selected={genre.slug === openGenreSlug}
            playing={Boolean(genre.previewUrl) && genre.previewUrl === playingUrl}
            dimmed={isDimmed?.(genre)}
            onSelect={() => onOpenGenre(genre)}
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

      <div className="relative mt-6">
        <CityMix
          cityName={city.name}
          stops={cityMix}
          playingUrl={playingUrl}
          onPlay={onPlay}
          onPlayAll={onPlayCityMix}
        />
      </div>
    </section>
  );
}
