import { useSyncExternalStore } from 'react';

/**
 * Singleton preview player: at most one 30s preview plays at any time.
 * Playing a new url stops the previous one; playing the current url toggles it off.
 */
type Listener = () => void;

let el: HTMLAudioElement | null = null;
let currentUrl: string | null = null;
const listeners = new Set<Listener>();

function emit() {
  for (const l of listeners) l();
}

function ensureEl(): HTMLAudioElement {
  if (!el) {
    el = new Audio();
    el.addEventListener('ended', () => {
      currentUrl = null;
      emit();
    });
  }
  return el;
}

export const player = {
  toggle(url: string | null) {
    if (!url || url === currentUrl) return player.stop();
    const a = ensureEl();
    a.src = url;
    a.play().catch(() => {
      // Autoplay policy or dead url — clear state rather than showing a stuck ▶
      currentUrl = null;
      emit();
    });
    currentUrl = url;
    emit();
  },
  stop() {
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
