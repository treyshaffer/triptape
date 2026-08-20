import { useState } from 'react';
import type { City, CityGenre, TripStop } from '../lib/types';
import GenreChip from './GenreChip';
import CityMix from './CityMix';
import { cityColor, cityWash } from './tint';
import { focusRing } from './styles';

const VISIBLE_TAGS = 6;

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

  const dot = cityColor(city.slug);
  const wash = cityWash(city.genres.map(g => g.color));

  return (
    <section className="relative isolate">
      {/*
       * The city's palette as light rather than as a stripe. This replaced a
       * 3px band across the top of the playlist card, which stopped dead at the
       * card's border and made the colour look boxed in.
       *
       * Three separate soft blobs, not one blended gradient. Blending the whole
       * palette into a single sweep was the first attempt and it goes grey:
       * averaging six unrelated hues lands on mud, which read as a haze over
       * the rows rather than as colour. Overlapping blobs keep each hue
       * recognisable where it sits and only mix where they meet.
       *
       * Every stop reaches transparent inside its own box, so there is no mask
       * and no blur — which also means nothing can spill onto a neighbouring
       * component, and the carousel clipping its legs is a non-issue.
       */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-0 -top-8 -z-10 h-[440px]"
        style={{ background: wash }}
      />

      <header className="text-center">
        <h2 className="text-5xl font-semibold tracking-tight text-slate-900">{city.name}</h2>
        <p className="mt-2 flex items-center justify-center gap-2 text-[11px] tracking-[0.22em] text-slate-500 uppercase">
          <span
            aria-hidden="true"
            className="inline-block size-1.5 rounded-full"
            style={{ background: dot }}
          />
          {city.country}
        </p>
      </header>

      <div className="mt-6 flex flex-wrap items-center justify-center gap-1.5">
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
            className={`cursor-pointer rounded-full px-2 py-1 text-xs text-slate-400 transition duration-200 hover:text-slate-900 ${focusRing}`}
          >
            {showAll ? 'show fewer' : `+${hidden} more`}
          </button>
        )}
      </div>

      <div className="mt-6">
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
