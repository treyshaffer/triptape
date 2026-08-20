// @vitest-environment jsdom
import { afterEach, describe, test, expect, vi } from 'vitest';
import { cleanup, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import CityCard from '../CityCard';
import GenreChip from '../GenreChip';
import { cardProps, city, cityMixFor, withoutPreview } from './fixtures';
import type { City } from '../../lib/types';

afterEach(cleanup);

const noop = () => {};

function renderCard(c: City, playingUrl: string | null = null) {
  const onPlay = vi.fn();
  render(<CityCard {...cardProps(c, onPlay, playingUrl)} />);
  return { onPlay };
}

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
  test("leads with the city's own mix, not a per-genre playlist", () => {
    const paris = city('paris');
    renderCard(paris);
    expect(screen.getByRole('heading', { name: 'Paris' })).toBeTruthy();
    expect(screen.getByRole('heading', { name: 'The Sound of Paris' })).toBeTruthy();
  });

  test('every mix row offers a transport for its genre', () => {
    const paris = city('paris');
    const mix = cityMixFor(paris);
    renderCard(paris);
    for (const s of mix) {
      expect(screen.getByRole('button', { name: `Play ${s.genre.name}` })).toBeTruthy();
    }
  });

  test('a mix row plays its own previewUrl and toggles back off', async () => {
    const user = userEvent.setup();
    const paris = city('paris');
    const target = cityMixFor(paris)[2];
    const { onPlay } = renderCard(paris);

    await user.click(screen.getByRole('button', { name: `Play ${target.genre.name}` }));
    expect(onPlay).toHaveBeenCalledWith(target.genre.previewUrl);

    cleanup();
    const onPlay2 = vi.fn();
    render(<CityCard {...cardProps(paris, onPlay2, target.genre.previewUrl)} />);
    await user.click(screen.getByRole('button', { name: `Stop ${target.genre.name}` }));
    expect(onPlay2).toHaveBeenCalledWith(null);
  });

  test('the play-all control starts the city mix', async () => {
    const user = userEvent.setup();
    const paris = city('paris');
    const onPlayCityMix = vi.fn();
    render(<CityCard {...cardProps(paris, noop)} onPlayCityMix={onPlayCityMix} />);

    // The mix's own transport is the unqualified one — the row buttons are all
    // "Play <genre>".
    await user.click(screen.getByRole('button', { name: 'Play' }));
    expect(onPlayCityMix).toHaveBeenCalledTimes(1);
  });

  test('clicking a genre tag asks to open that genre, and does not replace the city', async () => {
    const user = userEvent.setup();
    const paris = city('paris');
    const onOpenGenre = vi.fn();
    const target = paris.genres[2];
    render(<CityCard {...cardProps(paris, noop)} onOpenGenre={onOpenGenre} />);

    await user.click(screen.getByRole('button', { name: target.name }));
    expect(onOpenGenre).toHaveBeenCalledWith(target);
    // The city stays on screen — the drawer is a way out, not a replacement.
    expect(screen.getByRole('heading', { name: 'The Sound of Paris' })).toBeTruthy();
  });

  test('the open genre is reflected on its tag', () => {
    const paris = city('paris');
    const open = paris.genres[1];
    render(<CityCard {...cardProps(paris, noop)} openGenreSlug={open.slug} />);
    expect(screen.getByRole('button', { name: open.name }).getAttribute('aria-pressed')).toBe('true');
    expect(
      screen.getByRole('button', { name: paris.genres[0].name }).getAttribute('aria-pressed'),
    ).toBe('false');
  });

  test('shows 6 genre tags and expands to all of them on demand', async () => {
    const user = userEvent.setup();
    const london = city('london-england');
    expect(london.genres.length).toBe(165);
    renderCard(london);

    const tags = () => screen.getAllByRole('button', { pressed: false });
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
    expect(screen.getByRole('button', { name: one.genres[0].name })).toBeTruthy();
    expect(screen.queryByText(/more$/)).toBeNull();
  });

  test('a city with no mix says so instead of rendering an empty shell', () => {
    const paris = city('paris');
    render(<CityCard {...cardProps(paris, noop)} cityMix={[]} />);
    expect(screen.getByText(`No playlist for ${paris.name} yet.`)).toBeTruthy();
  });

  test('a city with zero genres renders without throwing', () => {
    const empty: City = { ...city('paris'), genres: [] };
    renderCard(empty);
    expect(screen.getByRole('heading', { name: 'Paris' })).toBeTruthy();
  });

  test('swapping the city prop swaps the tags and the mix', () => {
    const paris = city('paris');
    const berlin = city('berlin');
    const { rerender } = render(<CityCard {...cardProps(paris, noop)} />);
    expect(screen.getByRole('heading', { name: 'The Sound of Paris' })).toBeTruthy();

    rerender(<CityCard {...cardProps(berlin, noop)} />);
    expect(screen.getByRole('heading', { name: 'The Sound of Berlin' })).toBeTruthy();
    expect(screen.queryByRole('button', { name: paris.genres[0].name })).toBeNull();
  });
});
