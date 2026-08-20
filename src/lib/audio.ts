import { useSyncExternalStore } from 'react';

/**
 * Singleton preview player: at most one 30s preview plays at any time, app-wide.
 * Playing a new url stops the previous one; playing the current url toggles it off.
 * The bottom transport bar renders from this store — components never touch
 * <audio> directly, they just call the callbacks App wires to `player`.
 */
type Listener = () => void;

export interface NowPlayingMeta {
  title: string;
  subtitle?: string;
  cover?: string | null;
  /** Accent (usually the genre's everynoise color). */
  color?: string;
}

export interface PlayerState {
  url: string | null;
  meta: NowPlayingMeta | null;
  paused: boolean;
  /** Seconds into the current preview / its duration (0 until known). */
  time: number;
  duration: number;
}

let el: HTMLAudioElement | null = null;
let currentUrl: string | null = null;
/** Bumped on every load/stop; failure handlers only advance if their token is current. */
let loadToken = 0;
let currentMeta: NowPlayingMeta | null = null;
let queue: Array<{ url: string; meta?: NowPlayingMeta }> = [];
let resolver: ((url: string) => NowPlayingMeta | null) | null = null;
let snapshot: PlayerState = { url: null, meta: null, paused: false, time: 0, duration: 0 };
const listeners = new Set<Listener>();

function emit() {
  snapshot = {
    url: currentUrl,
    meta: currentMeta,
    paused: el?.paused ?? false,
    time: el?.currentTime ?? 0,
    duration: Number.isFinite(el?.duration) ? el!.duration : 0,
  };
  for (const l of listeners) l();
}

/**
 * Trip-radio: fall through to the next queued preview, if any.
 * toggle() clears the queue (manual actions cancel radio), so stash
 * the remainder and restore it after advancing.
 */
function advance() {
  const rest = [...queue];
  const next = rest.shift() ?? null;
  currentUrl = null;
  if (next) {
    player.toggle(next.url, next.meta);
    queue = rest;
  } else {
    currentMeta = null;
    emit();
  }
}

/**
 * A dead url fires BOTH the element 'error' event and the play() rejection;
 * without a guard each would advance() and one rotted preview skips two
 * tracks. Both triggers carry the token of the load they belong to and only
 * the first one with a current token advances.
 */
function advanceOnce(token: number) {
  if (token !== loadToken) return;
  loadToken++;
  advance();
}

function ensureEl(): HTMLAudioElement {
  if (!el) {
    el = new Audio();
    el.addEventListener('ended', advance);
    for (const ev of ['timeupdate', 'durationchange', 'play', 'pause']) el.addEventListener(ev, emit);
  }
  return el;
}

export const player = {
  /** App installs one url -> metadata fallback so every play gets a label. */
  setResolver(fn: (url: string) => NowPlayingMeta | null) {
    resolver = fn;
  },
  /** Play a list back-to-back (trip radio). Accepts urls or {url, meta}. */
  playAll(items: Array<string | { url: string; meta?: NowPlayingMeta } | null>) {
    const entries = items
      .map(i => (typeof i === 'string' ? { url: i } : i))
      .filter((i): i is { url: string; meta?: NowPlayingMeta } => !!i?.url);
    const [first, ...rest] = entries;
    if (!first) return;
    if (first.url === currentUrl) currentUrl = null; // force restart rather than toggle-off
    player.toggle(first.url, first.meta);
    queue = rest; // set AFTER toggle (toggle clears any previous queue)
  },
  toggle(url: string | null, meta?: NowPlayingMeta) {
    queue = []; // manual action always cancels a running queue
    if (!url || url === currentUrl) return player.stop();
    const a = ensureEl();
    const token = ++loadToken;
    a.src = url;
    // Per-load handler (reassigned each load) so a stale error for a previous
    // src can never advance past the track that replaced it.
    a.onerror = () => advanceOnce(token);
    a.play().catch(() => {
      // Autoplay policy or dead url — never show a stuck ▶; if a trip is
      // running, skip the bad preview rather than ending the radio there.
      advanceOnce(token);
    });
    currentUrl = url;
    currentMeta = meta ?? resolver?.(url) ?? null;
    emit();
  },
  /** Pause/resume the current preview without losing the queue. */
  pauseResume() {
    if (!el || !currentUrl) return;
    el.paused ? el.play().catch(() => {}) : el.pause();
  },
  stop() {
    loadToken++; // stale failure handlers must not advance after a stop
    queue = [];
    el?.pause();
    currentUrl = null;
    currentMeta = null;
    emit();
  },
  get current() {
    return currentUrl;
  },
  subscribe(fn: Listener) {
    listeners.add(fn);
    return () => listeners.delete(fn);
  },
};

/** React binding: re-renders when the playing url changes. */
export function useNowPlaying(): string | null {
  return useSyncExternalStore(player.subscribe, () => player.current, () => null);
}

/** Full transport state for the bottom bar (updates ~4x/s while playing). */
export function usePlayerState(): PlayerState {
  return useSyncExternalStore(player.subscribe, () => snapshot, () => snapshot);
}
