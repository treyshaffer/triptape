// @vitest-environment jsdom
import { afterEach, describe, test, expect, vi } from 'vitest';
import { cleanup, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import CityCard from '../CityCard';
import GenreChip from '../GenreChip';
import { city, cityPlaylistFor, withoutPreview } from './fixtures';
import type { City } from '../../lib/types';

afterEach(cleanup);

const noop = () => {};

function renderCard(c: City, playingUrl: string | null = null) {
  const onPlay = vi.fn();
  const { playlistId, label } = cityPlaylistFor(c);
  render(
    <CityCard
      city={c}
      playlistId={playlistId}
      playlistLabel={label}
      playingUrl={playingUrl}
      onPlay={onPlay}
    />,
  );
  return { onPlay, label, playlistId };
}

describe('GenreChip', () => {
  test('the pill is the play toggle and fires onPlay', async () => {
    const user = userEvent.setup();
    const genre = city('paris').genres[0];
    const onPlay = vi.fn();
    render(<GenreChip genre={genre} playing={false} onPlay={onPlay} />);

    await user.click(screen.getByRole('button', { name: `Play a preview of ${genre.name}` }));
    expect(onPlay).toHaveBeenCalledTimes(1);
  });

  test('playing=true relabels the pill as a stop control', () => {
    const genre = city('paris').genres[0];
    render(<GenreChip genre={genre} playing onPlay={noop} />);
    expect(screen.getByRole('button', { name: `Stop a preview of ${genre.name}` })).toBeTruthy();
  });

  test('a genre with no previewUrl renders as a plain, disabled label', async () => {
    const user = userEvent.setup();
    const genre = withoutPreview(city('paris').genres[0]);
    const onPlay = vi.fn();
    render(<GenreChip genre={genre} playing={false} onPlay={onPlay} />);

    const pill = screen.getByRole('button', { name: `${genre.name} — no preview available` });
    expect(pill.hasAttribute('disabled')).toBe(true);
    expect(screen.getByText(genre.name)).toBeTruthy();
    await user.click(pill);
    expect(onPlay).not.toHaveBeenCalled();
  });

  test('the example track is surfaced as the pill tooltip', () => {
    const genre = city('paris').genres[0];
    expect(genre.example).toBeTruthy();
    render(<GenreChip genre={genre} playing={false} onPlay={noop} />);
    expect(screen.getByRole('button').getAttribute('title')).toBe(genre.example);
  });
});

describe('CityCard', () => {
  test('clicking a genre tag calls onPlay with THAT genre previewUrl', async () => {
    const user = userEvent.setup();
    const paris = city('paris');
    const target = paris.genres[2];
    const { onPlay } = renderCard(paris);

    await user.click(screen.getByRole('button', { name: `Play a preview of ${target.name}` }));
    expect(onPlay).toHaveBeenCalledWith(target.previewUrl);
  });

  test('clicking the currently playing genre calls onPlay(null) to stop', async () => {
    const user = userEvent.setup();
    const paris = city('paris');
    const target = paris.genres[1];
    const { onPlay } = renderCard(paris, target.previewUrl);

    await user.click(screen.getByRole('button', { name: `Stop a preview of ${target.name}` }));
    expect(onPlay).toHaveBeenCalledWith(null);
  });

  test('a genre tag never swaps the playlist — that is the point of one-per-city', async () => {
    const user = userEvent.setup();
    const paris = city('paris');
    const { label, playlistId } = renderCard(paris);
    const frame = () => screen.getByTitle(`Spotify playlist — ${label}`) as HTMLIFrameElement;
    const before = frame().src;

    await user.click(
      screen.getByRole('button', { name: `Play a preview of ${paris.genres[3].name}` }),
    );
    expect(frame().src).toBe(before);
    expect(before).toBe(`https://open.spotify.com/embed/playlist/${playlistId}`);
  });

  test('shows 6 genre tags and expands to all of them on demand', async () => {
    const user = userEvent.setup();
    const london = city('london-england');
    expect(london.genres.length).toBe(165);
    renderCard(london);

    const tags = () => screen.getAllByRole('button').filter(b => b.className.includes('rounded-full') && b.className.includes('border'));
    expect(tags()).toHaveLength(6);

    await user.click(screen.getByRole('button', { name: `+${london.genres.length - 6} more` }));
    expect(tags()).toHaveLength(165);

    await user.click(screen.getByRole('button', { name: 'show fewer' }));
    expect(tags()).toHaveLength(6);
  });

  test('a one-genre city renders its single tag and no expander', () => {
    const one = city('london-ontario');
    expect(one.genres).toHaveLength(1);
    renderCard(one);
    expect(screen.getByText(one.genres[0].name)).toBeTruthy();
    expect(screen.queryByText(/more$/)).toBeNull();
    expect(screen.queryByText('show fewer')).toBeNull();
  });

  test('a city with zero genres renders the card without throwing', () => {
    const empty: City = { ...city('paris'), genres: [] };
    renderCard(empty);
    expect(screen.getByRole('heading', { name: 'Paris' })).toBeTruthy();
    expect(screen.queryByText(/more$/)).toBeNull();
  });

  test('no playlist for the city falls back to the Spotify search link', () => {
    const paris = city('paris');
    render(
      <CityCard
        city={paris}
        playlistId={null}
        playlistLabel="the sound of Paris"
        playingUrl={null}
        onPlay={noop}
      />,
    );
    expect(screen.queryByTitle(/Spotify playlist/)).toBeNull();
    const link = screen.getByRole('link', { name: /Find it on Spotify/ });
    expect(link.getAttribute('href')).toBe(
      'https://open.spotify.com/search/the%20sound%20of%20Paris',
    );
  });
});
