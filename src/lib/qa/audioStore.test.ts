import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

/**
 * QA-CORE: `player` is a module singleton, so it is exercised as a state
 * machine with a stubbed Audio element — no browser, no real playback.
 */

type Handler = () => void;
let playResult: () => Promise<void> = () => Promise.resolve();

class FakeAudio {
  static last: FakeAudio | null = null;
  src = '';
  playCalls = 0;
  pauseCalls = 0;
  private handlers = new Map<string, Handler[]>();

  constructor() {
    FakeAudio.last = this;
  }
  addEventListener(type: string, fn: Handler) {
    const list = this.handlers.get(type) ?? [];
    list.push(fn);
    this.handlers.set(type, list);
  }
  play() {
    this.playCalls++;
    return playResult();
  }
  pause() {
    this.pauseCalls++;
  }
  /** Drive the element's own events, e.g. a preview reaching its end. */
  emit(type: string) {
    for (const fn of this.handlers.get(type) ?? []) fn();
  }
}

vi.stubGlobal('Audio', FakeAudio);

const { player } = await import('../audio');

/** The singleton lazily creates its element on first play. */
function el(): FakeAudio {
  const e = FakeAudio.last;
  if (!e) throw new Error('audio element was never created');
  return e;
}

beforeEach(() => {
  playResult = () => Promise.resolve();
  player.stop();
});
afterEach(() => {
  player.stop();
});

describe('player — single-preview transitions', () => {
  it('starts silent', () => {
    expect(player.current).toBeNull();
  });

  it('plays a url and reports it as current', () => {
    player.toggle('https://p/a.mp3');
    expect(player.current).toBe('https://p/a.mp3');
    expect(el().src).toBe('https://p/a.mp3');
    expect(el().playCalls).toBeGreaterThan(0);
  });

  it('toggles the current url back off', () => {
    player.toggle('https://p/a.mp3');
    const pauses = el().pauseCalls;
    player.toggle('https://p/a.mp3');
    expect(player.current).toBeNull();
    expect(el().pauseCalls).toBe(pauses + 1);
  });

  it('switches to a new url without leaving the old one playing', () => {
    player.toggle('https://p/a.mp3');
    player.toggle('https://p/b.mp3');
    expect(player.current).toBe('https://p/b.mp3');
    expect(el().src).toBe('https://p/b.mp3');
  });

  it('treats toggle(null) as stop', () => {
    player.toggle('https://p/a.mp3');
    player.toggle(null);
    expect(player.current).toBeNull();
  });

  it('stop() is idempotent', () => {
    player.toggle('https://p/a.mp3');
    player.stop();
    player.stop();
    expect(player.current).toBeNull();
  });

  it('clears the current url when playback is rejected', async () => {
    playResult = () => Promise.reject(new Error('autoplay blocked'));
    player.toggle('https://p/dead.mp3');
    await Promise.resolve();
    await Promise.resolve();
    expect(player.current).toBeNull();
  });
});

describe('player — subscribers', () => {
  it('notifies on every state change and stops after unsubscribe', () => {
    const seen: Array<string | null> = [];
    const unsubscribe = player.subscribe(() => seen.push(player.current));
    player.toggle('https://p/a.mp3');
    player.toggle('https://p/b.mp3');
    player.stop();
    expect(seen).toEqual(['https://p/a.mp3', 'https://p/b.mp3', null]);
    unsubscribe();
    player.toggle('https://p/c.mp3');
    expect(seen).toHaveLength(3);
  });

  it('supports several independent subscribers', () => {
    const a: number[] = [];
    const b: number[] = [];
    const ua = player.subscribe(() => a.push(1));
    const ub = player.subscribe(() => b.push(1));
    player.toggle('https://p/a.mp3');
    expect(a).toHaveLength(1);
    expect(b).toHaveLength(1);
    ua();
    player.stop();
    expect(a).toHaveLength(1);
    expect(b).toHaveLength(2);
    ub();
  });
});

describe('player — trip radio queue', () => {
  it('plays the whole trip back to back, then goes silent', () => {
    player.playAll(['https://p/1.mp3', 'https://p/2.mp3', 'https://p/3.mp3']);
    expect(player.current).toBe('https://p/1.mp3');
    el().emit('ended');
    expect(player.current).toBe('https://p/2.mp3');
    el().emit('ended');
    expect(player.current).toBe('https://p/3.mp3');
    el().emit('ended');
    expect(player.current).toBeNull();
  });

  it('skips stops that have no preview url', () => {
    player.playAll([null, 'https://p/1.mp3', null, 'https://p/2.mp3']);
    expect(player.current).toBe('https://p/1.mp3');
    el().emit('ended');
    expect(player.current).toBe('https://p/2.mp3');
  });

  it('is a no-op when nothing in the trip is playable', () => {
    player.playAll([null, null]);
    expect(player.current).toBeNull();
    player.playAll([]);
    expect(player.current).toBeNull();
  });

  it('restarts rather than toggling off when the first url is already playing', () => {
    player.toggle('https://p/1.mp3');
    player.playAll(['https://p/1.mp3', 'https://p/2.mp3']);
    expect(player.current).toBe('https://p/1.mp3');
    el().emit('ended');
    expect(player.current).toBe('https://p/2.mp3');
  });

  it('cancels the queue when the user picks a stop by hand', () => {
    player.playAll(['https://p/1.mp3', 'https://p/2.mp3']);
    player.toggle('https://p/9.mp3');
    expect(player.current).toBe('https://p/9.mp3');
    el().emit('ended');
    expect(player.current).toBeNull();
  });

  it('cancels the queue on stop', () => {
    player.playAll(['https://p/1.mp3', 'https://p/2.mp3']);
    player.stop();
    el().emit('ended');
    expect(player.current).toBeNull();
  });

  it('notifies subscribers as the radio advances', () => {
    const seen: Array<string | null> = [];
    const unsubscribe = player.subscribe(() => seen.push(player.current));
    player.playAll(['https://p/1.mp3', 'https://p/2.mp3']);
    el().emit('ended');
    unsubscribe();
    expect(seen).toEqual(['https://p/1.mp3', 'https://p/2.mp3']);
  });
});
