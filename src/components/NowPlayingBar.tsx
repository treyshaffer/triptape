export interface NowPlayingBarProps {
  /** e.g. `london rap — Yung Fume "Secrets"`. Null hides the bar entirely. */
  label: string | null;
  onStop(): void;
}

/**
 * Fixed transport bar. Stays mounted so it can animate in and out, but is fully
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
      <div className="border-t border-slate-200 bg-white/90 backdrop-blur">
        <div className="mx-auto flex max-w-3xl items-center gap-4 px-6 py-3">
          <span className="flex items-end gap-[3px]" aria-hidden="true">
            <i className="h-2.5 w-[3px] animate-pulse rounded-full bg-slate-900 [animation-delay:0ms]" />
            <i className="h-4 w-[3px] animate-pulse rounded-full bg-slate-900 [animation-delay:150ms]" />
            <i className="h-2 w-[3px] animate-pulse rounded-full bg-slate-900 [animation-delay:300ms]" />
          </span>

          <p className="min-w-0 flex-1 truncate text-sm text-slate-600" aria-live="polite">
            {label}
          </p>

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
