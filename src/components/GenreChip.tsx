import type { CityGenre } from '../lib/types';
import { alpha, ink } from './tint';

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
export default function GenreChip({ genre, selected, playing, dimmed, onSelect }: GenreChipProps) {
  const color = ink(genre.color);
  const active = selected || playing;

  return (
    <button
      type="button"
      onClick={onSelect}
      aria-pressed={selected}
      title={genre.example ?? undefined}
      className={`group inline-flex max-w-full cursor-pointer items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs transition duration-200 hover:shadow-sm ${
        dimmed ? 'opacity-40' : ''
      }`}
      style={{
        color,
        borderColor: alpha(genre.color, active ? 0.55 : 0.28),
        background: active ? alpha(genre.color, 0.12) : 'transparent',
        fontWeight: selected ? 500 : 400,
      }}
    >
      <span
        aria-hidden="true"
        className="grid size-3 shrink-0 place-items-center rounded-full text-[7px] leading-none text-white"
        style={{ background: color }}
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
