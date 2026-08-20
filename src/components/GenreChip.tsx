import type { CityGenre } from '../lib/types';
import { alpha, ink } from './tint';
import { focusRing } from './styles';

export interface GenreChipProps {
  genre: CityGenre;
  /** This genre's playlist is the one currently showing. */
  selected: boolean;
  /** This genre's preview is the audio currently playing. */
  playing: boolean;
  /**
   * Outside the active Taste Lens. Opacity only, and still clickable — a lens
   * narrows what the mix draws on, it does not take genres away from you.
   */
  dimmed?: boolean;
  /**
   * The colour of this genre's family, matching the filter rail. Within one
   * city the genres are usually near neighbours on the everynoise wheel — all
   * of Paris's top six are olive — so colouring by genre alone gave a row of
   * tags that looked identical. The dot carries the family instead, which is
   * distinct by construction and says which filter would catch this tag.
   */
  familyColor?: string;
  onSelect(): void;
}

/**
 * A genre as a tag, sitting next to the city name.
 *
 * One click does two things on purpose: it narrows the card's playlist to this
 * genre AND starts its 30s preview, so you hear the genre immediately instead
 * of waiting for the embed to load. `selected` and `playing` are separate
 * because the sampler can walk on to another genre while this one stays chosen.
 */
export default function GenreChip({
  genre,
  selected,
  playing,
  dimmed,
  familyColor,
  onSelect,
}: GenreChipProps) {
  const color = ink(genre.color);
  const active = selected || playing;

  /*
   * Tags carry their own white surface rather than sitting transparent on the
   * card. Transparent was the bug: a city's wash is built from these very same
   * hues, so an olive tag on Paris's olive wash had almost no separation and
   * the whole header read as mud. Giving each tag a surface puts the genre
   * colour back on white, where it was designed to be legible.
   *
   * Active tags layer a tint OVER that white (two backgrounds, not one) so
   * they stay opaque instead of letting the wash bleed through again.
   */
  const surface = active
    ? `linear-gradient(${alpha(genre.color, 0.16)}, ${alpha(genre.color, 0.16)}), #ffffff`
    : 'rgba(255, 255, 255, 0.92)';

  return (
    <button
      type="button"
      onClick={onSelect}
      aria-pressed={selected}
      title={genre.example ?? undefined}
      className={`group inline-flex max-w-full cursor-pointer items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs shadow-sm transition duration-200 hover:shadow ${focusRing} ${
        dimmed ? 'opacity-40' : ''
      }`}
      style={{
        color,
        borderColor: alpha(genre.color, active ? 0.6 : 0.35),
        background: surface,
        fontWeight: selected ? 500 : 400,
      }}
    >
      <span
        aria-hidden="true"
        className="grid size-3 shrink-0 place-items-center rounded-full text-[7px] leading-none text-white"
        style={{ background: familyColor ?? color }}
      >
        {genre.previewUrl && (
          <span
            className={
              playing ? 'opacity-100' : 'opacity-0 transition duration-200 group-hover:opacity-100'
            }
          >
            {playing ? '⏸' : '▶'}
          </span>
        )}
      </span>
      <span className="truncate">{genre.name}</span>
    </button>
  );
}
