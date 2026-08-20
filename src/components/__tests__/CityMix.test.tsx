// @vitest-environment jsdom
/** "The Sound of <city>" — the main playlist of a city view. */
import { afterEach, describe, test, expect, vi } from 'vitest';
import { cleanup, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import CityMix from '../CityMix';
import { city, cityMixFor, stop, withoutPreview } from './fixtures';
import type { TripStop } from '../../lib/types';

afterEach(cleanup);

const paris = city('paris');

function renderMix(stops: TripStop[] = cityMixFor(paris), playingUrl: string | null = null) {
  const onPlay = vi.fn();
  const onPlayAll = vi.fn();
  render(
    <CityMix
      cityName={paris.name}
      stops={stops}
      playingUrl={playingUrl}
      onPlay={onPlay}
      onPlayAll={onPlayAll}
    />,
  );
  return { onPlay, onPlayAll, stops };
}

describe('CityMix', () => {
  test('titles itself after the city and lists every stop in order', () => {
    const { stops } = renderMix();
    expect(screen.getByRole('heading', { name: 'The Sound of Paris' })).toBeTruthy();
    const rows = screen.getAllByRole('listitem');
    expect(rows).toHaveLength(stops.length);
    for (const [i, s] of stops.entries()) {
      expect(within(rows[i]).getByText(s.genre.name)).toBeTruthy();
    }
  });

  test('play-all starts the mix; it flips to a stop while something is sounding', async () => {
    const user = userEvent.setup();
    const { onPlayAll, stops } = renderMix();
    await user.click(screen.getByRole('button', { name: 'Play' }));
    expect(onPlayAll).toHaveBeenCalledTimes(1);

    cleanup();
    const { onPlay } = renderMix(stops, stops[0].genre.previewUrl);
    await user.click(screen.getByRole('button', { name: 'Stop' }));
    expect(onPlay).toHaveBeenCalledWith(null);
  });

  test('a row plays its own genre and toggles back off', async () => {
    const user = userEvent.setup();
    const { onPlay, stops } = renderMix();
    const target = stops[3];
    await user.click(screen.getByRole('button', { name: `Play ${target.genre.name}` }));
    expect(onPlay).toHaveBeenCalledWith(target.genre.previewUrl);

    cleanup();
    const { onPlay: onPlay2 } = renderMix(stops, target.genre.previewUrl);
    await user.click(screen.getByRole('button', { name: `Stop ${target.genre.name}` }));
    expect(onPlay2).toHaveBeenCalledWith(null);
  });

  test('a stop with no preview is listed but its transport is disabled', () => {
    const mix = cityMixFor(paris, 3);
    mix[1] = { ...mix[1], genre: withoutPreview(mix[1].genre) };
    renderMix(mix);
    expect(screen.getAllByRole('listitem')).toHaveLength(3);
    expect(
      screen.getByRole('button', { name: `Play ${mix[1].genre.name}` }).hasAttribute('disabled'),
    ).toBe(true);
  });

  test('play-all is disabled when nothing in the mix is playable', () => {
    const mix = cityMixFor(paris, 3).map(s => ({ ...s, genre: withoutPreview(s.genre) }));
    renderMix(mix);
    expect(screen.getByRole('button', { name: 'Play' }).hasAttribute('disabled')).toBe(true);
  });

  test('an empty mix says so rather than rendering an empty shell', () => {
    renderMix([]);
    expect(screen.getByText('No playlist for Paris yet.')).toBeTruthy();
    expect(screen.queryAllByRole('listitem')).toHaveLength(0);
  });

  test('a bridge stop is marked, and only the bridge stop', () => {
    const mix = [stop(paris, 0, 0), stop(paris, 0, 1, { isBridge: true })];
    renderMix(mix);
    // The marker is a bare "⌁" glyph whose only explanation is a `title`
    // tooltip — keyed on the title rather than on text for that reason.
    const badges = screen.getAllByTitle('chosen to smooth the seam between cities');
    expect(badges).toHaveLength(1);
    expect(badges[0].closest('li')!.textContent).toContain(mix[1].genre.name);
  });

  test('a single-stop mix renders without pluralisation nonsense', () => {
    renderMix([stop(paris, 0, 0)]);
    expect(screen.getAllByRole('listitem')).toHaveLength(1);
    expect(screen.queryByText(/\b0 \b/)).toBeNull();
  });

  test('a very long genre name is truncated rather than overflowing the row', () => {
    const long = 'x'.repeat(300);
    const mix = [{ ...stop(paris, 0, 0), genre: { ...paris.genres[0], name: long } }];
    renderMix(mix);
    expect(screen.getByText(long).className).toContain('truncate');
  });
});
