import { useEffect, useState } from 'react';

export interface QueueItem {
  url: string;
  label: string;
  sublabel?: string;
  color?: string;
}

export interface NowPlayingBarProps {
  /** e.g. `london rap — Yung Fume "Secrets"`. Null hides the bar entirely. */
  label: string | null;
  onStop(): void;

  /* --- transport, all optional: a caller that only has a label still works --- */

  /** Second line, e.g. `Paris · France`. */
  sublabel?: string | null;
  /** Accent colour, usually the genre's everynoise colour. */
  color?: string;
  /**
   * The singleton <audio>. Given one, the bar reads progress straight off the
   * element that is actually playing rather than keeping its own copy.
   */
  audio?: HTMLAudioElement | null;

  onPrevious?(): void;
  onNext?(): void;
  canPrevious?: boolean;
  canNext?: boolean;

  queue?: readonly QueueItem[];
  queueIndex?: number;
  onPlayQueueItem?(index: number): void;

  volume?: number;
  muted?: boolean;
  onVolumeChange?(volume: number): void;
  onToggleMuted?(): void;
}

/**
 * Fixed transport bar. Stays mounted so it can animate in and out, but is fully
 * hidden (and removed from the a11y tree + pointer events) when nothing plays.
 *
 * Every control past label/stop is optional and only renders when the parent
 * hands it a handler, so this stays usable from a surface that has nothing but
 * a label (DevGallery) as well as from the wired app.
 */
