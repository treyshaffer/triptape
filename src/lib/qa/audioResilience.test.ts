import { beforeEach, describe, expect, it, vi } from 'vitest';

/**
 * QA-CORE regression: a dead 30s preview must not strand the trip radio.
 *
 * Preview urls are real Spotify CDN links baked into the dataset, so some will
 * eventually 404. With only an `ended` listener, the first bad url ended the
 * whole "Play all" silently: nothing playing, nothing queued to fire `ended`.
 */

type Handler = () => void;
let playResult: () => Promise<void> = () => Promise.resolve();
/** Urls that fail to load, simulating a rotted CDN link. */
let dead = new Set<string>();

class FakeAudio {
  static last: FakeAudio | null = null;
  src = '';
  onerror: Handler | null = null;
  private handlers = new Map<string, Handler[]>();
  constructor() { FakeAudio.last = this; }
  addEventListener(type: string, fn: Handler) {
    this.handlers.set(type, [...(this.handlers.get(type) ?? []), fn]);
  }
  listensFor(type: string) {
    return type === 'error' ? this.onerror !== null : (this.handlers.get(type) ?? []).length > 0;
  }
  play() { return dead.has(this.src) ? Promise.reject(new Error('404')) : playResult(); }
  pause() {}
  emit(type: string) {
    if (type === 'error') this.onerror?.();
    for (const fn of this.handlers.get(type) ?? []) fn();
  }
}

vi.stubGlobal('Audio', FakeAudio);
const { player } = await import('../audio');
const el = () => FakeAudio.last!;
const flush = () => new Promise(r => setTimeout(r, 0));

beforeEach(() => {
  dead = new Set();
  playResult = () => Promise.resolve();
  player.stop();
});

describe('player — a rotted preview url', () => {
  it('listens for load errors, not just clean endings', () => {
    player.toggle('https://p/1.mp3');
    expect(el().listensFor('ended')).toBe(true);
    expect(el().listensFor('error'), 'no error listener — a dead url is silent forever').toBe(true);
  });

  it('skips a dead stop mid-trip and keeps the radio running', async () => {
    dead = new Set(['https://p/2.mp3']);
    player.playAll(['https://p/1.mp3', 'https://p/2.mp3', 'https://p/3.mp3']);
    expect(player.current).toBe('https://p/1.mp3');
    el().emit('ended');
    await flush();
    expect(player.current, 'radio stalled on the dead stop').toBe('https://p/3.mp3');
  });

  it('skips a dead first stop rather than refusing to start', async () => {
    dead = new Set(['https://p/1.mp3']);
    player.playAll(['https://p/1.mp3', 'https://p/2.mp3']);
    await flush();
    expect(player.current).toBe('https://p/2.mp3');
  });

  it('skips a run of consecutive dead stops', async () => {
    dead = new Set(['https://p/1.mp3', 'https://p/2.mp3', 'https://p/3.mp3']);
    player.playAll(['https://p/1.mp3', 'https://p/2.mp3', 'https://p/3.mp3', 'https://p/4.mp3']);
    await flush();
    expect(player.current).toBe('https://p/4.mp3');
  });

  it('goes cleanly silent when every stop is dead', async () => {
    dead = new Set(['https://p/1.mp3', 'https://p/2.mp3']);
    player.playAll(['https://p/1.mp3', 'https://p/2.mp3']);
    await flush();
    expect(player.current).toBeNull();
  });

  it('advances on a media error event as well as a rejected play()', async () => {
    player.playAll(['https://p/1.mp3', 'https://p/2.mp3']);
    expect(player.current).toBe('https://p/1.mp3');
    el().emit('error');
    await flush();
    expect(player.current).toBe('https://p/2.mp3');
  });

  it('leaves no stuck play state for a single dead preview', async () => {
    dead = new Set(['https://p/dead.mp3']);
    player.toggle('https://p/dead.mp3');
    await flush();
    expect(player.current).toBeNull();
  });

  it('still stops the radio when the user asks, dead urls or not', async () => {
    dead = new Set(['https://p/2.mp3']);
    player.playAll(['https://p/1.mp3', 'https://p/2.mp3', 'https://p/3.mp3']);
    player.stop();
    el().emit('ended');
    await flush();
    expect(player.current).toBeNull();
  });

  it('advances exactly ONE track when a dead url fires both error event and play() rejection', async () => {
    // Real browsers fire the media 'error' event AND reject play() for the
    // same failed load; unguarded, that double-advances and skips a live track.
    dead = new Set(['https://p/2.mp3']);
    player.playAll(['https://p/1.mp3', 'https://p/2.mp3', 'https://p/3.mp3', 'https://p/4.mp3']);
    el().emit('ended');       // 1 ends -> tries dead 2: play() rejection queued...
    el().emit('error');       // ...and the error event fires for the same load
    await flush();            // rejection microtask lands after
    expect(player.current, 'double-advance skipped a live track').toBe('https://p/3.mp3');
  });

  it('notifies subscribers exactly once per surviving stop', async () => {
    dead = new Set(['https://p/2.mp3']);
    const seen: Array<string | null> = [];
    const unsubscribe = player.subscribe(() => seen.push(player.current));
    player.playAll(['https://p/1.mp3', 'https://p/2.mp3', 'https://p/3.mp3']);
    el().emit('ended');
    await flush();
    unsubscribe();
    expect(seen.filter(Boolean)).toEqual(['https://p/1.mp3', 'https://p/2.mp3', 'https://p/3.mp3']);
    expect(seen[seen.length - 1]).toBe('https://p/3.mp3');
  });
});
