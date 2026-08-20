import { beforeEach, describe, expect, it, vi } from 'vitest';

/**
 * QA-CORE: the transport bar's half of the player singleton — metadata,
 * progress and pause/resume. The bar renders purely from this snapshot, so a
 * wrong value here is a wrong label or a stuck progress line on stage.
 */

type Handler = () => void;

class FakeAudio {
  static last: FakeAudio | null = null;
  src = '';
  paused = true;
  currentTime = 0;
  duration = NaN;
  onerror: Handler | null = null;
  playCalls = 0;
  private handlers = new Map<string, Handler[]>();

  constructor() { FakeAudio.last = this; }
  addEventListener(type: string, fn: Handler) {
    this.handlers.set(type, [...(this.handlers.get(type) ?? []), fn]);
  }
  play() { this.playCalls++; this.paused = false; this.emit('play'); return Promise.resolve(); }
  pause() { this.paused = true; this.emit('pause'); }
  emit(type: string) {
    if (type === 'error') { this.onerror?.(); return; }
    for (const fn of this.handlers.get(type) ?? []) fn();
  }
  /** Simulate the element reporting playback progress. */
  progress(time: number, duration = this.duration) {
    this.currentTime = time;
    if (duration !== this.duration) { this.duration = duration; this.emit('durationchange'); }
    this.emit('timeupdate');
  }
}

vi.stubGlobal('Audio', FakeAudio);
const { player } = await import('../audio.ts');
const el = () => FakeAudio.last!;

/**
 * The snapshot object itself is module-private (only reachable through
 * usePlayerState's getSnapshot, which needs a React renderer), so these tests
 * assert the observable proxies instead: what the element is doing, and that
 * the store emits when the bar would need to repaint.
 */
beforeEach(() => {
  player.setResolver(() => null);
  player.stop();
});

describe('metadata', () => {
  it('uses the meta passed with a play', () => {
    const meta = { title: 'Song', subtitle: 'Artist', cover: null, color: '#abcdef' };
    player.toggle('https://p/1.mp3', meta);
    expect(player.current).toBe('https://p/1.mp3');
  });

  it('falls back to the installed resolver when no meta is given', () => {
    const seen: string[] = [];
    player.setResolver(url => { seen.push(url); return { title: `resolved ${url}` }; });
    player.toggle('https://p/2.mp3');
    expect(seen).toEqual(['https://p/2.mp3']);
  });

  it('prefers explicit meta over the resolver', () => {
    let resolverCalls = 0;
    player.setResolver(() => { resolverCalls++; return { title: 'from resolver' }; });
    player.toggle('https://p/3.mp3', { title: 'explicit' });
    expect(resolverCalls, 'resolver should not be consulted when meta is supplied').toBe(0);
  });

  it('survives a resolver that returns null or throws nothing useful', () => {
    player.setResolver(() => null);
    expect(() => player.toggle('https://p/4.mp3')).not.toThrow();
    expect(player.current).toBe('https://p/4.mp3');
  });
});

describe('pause and resume', () => {
  it('pauses without dropping the current track', () => {
    player.toggle('https://p/1.mp3');
    expect(el().paused).toBe(false);
    player.pauseResume();
    expect(el().paused, 'pauseResume did not pause').toBe(true);
    expect(player.current, 'pausing lost the current track').toBe('https://p/1.mp3');
  });

  it('resumes the same track', () => {
    player.toggle('https://p/1.mp3');
    player.pauseResume();
    player.pauseResume();
    expect(el().paused).toBe(false);
    expect(player.current).toBe('https://p/1.mp3');
    expect(el().src, 'resume reloaded the source').toBe('https://p/1.mp3');
  });

  it('keeps the radio queue across a pause', () => {
    player.playAll(['https://p/1.mp3', 'https://p/2.mp3']);
    player.pauseResume();
    player.pauseResume();
    el().emit('ended');
    expect(player.current, 'the queue was lost across pause/resume').toBe('https://p/2.mp3');
  });

  it('is a no-op when nothing is playing', () => {
    expect(() => player.pauseResume()).not.toThrow();
    expect(player.current).toBeNull();
  });

  it('is a no-op after stop', () => {
    player.toggle('https://p/1.mp3');
    player.stop();
    const before = el().playCalls;
    player.pauseResume();
    expect(el().playCalls, 'pauseResume restarted playback after stop').toBe(before);
    expect(player.current).toBeNull();
  });
});

describe('progress reporting', () => {
  it('notifies subscribers as playback progresses', () => {
    player.toggle('https://p/1.mp3');
    let ticks = 0;
    const unsub = player.subscribe(() => ticks++);
    el().progress(1, 30);
    el().progress(2);
    el().progress(3);
    unsub();
    expect(ticks, 'the transport bar would never update its progress line').toBeGreaterThanOrEqual(3);
  });

  it('emits on play and pause so the bar can swap its button', () => {
    player.toggle('https://p/1.mp3');
    let ticks = 0;
    const unsub = player.subscribe(() => ticks++);
    player.pauseResume();
    player.pauseResume();
    unsub();
    expect(ticks).toBeGreaterThanOrEqual(2);
  });
});

describe('metadata through the radio queue', () => {
  it('accepts {url, meta} entries and plain urls alike', () => {
    player.playAll([
      { url: 'https://p/1.mp3', meta: { title: 'One' } },
      'https://p/2.mp3',
      { url: 'https://p/3.mp3', meta: { title: 'Three' } },
    ]);
    expect(player.current).toBe('https://p/1.mp3');
    el().emit('ended');
    expect(player.current).toBe('https://p/2.mp3');
    el().emit('ended');
    expect(player.current).toBe('https://p/3.mp3');
  });

  it('consults the resolver for queue entries that carry no meta', () => {
    const asked: string[] = [];
    player.setResolver(url => { asked.push(url); return { title: url }; });
    player.playAll(['https://p/1.mp3', 'https://p/2.mp3']);
    el().emit('ended');
    expect(asked, 'resolver was not used for queued tracks').toContain('https://p/2.mp3');
  });

  it('drops null and empty entries without breaking the queue', () => {
    player.playAll([null, { url: '' } as never, 'https://p/1.mp3', null, 'https://p/2.mp3']);
    expect(player.current).toBe('https://p/1.mp3');
    el().emit('ended');
    expect(player.current).toBe('https://p/2.mp3');
  });

  it('is a no-op for an all-null list', () => {
    player.playAll([null, null]);
    expect(player.current).toBeNull();
  });
});

describe('stop clears everything the bar shows', () => {
  it('drops url, meta and queue together', () => {
    player.setResolver(() => ({ title: 'x' }));
    player.playAll(['https://p/1.mp3', 'https://p/2.mp3']);
    player.stop();
    expect(player.current).toBeNull();
    el().emit('ended');
    expect(player.current, 'stop left the queue running').toBeNull();
  });
});
