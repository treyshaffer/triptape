import { useSyncExternalStore } from 'react';

/**
 * Singleton preview player: at most one 30s preview plays at any time.
 * Playing a new url stops the previous one; playing the current url toggles it off.
 *
 * The radio is modelled as a playlist plus a cursor rather than a queue that
 * shrinks as it drains. A shrinking queue can only answer "what is next" — it
 * has already forgotten what came before, so there is nothing to skip back to
 * and nothing to show in a queue view. Keeping the whole list and moving an
 * index costs the same and answers all three.
 */
type Listener = () => void;

export interface PlayerState {
  /** The preview currently playing, or null. */
  url: string | null;
  /** The radio playlist, in order. Empty when nothing was queued. */
  playlist: string[];
  /** Cursor into `playlist`, or -1 when not playing from one. */
  index: number;
  /** 0..1. Lives on the element, so it carries across tracks for free. */
  volume: number;
  muted: boolean;
}

let el: HTMLAudioElement | null = null;
let currentUrl: string | null = null;
let playlist: string[] = [];
let index = -1;
// Held here as well as on the element: the element is created lazily, so the
// volume has to survive until there is something to apply it to.
let volume = 1;
let muted = false;
const listeners = new Set<Listener>();

/**
 * Rebuilt only when something changes, never per call — useSyncExternalStore
 * compares snapshots by identity and would loop forever on a fresh object.
 */
let snapshot: PlayerState = { url: null, playlist: [], index: -1, volume: 1, muted: false };

function emit() {
  snapshot = { url: currentUrl, playlist, index, volume, muted };
  for (const l of listeners) l();
}

function ensureEl(): HTMLAudioElement {
  if (!el) {
    el = new Audio();
    el.volume = volume;
    el.muted = muted;
    el.addEventListener('ended', () => {
      // Trip-radio: fall through to the next stop, if any.
      currentUrl = null;
      if (!go(index + 1)) {
        playlist = [];
        index = -1;
        emit();
      }
    });
  }
  return el;
}

/**
 * Which load is current. Assigning `src` aborts any play() still pending on the
 * element, and that abort rejects — so a skip would otherwise arrive as a
 * failure for the track we just left and clear the transport we just set up.
 */
let playToken = 0;

/** Start a url without touching the playlist — the shared half of every move. */
function playUrl(url: string) {
  const a = ensureEl();
  const token = ++playToken;
  a.src = url;
  currentUrl = url;
  emit();
  a.play().catch((err: unknown) => {
    // Superseded by a newer load: that load owns the state now, not this one.
    if (token !== playToken) return;
    // AbortError is the same story even when nothing newer has started yet —
    // it says "the load was interrupted", never "this url is unplayable".
    if (err instanceof Error && err.name === 'AbortError') return;
    // Autoplay policy or a dead url — clear rather than show a stuck ▶.
    currentUrl = null;
    emit();
  });
}

/** Step the cursor. Returns false when there is nowhere to go. */
function go(to: number): boolean {
  if (to < 0 || to >= playlist.length) return false;
  index = to;
  playUrl(playlist[to]);
  return true;
}

export const player = {
  /** Play a list of urls back-to-back (used for "play the whole trip"). */
  playAll(urls: Array<string | null>) {
    const list = urls.filter((u): u is string => !!u);
    if (list.length === 0) return;
    playlist = list;
    index = 0;
    // playUrl rather than toggle: re-issuing the url that is already playing
    // has to restart it, not toggle it off.
    playUrl(list[0]);
  },
  toggle(url: string | null) {
    // A manual pick always cancels a running radio.
    playlist = [];
    index = -1;
    if (!url || url === currentUrl) return player.stop();
    playUrl(url);
  },
  /**
   * Next stop in the radio. Unlike the `ended` path this keeps the playlist
   * when it runs off the end, so the queue view does not empty under you.
   */
  next() {
    return go(index + 1);
  },
  /**
   * Previous stop — or the start of this one. Restarting when you are more than
   * a moment in is the convention every player uses; with 30s previews the
   * threshold has to be short or "previous" would never actually go back.
   */
  previous() {
    if ((el?.currentTime ?? 0) > 3 && currentUrl && el) {
      el.currentTime = 0;
      void el.play().catch(() => undefined);
      emit();
      return true;
    }
    return go(index - 1);
  },
  /** Jump straight to a position in the playlist (a queue-view click). */
  playAt(to: number) {
    return go(to);
  },
  setVolume(next: number) {
    volume = Math.max(0, Math.min(1, next));
    // Raising the slider off zero is an unmute — nobody expects to do both.
    if (volume > 0) muted = false;
    if (el) {
      el.volume = volume;
      el.muted = muted;
    }
    emit();
  },
  toggleMuted() {
    muted = !muted;
    if (el) el.muted = muted;
    emit();
  },
  stop() {
    playlist = [];
    index = -1;
    el?.pause();
    currentUrl = null;
    emit();
  },
  get current() {
    return currentUrl;
  },
  /** Whole state at once, for the transport and the queue view. */
  get state(): PlayerState {
    return snapshot;
  },
  /** True when there is a stop after this one. */
  get hasNext() {
    return index >= 0 && index + 1 < playlist.length;
  },
  /**
   * The underlying media element, or null before anything has played.
   * Exposed so the transport UI can show real progress and seek/pause without
   * this module having to grow a second copy of that state.
   */
  get element() {
    return el;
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

/** React binding for the whole transport: url, playlist, cursor and volume. */
const EMPTY: PlayerState = { url: null, playlist: [], index: -1, volume: 1, muted: false };
export function usePlayerState(): PlayerState {
  return useSyncExternalStore(
    player.subscribe,
    () => player.state,
    () => EMPTY,
  );
}
