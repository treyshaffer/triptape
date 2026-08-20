import { useState } from 'react';
import type { City, CityGenre, TripStop } from '../lib/types';
import GenreChip from './GenreChip';
import CityMix from './CityMix';
import { alpha, cityColor, cityWash } from './tint';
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
  /** The genre's family colour, shared with the filter rail. */
  familyColor?(genre: CityGenre): string | undefined;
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
  familyColor,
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

      <header className="pt-10 text-center">
        {/*
         * Near-black at a large size still sat flat against a coloured wash —
         * same value, no separation. Two things lift it without resorting to a
         * decorative face: a white halo pushes the wash away from the glyph
         * edges, and a short drop in the city's own colour gives the letters
         * depth and ties the name to the colour language used everywhere else.
         * Both are shadows, so the text itself stays near-black and keeps its
         * contrast — nothing here trades legibility for effect.
         */}
        <h2
          className="text-6xl font-bold tracking-tighter text-slate-900"
          style={{
            textShadow: `0 0 32px rgba(255,255,255,0.9), 0 0 8px rgba(255,255,255,0.7), 0 2px 0 ${alpha(dot, 0.22)}`,
          }}
        >
          {city.name}
        </h2>
        {/*
         * The city's colour as a rule under its name, rather than a dot beside
         * the country. The dot read as though it belonged to the country —
         * France does not have a colour here, Paris does — and a mark sitting
         * directly under the name is unambiguous about what it labels. Fading
         * at both ends keeps it a signature rather than a divider.
         */}
        <span
          aria-hidden="true"
          className="mx-auto mt-4 block h-[3px] w-14 rounded-full"
          style={{
            background: `linear-gradient(90deg, transparent, ${dot} 25%, ${dot} 75%, transparent)`,
          }}
        />

        <p className="mt-4 text-[11px] font-medium tracking-[0.22em] text-slate-600 uppercase">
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
            familyColor={familyColor?.(genre)}
            onSelect={() => onOpenGenre(genre)}
          />
        ))}

        {hidden > 0 && (
          <button
            type="button"
            onClick={() => setShowAll(v => !v)}
            className={`cursor-pointer rounded-full px-2 py-1 text-xs text-slate-600 transition duration-200 hover:text-slate-900 ${focusRing}`}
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
