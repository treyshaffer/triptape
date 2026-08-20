import type { TripStop } from '../lib/types';
import { alpha, ink, spectrum } from './tint';

export interface CityMixProps {
  cityName: string;
  /** "The Sound of <city>" — the engine's weighted walk through its genres. */
  stops: TripStop[];
  playingUrl: string | null;
  onPlay(url: string | null): void;
  /** Play the whole thing, auto-advancing. */
  onPlayAll(): void;
}

/**
 * The city's own playlist — the main event of a city view.
 *
 * Each row is a genre the city is known for, represented by a real track. The
 * row currently sounding is tinted with its genre color, so playing the whole
 * mix reads as a walk across the city's palette.
 */
export default function CityMix({ cityName, stops, playingUrl, onPlay, onPlayAll }: CityMixProps) {
  const playable = stops.filter(s => s.genre.previewUrl).length;
  const anyPlaying = stops.some(s => s.genre.previewUrl && s.genre.previewUrl === playingUrl);

  if (stops.length === 0) {
    return (
      <p className="rounded-2xl border border-dashed border-slate-200 px-6 py-10 text-center text-sm text-slate-400">
        No playlist for {cityName} yet.
      </p>
    );
  }

  return (
    <section className="overflow-hidden rounded-2xl border border-slate-100">
      {/* Hoisted and deduped by React 19, so the three cards in the carousel
          share one copy. Reduced motion drops the animation entirely rather
          than shortening it. */}
      <style href="triptape-deal" precedence="medium">{`
        @keyframes triptape-deal {
          from { opacity: 0; transform: translateY(3px); }
          to { opacity: 1; transform: none; }
        }
        .triptape-deal { animation: triptape-deal 240ms ease-out both; }
        @media (prefers-reduced-motion: reduce) {
          .triptape-deal { animation: none; }
        }
      `}</style>
      {/* Same palette as the city header, tying the playlist to its city. */}
      <div
        aria-hidden="true"
        className="h-[3px] w-full"
        style={{ background: spectrum(stops.map(s => s.genre.color)) }}
      />
      <header className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2 border-b border-slate-50 px-5 py-4">
        <div className="min-w-0">
          <h3 className="font-medium text-slate-900">The Sound of {cityName}</h3>
          <p className="mt-0.5 text-xs text-slate-400">
            {stops.length} genres · {playable} playable
          </p>
        </div>
        <button
          type="button"
          onClick={() => (anyPlaying ? onPlay(null) : onPlayAll())}
          disabled={playable === 0}
          className="shrink-0 cursor-pointer rounded-full bg-slate-900 px-5 py-2 text-sm text-white transition duration-200 hover:bg-slate-700 disabled:cursor-not-allowed disabled:bg-slate-100 disabled:text-slate-400"
        >
          <span aria-hidden="true">{anyPlaying ? '⏹' : '▶'}</span>{' '}
          {anyPlaying ? 'Stop' : 'Play'}
        </button>
      </header>

      <ol className="divide-y divide-slate-50">
        {stops.map((stop, i) => {
          const { genre } = stop;
          const color = ink(genre.color);
          const playing = Boolean(genre.previewUrl) && genre.previewUrl === playingUrl;

          return (
            <li
              key={`${genre.slug}-${i}`}
              // Rows are keyed by genre, so a new lens deals a new hand in.
              // Capped stagger: 8 rows should feel brisk, not choreographed.
              className="triptape-deal relative flex items-center gap-4 px-5 py-3 transition duration-200 hover:bg-slate-50/70"
              style={{
                animationDelay: `${Math.min(i, 8) * 28}ms`,
                ...(playing ? { background: alpha(genre.color, 0.07) } : {}),
              }}
            >
              {/* Playhead: the sounding row wears its own genre's colour. */}
              <span
                aria-hidden="true"
                className="absolute inset-y-0 left-0 w-[3px] transition-opacity duration-200"
                style={{ background: color, opacity: playing ? 1 : 0 }}
              />

              <span className="w-5 shrink-0 text-right text-xs text-slate-300 tabular-nums">
                {i + 1}
              </span>

              <button
                type="button"
                onClick={() => onPlay(genre.previewUrl === playingUrl ? null : genre.previewUrl)}
                disabled={!genre.previewUrl}
                aria-label={`${playing ? 'Stop' : 'Play'} ${genre.name}`}
                title={genre.previewUrl ? undefined : 'No preview available'}
                className="flex size-8 shrink-0 cursor-pointer items-center justify-center rounded-full border text-[10px] transition duration-200 disabled:cursor-not-allowed disabled:opacity-25"
                style={{
                  color,
                  borderColor: alpha(genre.color, playing ? 0.6 : 0.25),
                  background: playing ? alpha(genre.color, 0.14) : undefined,
                }}
              >
                <span aria-hidden="true">{playing ? '⏸' : '▶'}</span>
              </button>

              <div className="min-w-0 flex-1">
                <p className="truncate text-sm" style={{ color }}>
                  {genre.name}
                </p>
                {genre.example && (
                  <p className="mt-0.5 truncate text-xs text-slate-400">{genre.example}</p>
                )}
              </div>

              {stop.isBridge && (
                <span
                  className="shrink-0 cursor-help text-xs text-slate-300"
                  title="chosen to smooth the seam between cities"
                >
                  ⌁
                </span>
              )}
            </li>
          );
        })}
      </ol>
    </section>
  );
}
