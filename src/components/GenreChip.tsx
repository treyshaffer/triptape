import type { CityGenre } from '../lib/types';
import { alpha, lift, PlayButton, ScoreBar } from '../ui';

export interface GenreChipProps {
  genre: CityGenre;
  selected: boolean;
  playing: boolean;
  /** Clicking the genre name selects it (drives the city's Spotify embed). */
  onSelect(): void;
  /** Clicking ▶/⏸ toggles the 30s preview. */
  onPlay(): void;
}

/**
 * One genre as heard in one city: name tinted with the everynoise sonic color,
 * a score bar showing how distinctively the city listens to it, and a preview
 * toggle. Selection and playback are deliberately separate actions — you can
 * audition a genre without swapping the embed underneath you.
 */
export default function GenreChip({
  genre,
  selected,
  playing,
  onSelect,
  onPlay,
}: GenreChipProps) {
  const color = lift(genre.color);
  const hasPreview = Boolean(genre.previewUrl);

  return (
    <div
      className="group flex items-center gap-3 rounded-xl border px-3 py-2.5 transition duration-200"
      style={{
        borderColor: selected ? alpha(genre.color, 0.45) : 'transparent',
        background: selected ? alpha(genre.color, 0.09) : undefined,
        boxShadow: selected ? `inset 0 0 0 1px ${alpha(genre.color, 0.15)}` : undefined,
      }}
    >
      <PlayButton
        playing={playing}
        color={genre.color}
        disabled={!hasPreview}
        label={
          hasPreview
            ? `${playing ? 'Stop' : 'Play'} 30 second preview of ${genre.name}`
            : `No preview available for ${genre.name}`
        }
        title={hasPreview ? undefined : 'No preview available'}
        onClick={onPlay}
      />

      <button
        type="button"
        onClick={onSelect}
        aria-pressed={selected}
        className="min-w-0 flex-1 cursor-pointer text-left"
      >
        <div className="flex items-baseline gap-2">
          <span
            className="truncate text-sm font-semibold transition duration-200"
            style={{ color }}
          >
            {genre.name}
          </span>
          <span className="ml-auto shrink-0 font-mono text-[11px] tabular-nums text-slate-500">
            {genre.score.toFixed(2)}
          </span>
        </div>

        <ScoreBar score={genre.score} color={genre.color} className="mt-1.5" />

        {genre.example && (
          <p className="mt-1.5 truncate text-xs text-slate-500 transition duration-200 group-hover:text-slate-400">
            {genre.example}
          </p>
        )}
      </button>
    </div>
  );
}
