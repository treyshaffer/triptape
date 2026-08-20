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
  /** Position in the current playlist, or -1 when nothing is queued. */
  index: number;
  /** The playlist urls in play order — what the queue view renders. */
  playlist: string[];
  /** 0..1. Survives track changes. */
  volume: number;
  muted: boolean;
}

let el: HTMLAudioElement | null = null;
let currentUrl: string | null = null;
/** Bumped on every load/stop; failure handlers only advance if their token is current. */
let loadToken = 0;
let currentMeta: NowPlayingMeta | null = null;
/**
 * The full playlist plus a cursor, rather than a queue we shift items off.
 *
 * A shrinking queue can only ever go forwards — it has thrown away everything
 * already played — so `previous()`, `playAt()` and a position indicator are all
 * impossible on top of it. Same forward behaviour, just non-destructive.
 */
let playlist: Array<{ url: string; meta?: NowPlayingMeta }> = [];
/**
 * Cached url projection. `usePlayerState` feeds `useSyncExternalStore`, which
 * bails out on Object.is — mapping fresh on every emit would hand React a new
 * array 4x/second and re-render the whole transport on every timeupdate.
 */
let playlistUrls: string[] = [];
let cursor = -1;
/**
 * Set while `step()` drives `toggle()`. `toggle()` normally clears the playlist
 * (a manual action cancels the radio) and emits — during an advance neither is
 * wanted: the cursor is already correct, and a second emit would notify every
 * subscriber twice per track.
 */
let advancing = false;
let volume = 1;
let muted = false;
let resolver: ((url: string) => NowPlayingMeta | null) | null = null;
let snapshot: PlayerState = {
  url: null,
  meta: null,
  paused: false,
  time: 0,
  duration: 0,
  index: -1,
  playlist: [],
  volume: 1,
  muted: false,
};
const listeners = new Set<Listener>();

function setPlaylist(items: Array<{ url: string; meta?: NowPlayingMeta }>) {
  playlist = items;
  playlistUrls = items.map(i => i.url);
}

function emit() {
  snapshot = {
    url: currentUrl,
    meta: currentMeta,
    paused: el?.paused ?? false,
    time: el?.currentTime ?? 0,
    duration: Number.isFinite(el?.duration) ? el!.duration : 0,
    index: cursor,
    playlist: playlistUrls,
    volume,
    muted,
  };
  for (const l of listeners) l();
}

/** Trip-radio: fall through to the next preview in the playlist, if any. */
function advance() {
  step(1);
}

/**
 * Move the cursor by `delta` and play what lands under it.
 *
 * `toggle()` clears the playlist (a manual action cancels the radio), so the
 * playlist and cursor are restored after it runs rather than before.
 */
function step(delta: number): boolean {
  const items = playlist;
  const next = cursor + delta;
  currentUrl = null;
  if (next < 0 || next >= items.length) {
    currentMeta = null;
    emit();
    return false;
  }
  // Cursor first, so the emit inside toggle() already carries the new position.
  const entry = items[next];
  setPlaylist(items);
  cursor = next;
  advancing = true;
  try {
    player.toggle(entry.url, entry.meta);
  } finally {
    advancing = false;
  }
  return true;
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
    const [first] = entries;
    if (!first) return;
    if (first.url === currentUrl) currentUrl = null; // force restart rather than toggle-off
    // Seed the playlist BEFORE toggling, under the same guard `step()` uses, so
    // the single emit inside toggle() already carries the seeded queue and
    // cursor. Setting it afterwards would mean a second, duplicate notification.
    setPlaylist(entries);
    cursor = 0;
    advancing = true;
    try {
      player.toggle(first.url, first.meta);
    } finally {
      advancing = false;
    }
  },
  toggle(url: string | null, meta?: NowPlayingMeta) {
    if (!advancing) {
      setPlaylist([]); // manual action always cancels a running queue
      cursor = -1;
    }
    if (!url || url === currentUrl) return player.stop();
    const a = ensureEl();
    const token = ++loadToken;
    a.src = url;
    a.volume = volume;
    a.muted = muted;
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
    if (el.paused) {
      void el.play().catch(() => {});
    } else {
      el.pause();
    }
  },
  stop() {
    loadToken++; // stale failure handlers must not advance after a stop
    setPlaylist([]);
    cursor = -1;
    el?.pause();
    currentUrl = null;
    currentMeta = null;
    emit();
  },
  get current() {
    return currentUrl;
  },
  /**
   * The singleton <audio>. Exposed so the transport bar can scrub and read
   * progress off the element that is actually playing instead of keeping a
   * second copy of the transport state. Created on demand.
   */
  get element(): HTMLAudioElement {
    return ensureEl();
  },
  get hasNext(): boolean {
    return cursor >= 0 && cursor + 1 < playlist.length;
  },
  get hasPrevious(): boolean {
    return cursor > 0;
  },
  /** Skip forward in the playlist. No-op at the end. */
  next(): boolean {
    return player.hasNext ? step(1) : false;
  },
  /**
   * Restart the current preview if we are more than a moment into it, else go
   * back a track — the convention every transport bar uses.
   */
  previous(): boolean {
    if (el && currentUrl && el.currentTime > 3) {
      el.currentTime = 0;
      emit();
      return true;
    }
    return player.hasPrevious ? step(-1) : false;
  },
  /** Jump straight to a playlist position (clicking a row in the queue). */
  playAt(i: number): boolean {
    if (i < 0 || i >= playlist.length) return false;
    return step(i - cursor);
  },
  /** 0..1, clamped. Persists across track changes. */
  setVolume(v: number) {
    volume = Math.max(0, Math.min(1, v));
    if (el) el.volume = volume;
    // Nudging the slider up from zero should un-mute rather than stay silent.
    if (volume > 0 && muted) {
      muted = false;
      if (el) el.muted = false;
    }
    emit();
  },
  toggleMuted() {
    muted = !muted;
    if (el) el.muted = muted;
    emit();
  },
  /** The playlist as the transport bar shows it. */
  get queue(): ReadonlyArray<{ url: string; meta?: NowPlayingMeta }> {
    return playlist;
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
