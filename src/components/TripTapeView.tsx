import type { TripTapeEntry } from '../lib/tripTape';
import { alpha } from './tint';

const LEG_COLORS = ['#34d399', '#38bdf8', '#a78bfa', '#fbbf24', '#fb7185', '#2dd4bf'];
const legColor = (i: number) => LEG_COLORS[i % LEG_COLORS.length];

export interface TripTapeViewProps {
  entries: TripTapeEntry[];
  seed: number;
  playingUrl: string | null;
  onPlay(entry: TripTapeEntry): void;
  onPlayAll(): void;
  onRemix(): void;
}

/**
 * The Trip Tape: one generated playlist of real tracks for the whole journey,
 * composed client-side from the per-city tapes (see src/lib/tripTape.ts).
 * This is the deliverable: press play in Paris, land in Berlin.
 */
export default function TripTapeView({ entries, seed, playingUrl, onPlay, onPlayAll, onRemix }: TripTapeViewProps) {
  if (entries.length === 0) return null;
  return (
    <section className="overflow-hidden rounded-2xl border border-slate-800 bg-slate-900">
      <header className="flex flex-wrap items-center justify-between gap-x-6 gap-y-3 border-b border-slate-800 bg-gradient-to-r from-fuchsia-500/10 via-transparent to-transparent px-5 py-4 sm:px-6">
        <div className="min-w-0">
          <h2 className="text-xl font-semibold tracking-tight">
            ✦ Trip Tape
            <span className="ml-2 font-mono text-xs font-normal tracking-wide text-slate-500">· seed {seed}</span>
          </h2>
          <p className="mt-0.5 text-sm text-slate-400">
            {entries.length} real tracks, one journey — generated from the city tapes, artist-unique across the whole trip.
          </p>
        </div>
        <div className="flex shrink-0 gap-2">
          <button
            type="button"
            onClick={onRemix}
            className="cursor-pointer rounded-full border border-slate-700 px-4 py-2 text-sm font-medium text-slate-300 transition duration-200 hover:border-slate-500 hover:bg-slate-800 hover:text-slate-100"
          >
            <span aria-hidden="true">🎲</span> Remix
          </button>
          <button
            type="button"
            onClick={onPlayAll}
            className="cursor-pointer rounded-full bg-fuchsia-500 px-4 py-2 text-sm font-semibold text-fuchsia-950 transition duration-200 hover:bg-fuchsia-400"
          >
            <span aria-hidden="true">▶</span> Play the trip
          </button>
        </div>
      </header>

      <ol className="grid gap-x-6 divide-y divide-slate-800/60 px-2 sm:px-4 lg:grid-cols-2 lg:divide-y-0">
        {entries.map((e, i) => {
          const playing = e.track.previewUrl === playingUrl;
          const lc = legColor(e.legIndex);
          return (
            <li
              key={e.track.previewUrl + i}
              className="flex items-center gap-3 rounded-lg px-2 py-2"
              style={playing ? { background: alpha(lc, 0.08) } : undefined}
            >
              <span className="w-5 shrink-0 text-right font-mono text-[11px] tabular-nums text-slate-600">
                {String(i + 1).padStart(2, '0')}
              </span>
              <button
                type="button"
                onClick={() => onPlay(e)}
                aria-label={`${playing ? 'Stop' : 'Play'} ${e.track.title} by ${e.track.artist}`}
                className="relative size-9 shrink-0 cursor-pointer overflow-hidden rounded-md border border-slate-700"
              >
                {e.track.cover && <img src={e.track.cover} alt="" className="absolute inset-0 size-full object-cover opacity-80" />}
                <span aria-hidden="true" className="absolute inset-0 grid place-items-center bg-slate-950/45 text-[10px] text-slate-100">
                  {playing ? '⏸' : '▶'}
                </span>
              </button>
              <div className="min-w-0 flex-1">
                <p className="truncate text-sm font-medium text-slate-200">{e.track.title}</p>
                <p className="truncate text-xs text-slate-500">{e.track.artist}</p>
              </div>
              {e.isBridge && (
                <span
                  className="shrink-0 cursor-help rounded-full border border-slate-700 bg-slate-950/60 px-2 py-0.5 text-[10px] text-slate-400"
                  title="opens this city's chapter with the genre nearest to where the last city left off"
                >
                  ⌁
                </span>
              )}
              <span
                className="shrink-0 rounded-full border px-2 py-0.5 text-[10px] font-medium tracking-wide uppercase"
                style={{ color: lc, borderColor: alpha(lc, 0.4), background: alpha(lc, 0.12) }}
              >
                {e.cityName}
              </span>
            </li>
          );
        })}
      </ol>
    </section>
  );
}
