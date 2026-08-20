// @vitest-environment jsdom
/**
 * The transport bar's new controls (prev / next / queue / volume).
 *
 * Every one of these props is optional, so the first thing worth pinning is
 * that a caller with nothing but a label still gets a working bar — that is
 * what keeps DevGallery and the older surfaces from breaking.
 */
import { afterEach, describe, test, expect, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import NowPlayingBar from '../NowPlayingBar';
import type { QueueItem } from '../NowPlayingBar';

afterEach(cleanup);

const QUEUE: QueueItem[] = [
  { url: 'https://p/1.mp3', label: 'r&b francais', sublabel: 'Paris · France' },
  { url: 'https://p/2.mp3', label: 'dutch edm', sublabel: 'Amsterdam · Netherlands' },
  { url: 'https://p/3.mp3', label: 'berlin techno', sublabel: 'Berlin · Germany' },
];

describe('NowPlayingBar — minimal caller', () => {
  test('label + onStop alone still renders a working bar', async () => {
    const user = userEvent.setup();
    const onStop = vi.fn();
    render(<NowPlayingBar label="berlin techno" onStop={onStop} />);

    expect(screen.getByText('berlin techno')).toBeTruthy();
    // None of the optional controls may appear unasked.
    expect(screen.queryByRole('button', { name: 'Previous track' })).toBeNull();
    expect(screen.queryByRole('button', { name: 'Next track' })).toBeNull();
    expect(screen.queryByRole('slider')).toBeNull();
    expect(screen.queryByRole('button', { name: /queue/i })).toBeNull();

    await user.click(screen.getByRole('button', { name: 'Stop' }));
    expect(onStop).toHaveBeenCalledTimes(1);
  });
});

describe('NowPlayingBar — skip controls', () => {
  test('prev/next fire and respect their enabled flags', async () => {
    const user = userEvent.setup();
    const onPrevious = vi.fn();
    const onNext = vi.fn();
    render(
      <NowPlayingBar
        label="dutch edm"
        onStop={() => {}}
        onPrevious={onPrevious}
        onNext={onNext}
        canPrevious
        canNext
      />,
    );
    await user.click(screen.getByRole('button', { name: 'Previous track' }));
    await user.click(screen.getByRole('button', { name: 'Next track' }));
    expect(onPrevious).toHaveBeenCalledTimes(1);
    expect(onNext).toHaveBeenCalledTimes(1);
  });

  test('at the ends of the queue the skips are disabled', async () => {
    const user = userEvent.setup();
    const onNext = vi.fn();
    render(
      <NowPlayingBar
        label="berlin techno"
        onStop={() => {}}
        onPrevious={() => {}}
        onNext={onNext}
        canPrevious={false}
        canNext={false}
      />,
    );
    const next = screen.getByRole('button', { name: 'Next track' });
    expect(screen.getByRole('button', { name: 'Previous track' }).hasAttribute('disabled')).toBe(
      true,
    );
    expect(next.hasAttribute('disabled')).toBe(true);
    await user.click(next);
    expect(onNext).not.toHaveBeenCalled();
  });
});

describe('NowPlayingBar — queue', () => {
  test('the queue is collapsed until asked for, then lists every track', async () => {
    const user = userEvent.setup();
    render(
      <NowPlayingBar
        label="r&b francais"
        onStop={() => {}}
        queue={QUEUE}
        queueIndex={0}
        onPlayQueueItem={() => {}}
      />,
    );
    expect(screen.queryByRole('listitem')).toBeNull();

    await user.click(screen.getByRole('button', { name: 'Show queue' }));
    const rows = screen.getAllByRole('listitem');
    expect(rows).toHaveLength(3);
    for (const [i, item] of QUEUE.entries()) {
      expect(within(rows[i]).getByText(item.label)).toBeTruthy();
    }
  });

  test('the current track is marked, and clicking a row jumps to its index', async () => {
    const user = userEvent.setup();
    const onPlayQueueItem = vi.fn();
    render(
      <NowPlayingBar
        label="dutch edm"
        onStop={() => {}}
        queue={QUEUE}
        queueIndex={1}
        onPlayQueueItem={onPlayQueueItem}
      />,
    );
    await user.click(screen.getByRole('button', { name: 'Show queue' }));

    const current = screen.getAllByRole('listitem')[1];
    expect(within(current).getByRole('button').getAttribute('aria-current')).toBe('true');

    await user.click(within(screen.getAllByRole('listitem')[2]).getByRole('button'));
    expect(onPlayQueueItem).toHaveBeenCalledWith(2);
  });

  test('no queue control when the queue is empty', () => {
    render(
      <NowPlayingBar label="x" onStop={() => {}} queue={[]} queueIndex={-1} onPlayQueueItem={() => {}} />,
    );
    expect(screen.queryByRole('button', { name: /queue/i })).toBeNull();
  });

  test('the queue closes when playback stops, and does not reopen by itself', () => {
    const props = {
      onStop: () => {},
      queue: QUEUE,
      queueIndex: 0,
      onPlayQueueItem: () => {},
    };
    const { rerender } = render(<NowPlayingBar label="r&b francais" {...props} />);
    // Open it, then stop playback.
    screen.getByRole('button', { name: 'Show queue' }).click();
    rerender(<NowPlayingBar label={null} {...props} />);
    expect(screen.queryByRole('listitem')).toBeNull();
  });
});

describe('NowPlayingBar — volume', () => {
  test('the slider reports a new volume', () => {
    const onVolumeChange = vi.fn();
    render(
      <NowPlayingBar
        label="x"
        onStop={() => {}}
        volume={1}
        muted={false}
        onVolumeChange={onVolumeChange}
        onToggleMuted={() => {}}
      />,
    );
    const slider = screen.getByRole('slider', { name: 'Volume' }) as HTMLInputElement;
    expect(slider.value).toBe('1');

    // fireEvent.change goes through React's synthetic setter; assigning .value
    // and dispatching by hand does not, because React caches the last value.
    fireEvent.change(slider, { target: { value: '0.5' } });
    expect(onVolumeChange).toHaveBeenCalledWith(0.5);
  });

  test('muting is announced and shows the slider at zero without losing the volume', async () => {
    const user = userEvent.setup();
    const onToggleMuted = vi.fn();
    render(
      <NowPlayingBar
        label="x"
        onStop={() => {}}
        volume={0.8}
        muted
        onVolumeChange={() => {}}
        onToggleMuted={onToggleMuted}
      />,
    );
    const btn = screen.getByRole('button', { name: 'Unmute' });
    expect(btn.getAttribute('aria-pressed')).toBe('true');
    // Muted reads as silent, but the underlying volume prop is untouched.
    expect((screen.getByRole('slider') as HTMLInputElement).value).toBe('0');

    await user.click(btn);
    expect(onToggleMuted).toHaveBeenCalledTimes(1);
  });
});

describe('NowPlayingBar — hidden state', () => {
  test('every control leaves the tab order when nothing is playing', () => {
    const { container } = render(
      <NowPlayingBar
        label={null}
        onStop={() => {}}
        onPrevious={() => {}}
        onNext={() => {}}
        canPrevious
        canNext
        queue={QUEUE}
        queueIndex={0}
        onPlayQueueItem={() => {}}
        volume={1}
        muted={false}
        onVolumeChange={() => {}}
        onToggleMuted={() => {}}
      />,
    );
    const bar = container.firstElementChild!;
    expect(bar.getAttribute('aria-hidden')).toBe('true');
    for (const el of bar.querySelectorAll('button, input')) {
      expect((el as HTMLElement).tabIndex, `${el.outerHTML.slice(0, 60)} is focusable`).toBe(-1);
    }
  });
});
