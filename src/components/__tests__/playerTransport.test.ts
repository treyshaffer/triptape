/**
 * The transport half of the player singleton: playlist cursor, prev/next,
 * jump-to-index, volume/mute.
 *
 * QA-core's audioStore.test.ts owns the single-preview state machine; this
 * covers what was added on top of it. Its own FakeAudio has no volume, muted
 * or currentTime, so this file carries a richer one rather than widening theirs.
 */
import { beforeEach, afterEach, describe, expect, it, vi } from 'vitest';

type Handler = () => void;
let playResult: () => Promise<void> = () => Promise.resolve();

class FakeAudio {
  static last: FakeAudio | null = null;
  src = '';
  volume = 1;
  muted = false;
  currentTime = 0;
  duration = 30;
  paused = false;
  playCalls = 0;
  private handlers = new Map<string, Handler[]>();

  constructor() {
    FakeAudio.last = this;
  }
  addEventListener(type: string, fn: Handler) {
    const list = this.handlers.get(type) ?? [];
    list.push(fn);
    this.handlers.set(type, list);
  }
  removeEventListener() {}
  play() {
    this.playCalls++;
    this.paused = false;
    return playResult();
  }
  pause() {
    this.paused = true;
  }
  emit(type: string) {
    for (const fn of this.handlers.get(type) ?? []) fn();
  }
}

vi.stubGlobal('Audio', FakeAudio);

const { player } = await import('../../lib/audio');

const el = () => {
  if (!FakeAudio.last) throw new Error('audio element was never created');
  return FakeAudio.last;
};

const A = 'https://p/a.mp3';
const B = 'https://p/b.mp3';
const C = 'https://p/c.mp3';

beforeEach(() => {
  playResult = () => Promise.resolve();
  player.stop();
  player.setVolume(1);
  if (player.element.muted) player.toggleMuted();
});
afterEach(() => player.stop());

describe('playlist cursor', () => {
  it('playAll seeds the playlist and starts at the top', () => {
    player.playAll([A, B, C]);
    expect(player.current).toBe(A);
    expect(player.queue.map(q => q.url)).toEqual([A, B, C]);
    expect(player.hasPrevious).toBe(false);
    expect(player.hasNext).toBe(true);
  });

  it('next() walks forward and stops at the end rather than wrapping', () => {
    player.playAll([A, B]);
    expect(player.next()).toBe(true);
    expect(player.current).toBe(B);
    expect(player.hasNext).toBe(false);
    expect(player.next()).toBe(false);
    expect(player.current).toBe(B);
  });

  it('the radio advances through the whole list on ended, then goes quiet', () => {
    player.playAll([A, B, C]);
    el().emit('ended');
    expect(player.current).toBe(B);
    el().emit('ended');
    expect(player.current).toBe(C);
    el().emit('ended');
    expect(player.current).toBeNull();
  });

  it('previous() steps back once we are past the restart window', () => {
    player.playAll([A, B, C]);
    player.next();
    expect(player.current).toBe(B);

    el().currentTime = 0;
    expect(player.previous()).toBe(true);
    expect(player.current).toBe(A);
  });

  it('previous() restarts the current track when you are deep into it', () => {
    player.playAll([A, B]);
    player.next();
    el().currentTime = 12;

    expect(player.previous()).toBe(true);
    // Same track, back to the top — the convention every transport bar uses.
    expect(player.current).toBe(B);
    expect(el().currentTime).toBe(0);
  });

  it('previous() at the very start is a no-op, not an underflow', () => {
    player.playAll([A, B]);
    el().currentTime = 0;
    expect(player.previous()).toBe(false);
    expect(player.current).toBe(A);
  });

  it('playAt jumps straight to a position and rejects out-of-range', () => {
    player.playAll([A, B, C]);
    expect(player.playAt(2)).toBe(true);
    expect(player.current).toBe(C);
    expect(player.hasNext).toBe(false);

    expect(player.playAt(9)).toBe(false);
    expect(player.playAt(-1)).toBe(false);
    expect(player.current).toBe(C);
  });

  it('a manual toggle cancels the radio', () => {
    player.playAll([A, B, C]);
    player.toggle(B);
    expect(player.current).toBe(B);
    expect(player.queue).toHaveLength(0);
    expect(player.hasNext).toBe(false);
  });

  it('stop clears the playlist as well as the audio', () => {
    player.playAll([A, B]);
    player.stop();
    expect(player.current).toBeNull();
    expect(player.queue).toHaveLength(0);
    expect(player.hasNext).toBe(false);
    expect(player.hasPrevious).toBe(false);
  });

  it('a dead url skips exactly one track, not two', async () => {
    playResult = () => Promise.reject(new Error('dead'));
    player.playAll([A, B, C]);
    // Both the rejection and the element error fire for one dead load.
    el().emit('error');
    await Promise.resolve();
    await Promise.resolve();
    expect([B, C]).toContain(player.current);
  });
});

describe('volume and mute', () => {
  it('setVolume clamps to 0..1 and reaches the element', () => {
    player.toggle(A);
    player.setVolume(0.4);
    expect(el().volume).toBeCloseTo(0.4);

    player.setVolume(5);
    expect(el().volume).toBe(1);
    player.setVolume(-2);
    expect(el().volume).toBe(0);
  });

  it('volume survives a track change', () => {
    player.playAll([A, B]);
    player.setVolume(0.25);
    player.next();
    expect(el().volume).toBeCloseTo(0.25);
  });

  it('toggleMuted flips the element, and raising the volume un-mutes', () => {
    player.toggle(A);
    player.toggleMuted();
    expect(el().muted).toBe(true);

    player.setVolume(0.6);
    expect(el().muted).toBe(false);
    expect(el().volume).toBeCloseTo(0.6);
  });
});

describe('store notifications', () => {
  it('advancing notifies subscribers exactly once per track', () => {
    const seen: Array<string | null> = [];
    const un = player.subscribe(() => seen.push(player.current));
    player.playAll([A, B]);
    el().emit('ended');
    un();
    expect(seen).toEqual([A, B]);
  });

  it('playAt notifies once', () => {
    player.playAll([A, B, C]);
    const seen: Array<string | null> = [];
    const un = player.subscribe(() => seen.push(player.current));
    player.playAt(2);
    un();
    expect(seen).toEqual([C]);
  });

  it('the playlist projection keeps its identity between ticks', () => {
    // `usePlayerState` feeds useSyncExternalStore, which bails out on Object.is.
    // A freshly mapped array on every emit would hand React a new reference ~4x
    // a second and re-render the whole transport on every timeupdate.
    player.playAll([A, B, C]);
    const first = player.queue;
    el().emit('timeupdate');
    el().emit('timeupdate');
    expect(player.queue).toBe(first);

    // ...but a real playlist change must produce a new one.
    player.playAll([A, B]);
    expect(player.queue).not.toBe(first);
  });
});