export default function NowPlayingBar({
  label,
  onStop,
  sublabel,
  color,
  audio,
  onPrevious,
  onNext,
  canPrevious = false,
  canNext = false,
  queue,
  queueIndex = -1,
  onPlayQueueItem,
  volume = 1,
  muted = false,
  onVolumeChange,
  onToggleMuted,
}: NowPlayingBarProps) {
  const open = Boolean(label);
  const progress = useProgress(audio, open);
  const [queueRequested, setQueueOpen] = useState(false);
  // Derived, not an effect: a closed bar must not leave the queue panel hanging
  // open behind it, and clamping during render avoids a second pass.
  const queueOpen = queueRequested && open;

  const accent = color ?? '#0f172a';
  const hasQueue = Boolean(queue && queue.length > 0 && onPlayQueueItem);

  return (
    <div
      aria-hidden={!open}
      className={`fixed inset-x-0 bottom-0 z-50 transition duration-200 ${
        open ? 'translate-y-0 opacity-100' : 'pointer-events-none translate-y-full opacity-0'
      }`}
    >
      {hasQueue && queueOpen && (
        <div className="mx-auto max-w-3xl px-6">
          <ol className="mb-2 max-h-64 overflow-y-auto rounded-2xl border border-slate-200 bg-white/95 p-1.5 shadow-xl shadow-slate-900/5 backdrop-blur">
            {queue!.map((item, i) => (
              <li key={`${item.url}-${i}`}>
                <button
                  type="button"
                  onClick={() => onPlayQueueItem!(i)}
                  aria-current={i === queueIndex}
                  tabIndex={open ? 0 : -1}
                  className={`flex w-full cursor-pointer items-baseline gap-2 rounded-xl px-3 py-2 text-left transition duration-200 ${
                    i === queueIndex ? 'bg-slate-100' : 'hover:bg-slate-50'
                  }`}
                >
                  <span className="w-5 shrink-0 text-xs text-slate-300 tabular-nums">{i + 1}</span>
                  <span className="min-w-0 flex-1 truncate text-sm text-slate-900">
                    {item.label}
                  </span>
                  {item.sublabel && (
                    <span className="shrink-0 text-xs text-slate-400">{item.sublabel}</span>
                  )}
                </button>
              </li>
            ))}
          </ol>
        </div>
      )}

      <div className="border-t border-slate-200 bg-white/90 backdrop-blur">
        {/* Progress line, flush to the top edge of the bar. */}
        <div className="h-0.5 w-full bg-slate-100">
          <div
            className="h-full transition-[width] duration-200"
            style={{ width: `${progress * 100}%`, background: accent }}
          />
        </div>

        <div className="mx-auto flex max-w-3xl items-center gap-4 px-6 py-3">
          <span className="flex items-end gap-[3px]" aria-hidden="true">
            <i
              className="h-2.5 w-[3px] animate-pulse rounded-full [animation-delay:0ms]"
              style={{ background: accent }}
            />
            <i
              className="h-4 w-[3px] animate-pulse rounded-full [animation-delay:150ms]"
              style={{ background: accent }}
            />
            <i
              className="h-2 w-[3px] animate-pulse rounded-full [animation-delay:300ms]"
              style={{ background: accent }}
            />
          </span>

          <div className="min-w-0 flex-1">
            <p className="truncate text-sm text-slate-600" aria-live="polite">
              {label}
            </p>
            {sublabel && <p className="truncate text-xs text-slate-400">{sublabel}</p>}
          </div>

          {onPrevious && (
            <button
              type="button"
              onClick={onPrevious}
              disabled={!canPrevious}
              aria-label="Previous track"
              tabIndex={open ? 0 : -1}
              className={transportBtn}
            >
              <span aria-hidden="true">⏮</span>
            </button>
          )}
          {onNext && (
            <button
              type="button"
              onClick={onNext}
              disabled={!canNext}
              aria-label="Next track"
              tabIndex={open ? 0 : -1}
              className={transportBtn}
            >
              <span aria-hidden="true">⏭</span>
            </button>
          )}

          {onToggleMuted && (
            <button
              type="button"
              onClick={onToggleMuted}
              aria-label={muted ? 'Unmute' : 'Mute'}
              aria-pressed={muted}
              tabIndex={open ? 0 : -1}
              className={transportBtn}
            >
              <span aria-hidden="true">{muted || volume === 0 ? '🔇' : '🔊'}</span>
            </button>
          )}
          {onVolumeChange && (
            <input
              type="range"
              min={0}
              max={1}
              step={0.05}
              value={muted ? 0 : volume}
              onChange={e => onVolumeChange(Number(e.target.value))}
              aria-label="Volume"
              tabIndex={open ? 0 : -1}
              className="hidden w-24 cursor-pointer accent-slate-900 sm:block"
            />
          )}

          {hasQueue && (
            <button
              type="button"
              onClick={() => setQueueOpen(v => !v)}
              aria-expanded={queueOpen}
              aria-label={`${queueOpen ? 'Hide' : 'Show'} queue`}
              tabIndex={open ? 0 : -1}
              className={transportBtn}
            >
              <span aria-hidden="true">☰</span>
            </button>
          )}

          <button
            type="button"
            onClick={onStop}
            tabIndex={open ? 0 : -1}
            className="shrink-0 cursor-pointer rounded-full border border-slate-200 px-3.5 py-1.5 text-sm text-slate-500 transition duration-200 hover:border-slate-900 hover:text-slate-900"
          >
            Stop
          </button>
        </div>
      </div>
    </div>
  );
}

const transportBtn =
  'flex size-8 shrink-0 cursor-pointer items-center justify-center rounded-full text-slate-500 transition duration-200 hover:bg-slate-100 hover:text-slate-900 disabled:cursor-not-allowed disabled:opacity-30 disabled:hover:bg-transparent';

/**
 * 0..1 progress, read off the real element.
 *
 * Subscribes to the element's own events rather than polling: `timeupdate`
 * fires ~4x/s while playing and stops firing when it is not, so an idle bar
 * costs nothing.
 */
function useProgress(audio: HTMLAudioElement | null | undefined, open: boolean): number {
  const [progress, setProgress] = useState(0);

  useEffect(() => {
    if (!audio || !open) return;
    const update = () => {
      const d = audio.duration;
      setProgress(Number.isFinite(d) && d > 0 ? Math.min(1, audio.currentTime / d) : 0);
    };
    update();
    for (const ev of ['timeupdate', 'durationchange', 'seeked', 'emptied']) {
      audio.addEventListener(ev, update);
    }
    return () => {
      for (const ev of ['timeupdate', 'durationchange', 'seeked', 'emptied']) {
        audio.removeEventListener(ev, update);
      }
    };
  }, [audio, open]);

  return progress;
}
