// @vitest-environment jsdom
import { afterEach, describe, test, expect, vi } from 'vitest';
import { cleanup, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import CityCard from '../CityCard';
import GenreChip from '../GenreChip';
import { cardProps, city, cityPlaylistFor, soundOf, withoutPreview } from './fixtures';
import type { City } from '../../lib/types';

afterEach(cleanup);

const noop = () => {};

function renderCard(c: City, playingUrl: string | null = null) {
  const onPlay = vi.fn();
  render(<CityCard {...cardProps(c, onPlay, playingUrl)} />);
  return { onPlay, cityTarget: cityPlaylistFor(c) };
}

const tagFor = (name: string) => screen.getByText(name).closest('button')!;

describe('GenreChip', () => {
  test('renders the genre and surfaces its example as the tooltip', () => {
    const genre = city('paris').genres[0];
    expect(genre.example).toBeTruthy();
    render(<GenreChip genre={genre} selected={false} playing={false} onSelect={noop} />);
    expect(screen.getByRole('button', { name: genre.name })).toBeTruthy();
    expect(screen.getByRole('button').getAttribute('title')).toBe(genre.example);
  });

  test('clicking the pill fires onSelect', async () => {
    const user = userEvent.setup();
    const genre = city('paris').genres[0];
    const onSelect = vi.fn();
    render(<GenreChip genre={genre} selected={false} playing={false} onSelect={onSelect} />);
    await user.click(screen.getByRole('button', { name: genre.name }));
    expect(onSelect).toHaveBeenCalledTimes(1);
  });

  test('selected is exposed to assistive tech, separately from playing', () => {
    const genre = city('paris').genres[0];
    const { rerender } = render(
      <GenreChip genre={genre} selected={false} playing={false} onSelect={noop} />,
    );
    expect(screen.getByRole('button').getAttribute('aria-pressed')).toBe('false');

    // The sampler can walk on to another genre while this one stays chosen, so
    // `selected` must not be inferred from `playing`.
    rerender(<GenreChip genre={genre} selected playing={false} onSelect={noop} />);
    expect(screen.getByRole('button').getAttribute('aria-pressed')).toBe('true');
  });

  test('a genre with no previewUrl is still selectable — it just has no transport', () => {
    const genre = withoutPreview(city('paris').genres[0]);
    const onSelect = vi.fn();
    render(<GenreChip genre={genre} selected={false} playing={false} onSelect={onSelect} />);
    const pill = screen.getByRole('button', { name: genre.name });
    expect(pill.hasAttribute('disabled')).toBe(false);
    expect(pill.textContent).toContain(genre.name);
  });
});

describe('CityCard', () => {
  test('defaults to the city playlist, before anything is touched', () => {
    const paris = city('paris');
    const { cityTarget } = renderCard(paris);
    expect(screen.getByRole('heading', { name: 'Paris' })).toBeTruthy();
    const frame = screen.getByTitle(`Spotify playlist — ${cityTarget.label}`) as HTMLIFrameElement;
    expect(frame.src).toBe(`https://open.spotify.com/embed/playlist/${cityTarget.playlistId}`);
  });

  test('shows 6 genre tags and expands to all of them on demand', async () => {
    const user = userEvent.setup();
    const london = city('london-england');
    expect(london.genres.length).toBe(165);
    renderCard(london);

    const tags = () =>
      screen.getAllByRole('button').filter(b => b.className.includes('inline-flex'));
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
        {...cardProps(paris, noop)}
        cityPlaylist={{ playlistId: null, label: 'the sound of Paris' }}
      />,
    );
    expect(screen.queryByTitle(/Spotify playlist/)).toBeNull();
    expect(
      screen.getByRole('link', { name: /Find it on Spotify/ }).getAttribute('href'),
    ).toBe('https://open.spotify.com/search/the%20sound%20of%20Paris');
  });

  test('swapping the city prop swaps the tags and the playlist', () => {
    const paris = city('paris');
    const berlin = city('berlin');
    const b = cityPlaylistFor(berlin);
    const { rerender } = render(<CityCard {...cardProps(paris, noop)} />);
    expect(screen.getByRole('heading', { name: 'Paris' })).toBeTruthy();

    rerender(<CityCard {...cardProps(berlin, noop)} />);
    expect(screen.getByRole('heading', { name: 'Berlin' })).toBeTruthy();
    expect(screen.queryByText(paris.genres[0].name)).toBeNull();
    expect((screen.getByTitle(`Spotify playlist — ${b.label}`) as HTMLIFrameElement).src).toBe(
      `https://open.spotify.com/embed/playlist/${b.playlistId}`,
    );
  });

  // --- the feature ui@8c35716 just landed -----------------------------------
  // See QA-BUGS 14:41: CityCard passes `selected`/`onSelect` to GenreChip, which
  // still declares only `{genre, playing, onPlay}` — so the tag's onClick is
  // undefined and this is a no-op at runtime. Kept asserting the INTENDED
  // behaviour so it goes green the moment GenreChip catches up.
  test('clicking a genre tag narrows the playlist to that genre and previews it', async () => {
    const user = userEvent.setup();
    const paris = city('paris');
    const target = paris.genres[2];
    const { onPlay } = renderCard(paris);

    await user.click(tagFor(target.name));

    expect(onPlay).toHaveBeenCalledWith(target.previewUrl);
    const frame = screen.getByTitle(
      `Spotify playlist — the sound of ${target.name}`,
    ) as HTMLIFrameElement;
    expect(frame.src).toBe(`https://open.spotify.com/embed/playlist/${soundOf[target.slug]}`);
    expect(screen.getByRole('button', { name: `← all of ${paris.name}` })).toBeTruthy();
  });

  test('clicking the selected tag again returns to the whole city and stops', async () => {
    const user = userEvent.setup();
    const paris = city('paris');
    const target = paris.genres[2];
    const { onPlay, cityTarget } = renderCard(paris);

    await user.click(tagFor(target.name));
    await user.click(tagFor(target.name));

    expect(onPlay).toHaveBeenLastCalledWith(null);
    expect(screen.getByTitle(`Spotify playlist — ${cityTarget.label}`)).toBeTruthy();
  });
});
