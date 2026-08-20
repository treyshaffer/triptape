import type { CityTape } from '../lib/types';
import { alpha, lift } from './tint';

export interface CityTapePanelProps {
  tape: CityTape;
  /** genre slug -> display color (from the city's genres). */
  genreColors: Record<string, string>;
  playingUrl: string | null;
  onPlay(url: string | null): void;
  onPlayAll(): void;
}

const WHY_LABEL = { exemplar: 'scene artist', related: 'related artist', search: 'genre match', preview: 'genre preview' } as const;

/**
 * The generated City Tape: OUR playlist for this city, assembled from its
 * scored genre tags (see src/lib/cityTape.ts) — not a scraped playlist.
 * Every row's badge answers "why is this track here?".
 */
export default function CityTapePanel({ tape, genreColors, playingUrl, onPlay, onPlayAll }: CityTapePanelProps) {
  return (
    <div className="flex max-h-[352px] flex-col overflow-hidden rounded-xl border border-slate-800 bg-slate-950/40">
      <div className="flex items-center justify-between border-b border-slate-800 px-3 py-2">
        <span className="text-[11px] text-slate-500">
          {tape.tracks.length} tracks · generated from genre tags, not scraped
        </span>
        <button
          type="button"
          onClick={onPlayAll}
          className="cursor-pointer rounded-full bg-emerald-500/90 px-3 py-1 text-xs font-semibold text-emerald-950 transition duration-200 hover:bg-emerald-400"
        >
          <span aria-hidden="true">▶</span> Play tape
        </button>
      </div>
      <ol className="divide-y divide-slate-800/60 overflow-y-auto">
        {tape.tracks.map((t, i) => {
          const playing = t.previewUrl === playingUrl;
          const color = genreColors[t.genreSlug] ?? '#94a3b8';
          return (
            <li
              key={t.previewUrl + i}
              className="flex items-center gap-2.5 px-3 py-1.5"
              style={playing ? { background: alpha(color, 0.1) } : undefined}
            >
              <button
                type="button"
                onClick={() => onPlay(playing ? null : t.previewUrl)}
                aria-label={`${playing ? 'Stop' : 'Play'} ${t.title} by ${t.artist}`}
                className="relative size-8 shrink-0 cursor-pointer overflow-hidden rounded-md border border-slate-700"
              >
                {t.cover && <img src={t.cover} alt="" className="absolute inset-0 size-full object-cover opacity-80" />}
                <span
                  aria-hidden="true"
                  className="absolute inset-0 grid place-items-center bg-slate-950/45 text-[10px] text-slate-100"
                >
                  {playing ? '⏸' : '▶'}
                </span>
              </button>
              <div className="min-w-0 flex-1">
                <p className="truncate text-xs font-medium text-slate-200">{t.title}</p>
                <p className="truncate text-[11px] text-slate-500">{t.artist}</p>
              </div>
              <span
                className="shrink-0 rounded-full border px-1.5 py-px text-[9px] tracking-wide"
                style={{ color: lift(color), borderColor: alpha(color, 0.35), background: alpha(color, 0.1) }}
                title={`via ${WHY_LABEL[t.why]} · genre: ${t.genreSlug}`}
              >
                {WHY_LABEL[t.why]}
              </span>
            </li>
          );
        })}
      </ol>
    </div>
  );
}
