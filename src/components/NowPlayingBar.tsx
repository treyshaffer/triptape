import { useCallback, useEffect, useRef, useState } from 'react';
import { focusRing } from './styles';

/** One entry in the queue view. */
export interface QueueItem {
  url: string;
  /** e.g. `london rap — Yung Fume "Secrets"`. */
  label: string;
  /** e.g. `London · United Kingdom`. */
  sublabel?: string;
  /** Genre colour, for the row's dot. */
  color?: string;
}

export interface NowPlayingBarProps {
  /** e.g. `london rap — Yung Fume "Secrets"`. Null hides the bar entirely. */
  label: string | null;
  /** Clear what is playing — dismisses the bar. Not a transport control. */
  onStop(): void;
  /**
   * Everything below is optional, and the bar degrades to a label and a dismiss
   * affordance without it — the shape it had before there was a transport.
   */
  /** Second line: where the sound is from, e.g. `London · United Kingdom`. */
  sublabel?: string | null;
  /** Genre color; fills the play button and the elapsed track. */
  color?: string;
  /**
   * The element actually playing. Given it, the bar shows real elapsed time,
   * scrubs, and pauses — no duplicate transport state anywhere else.
   */
  audio?: HTMLAudioElement | null;
  onPrevious?(): void;
  onNext?(): void;
  /** Disabled rather than hidden, so the transport does not change width. */
  canPrevious?: boolean;
  canNext?: boolean;
  /** The radio playlist. Given one, the bar grows a queue view. */
  queue?: QueueItem[];
  queueIndex?: number;
  onPlayQueueItem?(index: number): void;
  volume?: number;
  muted?: boolean;
  onVolumeChange?(next: number): void;
  onToggleMuted?(): void;
}

function clock(seconds: number): string {
  if (!Number.isFinite(seconds) || seconds < 0) return '0:00';
  const m = Math.floor(seconds / 60);
  const s = Math.floor(seconds % 60);
  return `${m}:${String(s).padStart(2, '0')}`;
}

/** Glyphs as paths, not text — "▶"/"❚❚" render at different weights per font. */
const icon = 'size-4 shrink-0';

function PlayGlyph({ big = false }: { big?: boolean }) {
  return (
    <svg
      viewBox="0 0 24 24"
      className={`${big ? 'size-5 translate-x-px' : icon} `}
      fill="currentColor"
      aria-hidden="true"
    >
      <path d="M8 5.5v13a1 1 0 0 0 1.54.84l10-6.5a1 1 0 0 0 0-1.68l-10-6.5A1 1 0 0 0 8 5.5Z" />
    </svg>
  );
}

function PauseGlyph() {
  return (
    <svg viewBox="0 0 24 24" className="size-5" fill="currentColor" aria-hidden="true">
      <rect x="7" y="5" width="3.5" height="14" rx="1.25" />
      <rect x="13.5" y="5" width="3.5" height="14" rx="1.25" />
    </svg>
  );
}

/** `flip` mirrors the same path for "previous". */
function SkipGlyph({ flip = false }: { flip?: boolean }) {
  return (
    <svg
      viewBox="0 0 24 24"
      className={`${icon} ${flip ? '-scale-x-100' : ''}`}
      fill="currentColor"
      aria-hidden="true"
    >
      <path d="M5 6.2v11.6a1 1 0 0 0 1.54.84L14 13.9v3.9a1 1 0 0 0 1.54.84l8.2-5.8a1 1 0 0 0 0-1.68l-8.2-5.8A1 1 0 0 0 14 6.2v3.9L6.54 5.36A1 1 0 0 0 5 6.2Z" />
    </svg>
  );
}

function VolumeGlyph({ level }: { level: number }) {
  return (
    <svg viewBox="0 0 24 24" className={icon} fill="currentColor" aria-hidden="true">
      <path d="M4 9.5h3.2L12 5.6a.8.8 0 0 1 1.3.63v11.54a.8.8 0 0 1-1.3.62L7.2 14.5H4a.8.8 0 0 1-.8-.8v-3.4a.8.8 0 0 1 .8-.8Z" />
      {level === 0 ? (
        <path
          d="m16.5 9.5 4 5m0-5-4 5"
          stroke="currentColor"
          strokeWidth="1.6"
          strokeLinecap="round"
          fill="none"
        />
      ) : (
        <>
          <path
            d="M16.4 9.4a3.6 3.6 0 0 1 0 5.2"
            stroke="currentColor"
            strokeWidth="1.6"
            strokeLinecap="round"
            fill="none"
          />
          {level > 0.5 && (
            <path
              d="M18.8 7.2a7 7 0 0 1 0 9.6"
              stroke="currentColor"
              strokeWidth="1.6"
              strokeLinecap="round"
              fill="none"
            />
          )}
        </>
      )}
    </svg>
  );
}

