// @vitest-environment jsdom
import { afterEach, describe, test, expect, vi } from 'vitest';
import { cleanup, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import ComboPlaylistView from '../ComboPlaylistView';
import { city, parisAmsterdamBerlinStops, stop, withoutPreview } from './fixtures';

afterEach(cleanup);

const noop = () => {};

function renderView(props: Partial<React.ComponentProps<typeof ComboPlaylistView>> = {}) {
  const onPlay = vi.fn();
  const onRemix = vi.fn();
  const onPlayAll = vi.fn();
  const stops = props.stops ?? parisAmsterdamBerlinStops();
  render(
    <ComboPlaylistView
      stops={stops}
      seed={42}
      playingUrl={null}
      onPlay={onPlay}
      onRemix={onRemix}
      onPlayAll={onPlayAll}
      {...props}
    />,
  );
  return { onPlay, onRemix, onPlayAll, stops };
}

describe('ComboPlaylistView', () => {
  test('displays the seed so a mix is reproducible', () => {
    renderView();
    expect(screen.getByText(/seed 42/)).toBeTruthy();
    expect(screen.getByText(/6 stops/)).toBeTruthy();
  });

  test('bridge badge renders only for isBridge stops', () => {
    const { stops } = renderView();
    const bridges = screen.getAllByText(/bridge/);
    expect(bridges).toHaveLength(stops.filter(s => s.isBridge).length);

    const bridgeStop = stops.find(s => s.isBridge)!;
    const row = screen.getByText(bridgeStop.genre.name).closest('li')!;
    expect(within(row).getByText(/bridge/)).toBeTruthy();
    expect(within(row).getByTitle('chosen to smooth the seam between cities')).toBeTruthy();
  });

  test('Remix and Play all fire their callbacks', async () => {
    const user = userEvent.setup();
    const { onRemix, onPlayAll } = renderView();
    await user.click(screen.getByRole('button', { name: /Remix/ }));
    await user.click(screen.getByRole('button', { name: /Play all/ }));
    expect(onRemix).toHaveBeenCalledTimes(1);
    expect(onPlayAll).toHaveBeenCalledTimes(1);
  });

  test('a stop row plays its own previewUrl, and toggles to null when already playing', async () => {
    const user = userEvent.setup();
    const stops = parisAmsterdamBerlinStops();
    const target = stops[2];

    const { onPlay } = renderView({ stops });
    await user.click(
      screen.getByRole('button', { name: `Play ${target.genre.name} from ${target.cityName}` }),
    );
    expect(onPlay).toHaveBeenCalledWith(target.genre.previewUrl);

    cleanupAndRerender(stops, target.genre.previewUrl);
    await user.click(
      screen.getByRole('button', { name: `Stop ${target.genre.name} from ${target.cityName}` }),
    );
    expect(lastOnPlay).toHaveBeenCalledWith(null);
  });

  test('unplayable stops are still listed, and only their transport is disabled', () => {
    const paris = city('paris');
    const mixed = [
      stop(paris, 0, 0),
      { ...stop(paris, 0, 1), genre: withoutPreview(paris.genres[1]) },
      { ...stop(paris, 0, 2), genre: withoutPreview(paris.genres[2]) },
      stop(paris, 0, 3),
    ];
    renderView({ stops: mixed });
    expect(screen.getByText(/4 stops/)).toBeTruthy();
    expect(screen.getAllByRole('listitem')).toHaveLength(4);
    const disabled = screen
      .getAllByRole('button')
      .filter(b => /^(Play|Stop) /.test(b.getAttribute('aria-label') ?? '') && b.hasAttribute('disabled'));
    expect(disabled).toHaveLength(2);
    // The redesign dropped the header's "N with previews" count; Play all
    // staying enabled is what now tells you the mix is playable at all.
    expect(screen.getByRole('button', { name: 'Play all' }).hasAttribute('disabled')).toBe(false);
  });

  test('Play all is disabled when nothing is playable', () => {
    const paris = city('paris');
    const none = [0, 1].map(i => ({
      ...stop(paris, 0, i),
      genre: withoutPreview(paris.genres[i]),
    }));
    renderView({ stops: none });
    expect(screen.getByRole('button', { name: /Play all/ }).hasAttribute('disabled')).toBe(true);
  });

  test('a stop without a preview has a disabled play affordance', () => {
    const paris = city('paris');
    const s = { ...stop(paris, 0, 0), genre: withoutPreview(paris.genres[0]) };
    renderView({ stops: [s] });
    const btn = screen.getByRole('button', { name: `Play ${s.genre.name} from ${s.cityName}` });
    expect(btn.hasAttribute('disabled')).toBe(true);
    expect(btn.getAttribute('title')).toBe('No preview available');
  });

  test('empty stops array renders the empty state, not a crash', () => {
    renderView({ stops: [] });
    expect(screen.getByText(/Add a couple of cities/)).toBeTruthy();
    expect(screen.queryAllByRole('listitem')).toHaveLength(0);
  });
});

// --- helpers that need a second render with a different playingUrl -----------
let lastOnPlay = vi.fn();
function cleanupAndRerender(stops: ReturnType<typeof parisAmsterdamBerlinStops>, playingUrl: string | null) {
  lastOnPlay = vi.fn();
  render(
    <ComboPlaylistView
      stops={stops}
      seed={42}
      playingUrl={playingUrl}
      onPlay={lastOnPlay}
      onRemix={noop}
      onPlayAll={noop}
    />,
  );
}
