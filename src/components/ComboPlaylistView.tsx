import { useState } from 'react';
import type { Track, TripStop } from '../lib/types';
import StopTracks from './StopTracks';
import { alpha, ink } from './tint';

/** Per-leg identity colors for the city badges. Cycles past 6 legs. */
const LEG_COLORS = ['#0f766e', '#1d4ed8', '#7c3aed', '#b45309', '#be123c', '#0e7490'];
const legColor = (i: number) =>
  LEG_COLORS[((i % LEG_COLORS.length) + LEG_COLORS.length) % LEG_COLORS.length];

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
 * The cross-city mix: one running order stitched from every leg.
 *
 * NOTE: not on the main flow right now — the trip view shows one playlist per
 * city instead. Kept because the blended mix is still the more interesting
 * artifact once the engine can build it properly.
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
  const [expandedSlug, setExpandedSlug] = useState<string | null>(null);
  const playable = stops.filter(s => s.genre.previewUrl).length;

  return (
    <section>
      <header className="flex flex-wrap items-center justify-between gap-x-6 gap-y-3 border-b border-slate-100 pb-4">
        <div className="min-w-0">
          <h2 className="text-xl font-semibold tracking-tight text-slate-900">Trip Mix</h2>
          <p className="mt-0.5 text-sm text-slate-400">
            {stops.length} {stops.length === 1 ? 'stop' : 'stops'} · seed {seed}
          </p>
        </div>

        <div className="flex shrink-0 gap-2">
          <button
            type="button"
            onClick={onRemix}
            className="cursor-pointer rounded-full border border-slate-200 px-4 py-2 text-sm text-slate-600 transition duration-200 hover:border-slate-900 hover:text-slate-900"
          >
            Remix
          </button>
          <button
            type="button"
            onClick={onPlayAll}
            disabled={playable === 0}
            className="cursor-pointer rounded-full bg-slate-900 px-4 py-2 text-sm font-medium text-white transition duration-200 hover:bg-slate-700 disabled:cursor-not-allowed disabled:bg-slate-100 disabled:text-slate-400"
          >
            Play all
          </button>
        </div>
      </header>

      {stops.length === 0 ? (
        <p className="py-10 text-center text-sm text-slate-400">
          Add a couple of cities and your trip mix shows up here.
        </p>
      ) : (
        <ol className="divide-y divide-slate-50">
          {stops.map((stop, i) => {
            const { genre } = stop;
            const color = ink(genre.color);
            const lc = legColor(stop.legIndex);
            const playing = Boolean(genre.previewUrl) && genre.previewUrl === playingUrl;

            return (
              <li key={`${stop.citySlug}-${genre.slug}-${i}`}>
               <div className="flex items-center gap-4 py-3 transition duration-200 hover:bg-slate-50/70">
                <span className="w-5 shrink-0 text-right text-xs text-slate-300 tabular-nums">
                  {i + 1}
                </span>

                <button
                  type="button"
                  onClick={() =>
                    onPlay(genre.previewUrl === playingUrl ? null : genre.previewUrl)
                  }
                  disabled={!genre.previewUrl}
                  aria-label={`${playing ? 'Stop' : 'Play'} ${genre.name} from ${stop.cityName}`}
                  title={genre.previewUrl ? undefined : 'No preview available'}
                  className="flex size-8 shrink-0 cursor-pointer items-center justify-center rounded-full border text-[10px] transition duration-200 disabled:cursor-not-allowed disabled:opacity-25"
                  style={{
                    color,
                    borderColor: alpha(genre.color, playing ? 0.6 : 0.25),
                    background: playing ? alpha(genre.color, 0.12) : undefined,
                  }}
                >
                  <span aria-hidden="true">{playing ? '⏸' : '▶'}</span>
                </button>

                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
                    <span className="truncate text-sm font-medium" style={{ color }}>
                      {genre.name}
                    </span>
                    <span className="shrink-0 text-xs" style={{ color: lc }}>
                      {stop.cityName}
                    </span>
                    {stop.isBridge && (
                      <span
                        className="shrink-0 cursor-help text-xs text-slate-300"
                        title="chosen to smooth the seam between cities"
                      >
                        ⌁ bridge
                      </span>
                    )}
                  </div>
                  {genre.example && (
                    <p className="mt-0.5 truncate text-xs text-slate-400">{genre.example}</p>
                  )}
                </div>

                {loadTracks && (
                  <button
                    type="button"
                    onClick={() => setExpandedSlug(v => (v === genre.slug ? null : genre.slug))}
                    aria-expanded={expandedSlug === genre.slug}
                    className="shrink-0 cursor-pointer text-xs text-slate-300 transition duration-200 hover:text-slate-900"
                  >
                    tracks {expandedSlug === genre.slug ? '▴' : '▾'}
                  </button>
                )}
               </div>

                {loadTracks && expandedSlug === genre.slug && (
                  <StopTracks
                    key={stop.genre.slug}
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
