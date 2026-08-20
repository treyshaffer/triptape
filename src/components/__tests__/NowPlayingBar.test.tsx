// @vitest-environment jsdom
import { afterEach, describe, test, expect, vi } from 'vitest';
import { cleanup, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import NowPlayingBar from '../NowPlayingBar';

afterEach(cleanup);

describe('NowPlayingBar', () => {
  test('shows the label and stays in the a11y tree while something plays', () => {
    const { container } = render(
      <NowPlayingBar label={'r&b francais — KeBlack "LAISSE MOI"'} onStop={() => {}} />,
    );
    const bar = container.firstElementChild!;
    expect(bar.getAttribute('aria-hidden')).toBe('false');
    expect(bar.className).not.toContain('pointer-events-none');
    expect(screen.getByText('r&b francais — KeBlack "LAISSE MOI"')).toBeTruthy();
    expect(screen.getByRole('button', { name: /Stop/ }).tabIndex).toBe(0);
  });

  test('hides itself when nothing is playing', () => {
    const { container } = render(<NowPlayingBar label={null} onStop={() => {}} />);
    const bar = container.firstElementChild!;
    expect(bar.getAttribute('aria-hidden')).toBe('true');
    expect(bar.className).toContain('pointer-events-none');
    expect(bar.className).toContain('opacity-0');
    // Content stays mounted so the bar can animate in/out — but it must be out of
    // the a11y tree AND out of the tab order while it is invisible.
    expect(screen.getByText('Now playing').closest('[aria-hidden="true"]')).toBe(bar);
    // tabIndex -1, or a keyboard user tabs onto an invisible "Stop" button that
    // sits inside aria-hidden="true".
    expect(bar.querySelector('button')!.tabIndex).toBe(-1);
  });

  test('Stop fires onStop', async () => {
    const user = userEvent.setup();
    const onStop = vi.fn();
    render(<NowPlayingBar label="berlin techno" onStop={onStop} />);
    await user.click(screen.getByRole('button', { name: /Stop/ }));
    expect(onStop).toHaveBeenCalledTimes(1);
  });

  test('a very long label does not break the bar', () => {
    const long = 'a'.repeat(400);
    render(<NowPlayingBar label={long} onStop={() => {}} />);
    const text = screen.getByText(long);
    expect(text.className).toContain('truncate');
  });
});
