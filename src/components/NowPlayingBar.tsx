export interface NowPlayingBarProps {
  /** e.g. `london rap — Yung Fume "Secrets"`. Null hides the bar entirely. */
  label: string | null;
  onStop(): void;
}

/**
 * Fixed transport bar. Stays mounted so it can animate in/out, but is fully
 * hidden (and removed from the a11y tree + pointer events) when nothing plays.
 */
export default function NowPlayingBar({ label, onStop }: NowPlayingBarProps) {
  const open = Boolean(label);

  return (
    <div
      aria-hidden={!open}
      className={`fixed inset-x-0 bottom-0 z-50 transition duration-200 ${
        open ? 'translate-y-0 opacity-100' : 'pointer-events-none translate-y-full opacity-0'
      }`}
    >
      <div className="border-t border-slate-800 bg-slate-900/95 backdrop-blur-md">
        <div className="mx-auto flex max-w-6xl items-center gap-4 px-4 py-3 sm:px-6">
          <span className="flex items-end gap-[3px]" aria-hidden="true">
            <i className="h-3 w-[3px] animate-pulse rounded-full bg-emerald-400 [animation-delay:0ms]" />
            <i className="h-5 w-[3px] animate-pulse rounded-full bg-emerald-400 [animation-delay:150ms]" />
            <i className="h-2 w-[3px] animate-pulse rounded-full bg-emerald-400 [animation-delay:300ms]" />
          </span>

          <div className="min-w-0 flex-1">
            <p className="text-[10px] font-semibold tracking-[0.2em] text-slate-500 uppercase">
              Now playing
            </p>
            <p className="truncate text-sm font-medium text-slate-100" aria-live="polite">
              {label}
            </p>
          </div>

          <button
            type="button"
            onClick={onStop}
            tabIndex={open ? 0 : -1}
            className="shrink-0 cursor-pointer rounded-full border border-slate-700 px-4 py-1.5 text-sm font-medium text-slate-300 transition duration-200 hover:border-slate-500 hover:bg-slate-800 hover:text-slate-100"
          >
            <span aria-hidden="true">⏹</span> Stop
          </button>
        </div>
      </div>
    </div>
  );
}
