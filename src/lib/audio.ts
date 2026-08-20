import { useSyncExternalStore } from 'react';

/**
 * Singleton preview player: at most one 30s preview plays at any time.
 * Playing a new url stops the previous one; playing the current url toggles it off.
 */
type Listener = () => void;

let el: HTMLAudioElement | null = null;
let currentUrl: string | null = null;
let queue: string[] = [];
const listeners = new Set<Listener>();

function emit() {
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
    player.toggle(next);
    queue = rest;
  } else emit();
}

function ensureEl(): HTMLAudioElement {
  if (!el) {
    el = new Audio();
    el.addEventListener('ended', advance);
    // A preview whose url has rotted must not strand the rest of the trip.
    el.addEventListener('error', advance);
  }
  return el;
}

export const player = {
  /** Play a list of urls back-to-back (used for "play the whole trip"). */
  playAll(urls: Array<string | null>) {
    const [first, ...rest] = urls.filter((u): u is string => !!u);
    if (!first) return;
    if (first === currentUrl) currentUrl = null; // force restart rather than toggle-off
    player.toggle(first);
    queue = rest; // set AFTER toggle (toggle clears any previous queue)
  },
  toggle(url: string | null) {
    queue = []; // manual action always cancels a running queue
    if (!url || url === currentUrl) return player.stop();
    const a = ensureEl();
    a.src = url;
    a.play().catch(() => {
      // Autoplay policy or dead url — never show a stuck ▶; if a trip is
      // running, skip the bad preview rather than ending the radio there.
      advance();
    });
    currentUrl = url;
    emit();
  },
  stop() {
    queue = [];
    el?.pause();
    currentUrl = null;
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
