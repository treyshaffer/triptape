// @vitest-environment jsdom
import { afterEach, describe, test, expect, vi } from 'vitest';
import { cleanup, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import CityCard from '../CityCard';
import GenreChip from '../GenreChip';
import { city, playlistIdFor, withoutPreview } from './fixtures';
import type { City } from '../../lib/types';

afterEach(cleanup);

function renderCard(c: City, playingUrl: string | null = null) {
  const onPlay = vi.fn();
  render(
    <CityCard city={c} playingUrl={playingUrl} onPlay={onPlay} playlistIdFor={playlistIdFor} />,
  );
  return { onPlay };
}

describe('GenreChip', () => {
  test('play button fires onPlay; name button fires onSelect (they are separate)', async () => {
    const user = userEvent.setup();
    const genre = city('paris').genres[0];
    const onPlay = vi.fn();
    const onSelect = vi.fn();
    render(
      <GenreChip genre={genre} selected={false} playing={false} onSelect={onSelect} onPlay={onPlay} />,
    );

    await user.click(screen.getByRole('button', { name: `Play 30 second preview of ${genre.name}` }));
    expect(onPlay).toHaveBeenCalledTimes(1);
    expect(onSelect).not.toHaveBeenCalled();

    await user.click(screen.getByText(genre.name).closest('button')!);
    expect(onSelect).toHaveBeenCalledTimes(1);
  });

  test('playing=true swaps the affordance to a stop control', () => {
    const genre = city('paris').genres[0];
    render(<GenreChip genre={genre} selected playing onSelect={() => {}} onPlay={() => {}} />);
    expect(
      screen.getByRole('button', { name: `Stop 30 second preview of ${genre.name}` }),
    ).toBeTruthy();
  });

  test('a genre with no previewUrl renders with a disabled, labelled play control', () => {
    const genre = withoutPreview(city('paris').genres[0]);
    const onPlay = vi.fn();
    render(
      <GenreChip genre={genre} selected={false} playing={false} onSelect={() => {}} onPlay={onPlay} />,
    );
    const btn = screen.getByRole('button', { name: `No preview available for ${genre.name}` });
    expect(btn.hasAttribute('disabled')).toBe(true);
    expect(btn.getAttribute('title')).toBe('No preview available');
    expect(screen.getByText(genre.name)).toBeTruthy();
  });
});

describe('CityCard', () => {
  test('clicking a chip play control calls onPlay with THAT genre previewUrl', async () => {
    const user = userEvent.setup();
    const paris = city('paris');
    const target = paris.genres[2];
    const { onPlay } = renderCard(paris);

    await user.click(screen.getByRole('button', { name: `Play 30 second preview of ${target.name}` }));
    expect(onPlay).toHaveBeenCalledWith(target.previewUrl);
  });

  test('clicking the currently playing genre calls onPlay(null) to stop', async () => {
    const user = userEvent.setup();
    const paris = city('paris');
    const target = paris.genres[1];
    const { onPlay } = renderCard(paris, target.previewUrl);

    await user.click(screen.getByRole('button', { name: `Stop 30 second preview of ${target.name}` }));
    expect(onPlay).toHaveBeenCalledWith(null);
  });

  test('selecting a genre swaps the embed to that genre playlist', async () => {
    const user = userEvent.setup();
    const paris = city('paris');
    const second = paris.genres[1];
    renderCard(paris);

    expect(
      screen.getByTitle(`Spotify playlist — the sound of ${paris.genres[0].name}`),
    ).toBeTruthy();

    await user.click(screen.getByText(second.name).closest('button')!);
    const frame = screen.getByTitle(`Spotify playlist — the sound of ${second.name}`);
    expect(frame.getAttribute('src')).toBe(
      `https://open.spotify.com/embed/playlist/${playlistIdFor(second.slug)}`,
    );
  });

  test('collapses past 8 genres and expands on demand', async () => {
    const user = userEvent.setup();
    const london = city('london-england');
    renderCard(london);
    const shown = () => screen.getAllByRole('button', { name: /30 second preview of/ }).length;
    expect(shown()).toBe(8);

    await user.click(screen.getByRole('button', { name: `▼ Show all ${london.genres.length} genres (+${london.genres.length - 8})` }));
    expect(shown()).toBe(london.genres.length);
  });

  test('a one-genre city renders the whole-sound note and no expander', () => {
    const one = city('london-ontario');
    expect(one.genres).toHaveLength(1);
    renderCard(one);
    expect(screen.getByText('1 genre')).toBeTruthy();
    expect(screen.getByText(/only charts one distinctive genre/)).toBeTruthy();
    expect(screen.queryByText(/Show all/)).toBeNull();
  });

  test('a city with zero genres degrades to a message instead of crashing', () => {
    const empty: City = { ...city('paris'), genres: [] };
    renderCard(empty);
    expect(screen.getByText('No genre data for this city.')).toBeTruthy();
  });

  test('a genre with no playlist falls back to the search link', () => {
    const paris = city('paris');
    const unknown: City = {
      ...paris,
      genres: [{ ...paris.genres[0], slug: 'nosuchgenre', name: 'no such genre' }],
    };
    renderCard(unknown);
    const link = screen.getByRole('link', { name: /Search Spotify for/ });
    expect(link.getAttribute('href')).toBe(
      'https://open.spotify.com/search/no%20such%20genre',
    );
  });

  test('header shows region only when it differs from the country', () => {
    const hk = city('hongkong');
    expect(hk.region).toBe(hk.country);
    const { container } = render(
      <CityCard city={hk} playingUrl={null} onPlay={() => {}} playlistIdFor={playlistIdFor} />,
    );
    const heading = within(container).getByRole('heading', { name: hk.name });
    const sub = heading.nextElementSibling!;
    // "Hong Kong · Hong Kong" would be the bug; the subtitle drops the redundant region.
    expect(sub.textContent).toBe(hk.country);
  });
});
