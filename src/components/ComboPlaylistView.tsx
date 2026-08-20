import { useState } from 'react';
import type { NowPlayingMeta } from '../lib/audio';
import type { Track, TripStop } from '../lib/types';
import StopTracks from './StopTracks';
import { alpha, Badge, Button, legColor, lift, PlayButton, ScoreBar, Section } from '../ui';

export interface ComboPlaylistViewProps {
  stops: TripStop[];
  /** Same seed + same trip => identical playlist, so it is surfaced in the UI. */
  seed: number;
  playingUrl: string | null;
  onPlay(url: string | null, meta?: NowPlayingMeta): void;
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
    <Section
      title="Trip Mix"
      kicker={`seed ${seed}`}
      subtitle={
        <>
          {stops.length} {stops.length === 1 ? 'stop' : 'stops'}
          {playable < stops.length && (
            <span className="text-slate-500"> · {playable} with previews</span>
          )}
        </>
      }
      actions={
        <>
          <Button onClick={onRemix}>Remix</Button>
          <Button variant="primary" onClick={onPlayAll} disabled={playable === 0}>
            <span aria-hidden="true">▶</span> Play all
          </Button>
        </>
      }
    >
      {stops.length === 0 ? (
        <p className="px-6 py-10 text-center text-sm text-slate-500">
          Add a couple of cities and your trip mix shows up here.
        </p>
      ) : (
        <ol className="divide-y divide-slate-800/70">
          {stops.map((stop, i) => {
            const { genre } = stop;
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

                  <PlayButton
                    playing={playing}
                    color={genre.color}
                    disabled={!genre.previewUrl}
                    label={`${playing ? 'Stop' : 'Play'} ${genre.name} from ${stop.cityName}`}
                    title={genre.previewUrl ? undefined : 'No preview available'}
                    onClick={() =>
                      onPlay(genre.previewUrl === playingUrl ? null : genre.previewUrl)
                    }
                  />

                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
                      <span
                        className="truncate text-sm font-semibold"
                        style={{ color: lift(genre.color) }}
                      >
                        {genre.name}
                      </span>

                      <Badge tint={legColor(stop.legIndex)} uppercase>
                        {stop.cityName}
                      </Badge>

                      {stop.isBridge && (
                        <Badge title="chosen to smooth the seam between cities">
                          <span aria-hidden="true">⌁</span> bridge
                        </Badge>
                      )}

                      {stop.via === 'translated' && (
                        <Badge title="no native match for your lens — the city's closest genre stands in">
                          ≈ closest match here
                        </Badge>
                      )}
                    </div>

                    <ScoreBar score={genre.score} color={genre.color} className="mt-1.5 max-w-md" />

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
    </Section>
  );
}
