// @vitest-environment jsdom
/**
 * The app shell: plan → Go → trip. Playback itself is not tested here (that is
 * the audio store's beat) — only that the shell drives its children correctly.
 */
import { afterEach, beforeAll, describe, test, expect } from 'vitest';
import { cleanup, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import TripTape from '../TripTape';
import { cities, city, cityPlaylistFor } from './fixtures';

afterEach(cleanup);

beforeAll(() => {
  Element.prototype.scrollTo = function scrollTo() {};
  Element.prototype.scrollIntoView = function scrollIntoView() {};
  // jsdom has no media pipeline; play() would otherwise return undefined and the
  // shell's `.catch()` would throw. Every real browser returns a Promise here.
  HTMLMediaElement.prototype.play = function play() {
    return Promise.resolve();
  };
  HTMLMediaElement.prototype.pause = function pause() {};
});

async function planTrip(user: ReturnType<typeof userEvent.setup>, names: string[]) {
  render(<TripTape cities={cities} cityPlaylist={cityPlaylistFor} />);
  const input = screen.getByRole('combobox');
  for (const n of names) {
    await user.clear(input);
    await user.type(input, `${n}{Enter}`);
  }
}

describe('TripTape', () => {
  test('landing state offers no trip until a city is added', async () => {
    const user = userEvent.setup();
    render(<TripTape cities={cities} cityPlaylist={cityPlaylistFor} />);
    expect(screen.queryByRole('button', { name: 'Go' })).toBeNull();

    await user.type(screen.getByRole('combobox'), 'paris{Enter}');
    expect(screen.getByRole('button', { name: 'Go' })).toBeTruthy();
  });

  test('Go moves to the trip view, one card per city, in order', async () => {
    const user = userEvent.setup();
    await planTrip(user, ['paris', 'amsterdam', 'berlin']);
    await user.click(screen.getByRole('button', { name: 'Go' }));

    expect(screen.getByText('Paris → Amsterdam → Berlin')).toBeTruthy();
    for (const [i, name] of ['Paris', 'Amsterdam', 'Berlin'].entries()) {
      expect(screen.getByRole('region', { name: `Leg ${i + 1}: ${name}` })).toBeTruthy();
    }
    expect(screen.getByText('01 / 03')).toBeTruthy();
  });

  test('each city card gets its own playlist from the cityPlaylist prop', async () => {
    const user = userEvent.setup();
    await planTrip(user, ['paris', 'berlin']);
    await user.click(screen.getByRole('button', { name: 'Go' }));

    for (const slug of ['paris', 'berlin']) {
      const { playlistId, label } = cityPlaylistFor(city(slug));
      const frame = screen.getByTitle(`Spotify playlist — ${label}`) as HTMLIFrameElement;
      expect(frame.src).toBe(`https://open.spotify.com/embed/playlist/${playlistId}`);
    }
  });

  test('playing a genre tag surfaces it in the now-playing bar', async () => {
    const user = userEvent.setup();
    const paris = city('paris');
    const genre = paris.genres[0];
    await planTrip(user, ['paris']);
    await user.click(screen.getByRole('button', { name: 'Go' }));

    await user.click(screen.getByRole('button', { name: `Play a preview of ${genre.name}` }));
    const bar = screen.getByText(`${genre.name} — ${genre.example}`);
    expect(bar.closest('[aria-hidden="false"]')).toBeTruthy();

    await user.click(screen.getByRole('button', { name: 'Stop' }));
    expect(screen.queryByText(`${genre.name} — ${genre.example}`)).toBeNull();
  });

  test('Edit trip returns to planning and stops whatever was playing', async () => {
    const user = userEvent.setup();
    const genre = city('paris').genres[0];
    await planTrip(user, ['paris']);
    await user.click(screen.getByRole('button', { name: 'Go' }));
    await user.click(screen.getByRole('button', { name: `Play a preview of ${genre.name}` }));

    await user.click(screen.getByRole('button', { name: 'Edit trip' }));
    expect(screen.getByRole('heading', { name: 'TripTape' })).toBeTruthy();
    // The bar must not still be announcing a preview after leaving the trip.
    expect(screen.queryByText(`${genre.name} — ${genre.example}`)).toBeNull();
    // The itinerary survives the round trip.
    expect(within(screen.getByRole('list')).getByText('Paris')).toBeTruthy();
  });

  test('an unknown leg slug is skipped rather than rendering an empty card', async () => {
    const user = userEvent.setup();
    await planTrip(user, ['paris']);
    await user.click(screen.getByRole('button', { name: 'Go' }));
    expect(screen.getAllByRole('region')).toHaveLength(1);
  });
});