function QueueGlyph() {
  return (
    <svg viewBox="0 0 24 24" className={icon} fill="currentColor" aria-hidden="true">
      <rect x="3" y="6" width="12" height="2" rx="1" />
      <rect x="3" y="11" width="12" height="2" rx="1" />
      <rect x="3" y="16" width="8" height="2" rx="1" />
      <path d="M17 9.5v7.2a2.6 2.6 0 1 1-1.6-2.4V8.2l5-1.2v6.9a2.6 2.6 0 1 1-1.6-2.4V8.9Z" />
    </svg>
  );
}

const ghostIcon = (enabled = true) =>
  `flex size-8 shrink-0 items-center justify-center rounded-full transition duration-200 ${focusRing} ${
    enabled
      ? 'cursor-pointer text-slate-500 hover:bg-slate-100 hover:text-slate-900'
      : 'cursor-not-allowed text-slate-200'
  }`;

/**
 * Fixed transport bar, in the shape SoundCloud settled on: previous / play /
 * next as one cluster, the seek bar and its two timecodes beside them, then
 * volume and the queue on the right. Dismissing is a hover-revealed ✕ rather
 * than a second button competing with the transport.
 *
 * Progress is read off the media element rather than mirrored into React state
 * by the caller: previews are 30 seconds, so "how much is left" is most of the
 * information here, and duplicating it is how the two get out of sync.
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
  const [time, setTime] = useState(0);
  const [duration, setDuration] = useState(0);
  const [paused, setPaused] = useState(false);
  const [queueOpen, setQueueOpen] = useState(false);
  // While the thumb is down, the input owns the value — otherwise every
  // timeupdate would yank it back under the pointer.
  const scrubbing = useRef(false);

  const toggle = useCallback(() => {
    if (!audio) return;
    if (audio.paused) void audio.play().catch(() => undefined);
    else audio.pause();
  }, [audio]);

  useEffect(() => {
    if (!audio) return;
    const sync = () => {
      if (!scrubbing.current) setTime(audio.currentTime);
      setDuration(Number.isFinite(audio.duration) ? audio.duration : 0);
      setPaused(audio.paused);
    };
    sync();
    const events = ['timeupdate', 'loadedmetadata', 'durationchange', 'play', 'pause', 'ended'];
    for (const e of events) audio.addEventListener(e, sync);
    return () => {
      for (const e of events) audio.removeEventListener(e, sync);
    };
  }, [audio, label]);

  /**
   * Hardware media keys — the play/pause key on a Mac keyboard, the buttons on
   * headphones, the macOS Now Playing widget. These do NOT arrive as keydown
   * events; the browser routes them through the Media Session API, so listening
   * for them means registering handlers rather than watching the keyboard.
   */
  useEffect(() => {
    if (!audio || !open || !('mediaSession' in navigator)) return;
    const ms = navigator.mediaSession;

    const [title, rest] = (label ?? '').split(' — ');
    ms.metadata = new MediaMetadata({
      title: rest || title,
      artist: title,
      album: sublabel ?? undefined,
    });
    ms.playbackState = paused ? 'paused' : 'playing';

    const handlers: Array<[MediaSessionAction, MediaSessionActionHandler | null]> = [
      ['play', () => void audio.play().catch(() => undefined)],
      ['pause', () => audio.pause()],
      ['stop', onStop],
      ['seekbackward', () => (audio.currentTime = Math.max(0, audio.currentTime - 5))],
      ['seekforward', () => (audio.currentTime = Math.min(audio.duration || 0, audio.currentTime + 5))],
      ['previoustrack', canPrevious ? (onPrevious ?? null) : null],
      ['nexttrack', canNext ? (onNext ?? null) : null],
    ];
    for (const [action, handler] of handlers) {
      // Not every action is supported in every browser; an unsupported one
      // throws rather than no-opping, and must not take the rest down with it.
      try {
        ms.setActionHandler(action, handler);
      } catch {
        /* unsupported action */
      }
    }

    return () => {
      for (const [action] of handlers) {
        try {
          ms.setActionHandler(action, null);
        } catch {
          /* unsupported action */
        }
      }
    };
  }, [audio, open, label, sublabel, paused, onStop, onPrevious, onNext, canPrevious, canNext]);

  // Keep the OS scrubber (Now Playing widget, lock screen) in step.
  useEffect(() => {
    if (!audio || !open || !('mediaSession' in navigator)) return;
    if (!duration || !navigator.mediaSession.setPositionState) return;
    try {
      navigator.mediaSession.setPositionState({
        duration,
        position: Math.min(time, duration),
        playbackRate: audio.playbackRate || 1,
      });
    } catch {
      /* position outside duration during a seek */
    }
  }, [audio, open, time, duration]);

  // Keyboard: space toggles, arrows seek, ⌘/ctrl+arrows skip — never while typing.
  useEffect(() => {
    if (!open || !audio) return;
    const onKey = (e: KeyboardEvent) => {
      const el = e.target as HTMLElement | null;
      if (el && (el.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(el.tagName))) return;
      if (e.key === ' ') {
        e.preventDefault();
        toggle();
      } else if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') {
        e.preventDefault();
        const forward = e.key === 'ArrowRight';
        if (e.metaKey || e.ctrlKey) {
          if (forward) {
            if (canNext) onNext?.();
          } else if (canPrevious) {
            onPrevious?.();
          }
          return;
        }
        const delta = forward ? 5 : -5;
        audio.currentTime = Math.max(0, Math.min(audio.duration || 0, audio.currentTime + delta));
      } else if (e.key === 'm' && onToggleMuted) {
        onToggleMuted();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, audio, toggle, onNext, onPrevious, canNext, canPrevious, onToggleMuted]);

  const pct = duration > 0 ? Math.min(100, (time / duration) * 100) : 0;
  const accent = color ?? '#0f172a';
  const level = muted ? 0 : volume;
  const hasQueue = Boolean(queue && queue.length > 0);
  // Derived, not an effect: the panel cannot outlive the bar it hangs off.
  const showQueue = hasQueue && queueOpen && open;

  return (
    <div
      aria-hidden={!open}
      className={`group fixed inset-x-0 bottom-0 z-50 transition duration-200 ${
        open ? 'translate-y-0 opacity-100' : 'pointer-events-none translate-y-full opacity-0'
      }`}
    >
      {showQueue && (
        <div className="mx-auto mb-2 max-w-3xl px-6">
          <div className="max-h-72 overflow-y-auto rounded-2xl border border-slate-200 bg-white/95 p-1.5 shadow-xl shadow-slate-900/5 backdrop-blur">
            <p className="px-3 py-2 text-xs text-slate-400">
              Up next · {queue!.length} stops
            </p>
            <ol>
              {queue!.map((item, i) => (
                <li key={`${item.url}-${i}`}>
                  <button
                    type="button"
                    onClick={() => onPlayQueueItem?.(i)}
                    aria-current={i === queueIndex}
                    className={`flex w-full cursor-pointer items-center gap-3 rounded-xl px-3 py-2 text-left transition duration-200 ${focusRing} ${
                      i === queueIndex ? 'bg-slate-100' : 'hover:bg-slate-50'
                    }`}
                  >
                    <span
                      aria-hidden="true"
                      className="size-2 shrink-0 rounded-full"
                      style={{ backgroundColor: item.color ?? '#94a3b8' }}
                    />
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-sm text-slate-900">{item.label}</span>
                      {item.sublabel && (
                        <span className="block truncate text-xs text-slate-400">
                          {item.sublabel}
                        </span>
                      )}
                    </span>
                    {i === queueIndex && (
                      <span className="shrink-0 text-[11px] text-slate-400">playing</span>
                    )}
                  </button>
                </li>
              ))}
            </ol>
          </div>
        </div>
      )}

      <div className="border-t border-slate-200 bg-white/90 backdrop-blur">
        {/* Full-width progress, readable at a glance even when the detailed
            scrubber below is hidden on a narrow screen. */}
        <div className="h-0.5 w-full bg-slate-100">
          <div
            className="h-full transition-[width] duration-150 ease-linear"
            style={{ width: `${pct}%`, backgroundColor: accent }}
          />
        </div>

        <div className="mx-auto flex max-w-3xl items-center gap-3 px-6 py-2.5">
          {audio ? (
            <div className="flex shrink-0 items-center gap-1">
              {onPrevious && (
                <button
                  type="button"
                  onClick={() => canPrevious && onPrevious()}
                  disabled={!canPrevious}
                  aria-label="Previous"
                  className={ghostIcon(canPrevious)}
                >
                  <SkipGlyph flip />
                </button>
              )}

              <button
                type="button"
                onClick={toggle}
                aria-label={paused ? 'Play' : 'Pause'}
                style={{ backgroundColor: accent }}
                className={`flex size-11 shrink-0 cursor-pointer items-center justify-center rounded-full text-white shadow-sm transition duration-200 hover:brightness-110 active:scale-95 ${focusRing}`}
              >
                {paused ? <PlayGlyph big /> : <PauseGlyph />}
              </button>

              {onNext && (
                <button
                  type="button"
                  onClick={() => canNext && onNext()}
                  disabled={!canNext}
                  aria-label="Next"
                  className={ghostIcon(canNext)}
                >
                  <SkipGlyph />
                </button>
              )}
            </div>
          ) : (
            <span className="flex items-end gap-[3px]" aria-hidden="true">
              <i className="h-2.5 w-[3px] animate-pulse rounded-full bg-slate-900 [animation-delay:0ms]" />
              <i className="h-4 w-[3px] animate-pulse rounded-full bg-slate-900 [animation-delay:150ms]" />
              <i className="h-2 w-[3px] animate-pulse rounded-full bg-slate-900 [animation-delay:300ms]" />
            </span>
          )}

          <div className="min-w-0 flex-1">
            <p className="truncate text-sm font-medium text-slate-900" aria-live="polite">
              {label}
            </p>
            {sublabel && <p className="truncate text-xs text-slate-400">{sublabel}</p>}
          </div>

          {audio && (
            <div className="hidden items-center gap-2.5 sm:flex">
              <span className="w-8 text-right font-mono text-[11px] tabular-nums text-slate-400">
                {clock(time)}
              </span>
              <input
                type="range"
                min={0}
                max={duration || 30}
                step={0.1}
                value={time}
                aria-label="Seek"
                onPointerDown={() => (scrubbing.current = true)}
                onPointerUp={() => (scrubbing.current = false)}
                onChange={e => {
                  const next = Number(e.target.value);
                  setTime(next);
                  // Assigning currentTime IS the seek API for a media element —
                  // the lint rule's "don't mutate props" does not apply to a
                  // DOM node whose state lives outside React.
                  audio.currentTime = next;
                }}
                style={{
                  background: `linear-gradient(to right, ${accent} ${pct}%, #e2e8f0 ${pct}%)`,
                }}
                className={`h-1 w-24 cursor-pointer appearance-none rounded-full outline-none lg:w-40 ${focusRing} [&::-webkit-slider-thumb]:size-3 [&::-webkit-slider-thumb]:appearance-none [&::-webkit-slider-thumb]:rounded-full [&::-webkit-slider-thumb]:bg-slate-900 [&::-webkit-slider-thumb]:opacity-0 [&::-webkit-slider-thumb]:transition-opacity group-hover:[&::-webkit-slider-thumb]:opacity-100 [&::-moz-range-thumb]:size-3 [&::-moz-range-thumb]:appearance-none [&::-moz-range-thumb]:rounded-full [&::-moz-range-thumb]:border-0 [&::-moz-range-thumb]:bg-slate-900`}
              />
              <span className="w-8 font-mono text-[11px] tabular-nums text-slate-400">
                {clock(duration)}
              </span>
            </div>
          )}

          {onVolumeChange && (
            // The slider only unfurls on hover/focus, so at rest the bar shows
            // one icon rather than a second full-width track competing with seek.
            <div className="group/vol hidden shrink-0 items-center md:flex">
              <button
                type="button"
                onClick={onToggleMuted}
                aria-label={muted ? 'Unmute' : 'Mute'}
                className={ghostIcon()}
              >
                <VolumeGlyph level={level} />
              </button>
              <input
                type="range"
                min={0}
                max={1}
                step={0.01}
                value={level}
                aria-label="Volume"
                onChange={e => onVolumeChange(Number(e.target.value))}
                style={{
                  background: `linear-gradient(to right, #475569 ${level * 100}%, #e2e8f0 ${level * 100}%)`,
                }}
                className={`h-1 w-0 cursor-pointer appearance-none rounded-full opacity-0 outline-none transition-[width,opacity] duration-200 group-hover/vol:w-20 group-hover/vol:opacity-100 focus-visible:w-20 focus-visible:opacity-100 ${focusRing} [&::-webkit-slider-thumb]:size-3 [&::-webkit-slider-thumb]:appearance-none [&::-webkit-slider-thumb]:rounded-full [&::-webkit-slider-thumb]:bg-slate-900 [&::-moz-range-thumb]:size-3 [&::-moz-range-thumb]:appearance-none [&::-moz-range-thumb]:rounded-full [&::-moz-range-thumb]:border-0 [&::-moz-range-thumb]:bg-slate-900`}
              />
            </div>
          )}

          {hasQueue && (
            <button
              type="button"
              onClick={() => setQueueOpen(o => !o)}
              aria-label="Queue"
              aria-expanded={showQueue}
              className={`${ghostIcon()} ${showQueue ? 'bg-slate-100 text-slate-900' : ''}`}
            >
              <QueueGlyph />
            </button>
          )}

          {/* Dismiss, not a transport control — it stays out of the way until
              you go looking for it, so the play button is the only affordance
              competing for attention. */}
          <button
            type="button"
            onClick={onStop}
            aria-label="Clear now playing"
            className={`flex size-8 shrink-0 cursor-pointer items-center justify-center rounded-full text-slate-300 opacity-0 transition duration-200 group-hover:opacity-100 hover:bg-slate-100 hover:text-slate-900 focus-visible:opacity-100 ${focusRing}`}
          >
            <span aria-hidden="true">✕</span>
          </button>
        </div>
      </div>
    </div>
  );
}
