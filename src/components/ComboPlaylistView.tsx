import { useState } from 'react';
import type { Track, TripStop } from '../lib/types';
import StopTracks from './StopTracks';
import { alpha, lift } from './tint';

/** Per-leg identity colors for the city badges. Cycles past 6 legs. */
const LEG_COLORS = ['#34d399', '#38bdf8', '#a78bfa', '#fbbf24', '#fb7185', '#2dd4bf'];
const legColor = (i: number) => LEG_COLORS[((i % LEG_COLORS.length) + LEG_COLORS.length) % LEG_COLORS.length];

export interface ComboPlaylistViewProps {
  stops: TripStop[];
  /** Same seed + same trip => identical playlist, so it is surfaced in the UI. */
  seed: number;
  playingUrl: string | null;
  onPlay(url: string | null): void;
  onRemix(): void;
  onPlayAll(): void;
  /** When provided, stops can expand into provider-resolved track lists. */
  loadTracks?(slug: string): Promise<Track[]>;
}

/**
 * The generated cross-city mix. Stops are ordered as they play; bridge stops
 * are the engine's picks for smoothing the seam between two cities and are
 * marked so the ordering reads as intentional rather than shuffled.
 */
export default function ComboPlaylistView({
  stops,
  seed,
  playingUrl,
  onPlay,
  onRemix,
  onPlayAll,
  loadTracks,
}: ComboPlaylistViewProps) {
  const playable = stops.filter(s => s.genre.previewUrl).length;
  const [expandedSlug, setExpandedSlug] = useState<string | null>(null);

  return (
    <section className="overflow-hidden rounded-2xl border border-slate-800 bg-slate-900">
      <header className="flex flex-wrap items-center justify-between gap-x-6 gap-y-3 border-b border-slate-800 bg-gradient-to-r from-emerald-500/10 via-transparent to-transparent px-5 py-4 sm:px-6">
        <div className="min-w-0">
          <h2 className="text-xl font-semibold tracking-tight text-slate-100">
            Trip Mix
            <span className="ml-2 font-mono text-xs font-normal tracking-wide text-slate-500">
              · seed {seed}
            </span>
          </h2>
          <p className="mt-0.5 text-sm text-slate-400">
            {stops.length} {stops.length === 1 ? 'stop' : 'stops'}
            {playable < stops.length && (
              <span className="text-slate-500"> · {playable} with previews</span>
            )}
          </p>
        </div>

        <div className="flex shrink-0 gap-2">
          <button
            type="button"
            onClick={onRemix}
            className="cursor-pointer rounded-full border border-slate-700 px-4 py-2 text-sm font-medium text-slate-300 transition duration-200 hover:border-slate-500 hover:bg-slate-800 hover:text-slate-100"
          >
            Remix
          </button>
          <button
            type="button"
            onClick={onPlayAll}
            disabled={playable === 0}
            className="cursor-pointer rounded-full bg-emerald-500 px-4 py-2 text-sm font-semibold text-emerald-950 transition duration-200 hover:bg-emerald-400 disabled:cursor-not-allowed disabled:opacity-40 disabled:hover:bg-emerald-500"
          >
            <span aria-hidden="true">▶</span> Play all
          </button>
        </div>
      </header>

      {stops.length === 0 ? (
        <p className="px-6 py-10 text-center text-sm text-slate-500">
          Add a couple of cities and your trip mix shows up here.
        </p>
      ) : (
        <ol className="divide-y divide-slate-800/70">
          {stops.map((stop, i) => {
            const { genre } = stop;
            const color = lift(genre.color);
            const lc = legColor(stop.legIndex);
            const playing = Boolean(genre.previewUrl) && genre.previewUrl === playingUrl;

            return (
              <li
                key={`${stop.citySlug}-${genre.slug}-${i}`}
                className="px-4 py-3 transition duration-200 hover:bg-slate-800/40 sm:px-6"
                style={playing ? { background: alpha(genre.color, 0.08) } : undefined}
              >
                <div className="flex items-center gap-3 sm:gap-4">
                <span className="w-6 shrink-0 text-right font-mono text-xs tabular-nums text-slate-600">
                  {String(i + 1).padStart(2, '0')}
                </span>

                <button
                  type="button"
                  onClick={() =>
                    onPlay(genre.previewUrl === playingUrl ? null : genre.previewUrl)
                  }
                  disabled={!genre.previewUrl}
                  aria-label={`${playing ? 'Stop' : 'Play'} ${genre.name} from ${stop.cityName}`}
                  title={genre.previewUrl ? undefined : 'No preview available'}
                  className="flex size-9 shrink-0 items-center justify-center rounded-full border text-xs transition duration-200 disabled:cursor-not-allowed disabled:opacity-30"
                  style={{
                    borderColor: alpha(genre.color, playing ? 0.9 : 0.4),
                    background: alpha(genre.color, playing ? 0.28 : 0.1),
                    color,
                  }}
                >
                  <span aria-hidden="true">{playing ? '⏸' : '▶'}</span>
                </button>

                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
                    <span className="truncate text-sm font-semibold" style={{ color }}>
                      {genre.name}
                    </span>

                    <span
                      className="shrink-0 rounded-full border px-2 py-0.5 text-[10px] font-medium tracking-wide uppercase"
                      style={{
                        color: lc,
                        borderColor: alpha(lc, 0.4),
                        background: alpha(lc, 0.12),
                      }}
                    >
                      {stop.cityName}
                    </span>

                    {stop.isBridge && (
                      <span
                        className="shrink-0 cursor-help rounded-full border border-slate-700 bg-slate-950/60 px-2 py-0.5 text-[10px] font-medium tracking-wide text-slate-400"
                        title="chosen to smooth the seam between cities"
                      >
                        <span aria-hidden="true">⌁</span> bridge
                      </span>
                    )}

                    {stop.via === 'translated' && (
                      <span
                        className="shrink-0 cursor-help rounded-full border border-slate-700 bg-slate-950/60 px-2 py-0.5 text-[10px] font-medium tracking-wide text-slate-400"
                        title="no native match for your lens — the city's closest genre stands in"
                      >
                        ≈ closest match here
                      </span>
                    )}
                  </div>

                  <div
                    className="mt-1.5 h-1 w-full max-w-md overflow-hidden rounded-full"
                    style={{ background: alpha(genre.color, 0.14) }}
                    role="img"
                    aria-label={`Affinity score ${Math.round(genre.score * 100)} out of 100`}
                  >
                    <div
                      className="h-full rounded-full transition-[width] duration-200"
                      style={{
                        width: `${Math.max(2, Math.min(100, genre.score * 100))}%`,
                        background: color,
                      }}
                    />
                  </div>

                  {genre.example && (
                    <p className="mt-1 truncate text-xs text-slate-500">{genre.example}</p>
                  )}
                </div>

                <span className="hidden shrink-0 font-mono text-[11px] tabular-nums text-slate-500 sm:block">
                  {genre.score.toFixed(2)}
                </span>

                {loadTracks && (
                  <button
                    type="button"
                    onClick={() => setExpandedSlug(e => (e === genre.slug ? null : genre.slug))}
                    aria-expanded={expandedSlug === genre.slug}
                    className="shrink-0 cursor-pointer rounded-full border border-slate-700 px-2 py-1 text-[10px] tracking-wide text-slate-400 transition duration-200 hover:border-slate-500 hover:text-slate-200"
                  >
                    tracks {expandedSlug === genre.slug ? '▴' : '▾'}
                  </button>
                )}
                </div>

                {loadTracks && expandedSlug === genre.slug && (
                  <StopTracks
                    genreSlug={genre.slug}
                    genreColor={genre.color}
                    loadTracks={loadTracks}
                    playingUrl={playingUrl}
                    onPlay={onPlay}
                  />
                )}
              </li>
            );
          })}
        </ol>
      )}
    </section>
  );
}
