import type { PlayerState } from '../lib/audio';
import { LEG_COLORS, alpha, lift } from './tint';

export interface NowPlayingBarProps {
  state: PlayerState;
  onPauseResume(): void;
  onStop(): void;
}

/**
 * SoundCloud-style fixed transport bar: the ONE place playback shows up,
 * whatever component started it (chip, tape, map dot, trip radio). Cover,
 * marquee title, progress line, pause/stop. Hidden when nothing is loaded.
 */
export default function NowPlayingBar({ state, onPauseResume, onStop }: NowPlayingBarProps) {
  const { url, meta, paused, time, duration } = state;
  const active = !!url;
  const accent = meta?.color ?? LEG_COLORS[0];
  const progress = duration > 0 ? Math.min(100, (time / duration) * 100) : 0;
  const label = meta ? `${meta.title}${meta.subtitle ? ` — ${meta.subtitle}` : ''}` : 'Preview';

  return (
    <div
      aria-hidden={!active}
      className={`fixed inset-x-0 bottom-0 z-20 border-t border-slate-800 bg-slate-950/95 backdrop-blur transition-transform duration-300 ${
        active ? 'translate-y-0' : 'pointer-events-none translate-y-full'
      }`}
    >
      <div className="h-0.5 w-full bg-slate-800">
        <div
          className="h-full transition-[width] duration-300 ease-linear"
          style={{ width: `${progress}%`, background: lift(accent) }}
        />
      </div>
      <div className="mx-auto flex max-w-5xl items-center gap-3 px-4 py-2 sm:px-6">
        <div
          className="relative size-9 shrink-0 overflow-hidden rounded-md border"
          style={{ borderColor: alpha(accent, 0.5), background: alpha(accent, 0.15) }}
        >
          {meta?.cover ? (
            <img src={meta.cover} alt="" className="size-full object-cover" />
          ) : (
            <span className="grid size-full place-items-center text-xs" style={{ color: lift(accent) }} aria-hidden="true">
              ♫
            </span>
          )}
        </div>

        <div className="min-w-0 flex-1 overflow-hidden" title={label}>
          <div className="marquee-window">
            <span className="marquee-text text-sm text-slate-200">
              <span className="font-semibold" style={{ color: lift(accent) }}>{meta?.title ?? 'Preview'}</span>
              {meta?.subtitle && <span className="text-slate-400"> — {meta.subtitle}</span>}
            </span>
          </div>
        </div>

        <span className="hidden shrink-0 font-mono text-[11px] tabular-nums text-slate-500 sm:block">
          {fmt(time)} / {fmt(duration)}
        </span>

        <button
          type="button"
          onClick={onPauseResume}
          aria-label={paused ? 'Resume' : 'Pause'}
          className="flex size-8 shrink-0 cursor-pointer items-center justify-center rounded-full border text-xs transition duration-200"
          style={{ borderColor: alpha(accent, 0.6), background: alpha(accent, 0.18), color: lift(accent) }}
        >
          <span aria-hidden="true">{paused ? '▶' : '⏸'}</span>
        </button>
        <button
          type="button"
          onClick={onStop}
          aria-label="Stop playback"
          className="flex size-8 shrink-0 cursor-pointer items-center justify-center rounded-full border border-slate-700 text-xs text-slate-400 transition duration-200 hover:border-slate-500 hover:text-slate-200"
        >
          <span aria-hidden="true">✕</span>
        </button>
      </div>
    </div>
  );
}

const fmt = (s: number) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;
