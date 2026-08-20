import type { CityGenre } from '../lib/types';
import { alpha, ink } from './tint';

export interface GenreChipProps {
  genre: CityGenre;
  playing: boolean;
  /** Toggles the 30s preview. */
  onPlay(): void;
}

/**
 * A genre as a tag, sitting next to the city name.
 *
 * CONTRACT CHANGE (was `{ genre, selected, playing, onSelect, onPlay }`):
 * `selected`/`onSelect` are gone. A city now has one playlist rather than one
 * per genre, so there is nothing to select — a genre is a label you can
 * optionally listen to. The whole pill is the play toggle.
 */
export default function GenreChip({ genre, playing, onPlay }: GenreChipProps) {
  const color = ink(genre.color);
  const hasPreview = Boolean(genre.previewUrl);

  return (
    <button
      type="button"
      onClick={onPlay}
      disabled={!hasPreview}
      title={genre.example ?? undefined}
      aria-label={
        hasPreview
          ? `${playing ? 'Stop' : 'Play'} a preview of ${genre.name}`
          : `${genre.name} — no preview available`
      }
      className="group inline-flex max-w-full items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs transition duration-200 disabled:cursor-default enabled:cursor-pointer enabled:hover:shadow-sm"
      style={{
        color,
        borderColor: alpha(genre.color, playing ? 0.55 : 0.28),
        background: playing ? alpha(genre.color, 0.12) : 'transparent',
      }}
    >
      <span
        aria-hidden="true"
        className="grid size-3 shrink-0 place-items-center rounded-full text-[7px] leading-none text-white"
        style={{ background: color }}
      >
        {/* The dot doubles as the transport: it fills in with ▶/⏸ on hover. */}
        {hasPreview && (
          <span className={playing ? 'opacity-100' : 'opacity-0 transition duration-200 group-hover:opacity-100'}>
            {playing ? '⏸' : '▶'}
          </span>
        )}
      </span>
      <span className="truncate">{genre.name}</span>
    </button>
  );
}
