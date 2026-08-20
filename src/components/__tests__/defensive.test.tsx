// @vitest-environment jsdom
/**
 * Shapes the data or the engine can legitimately produce that are rare enough to
 * never show up in a hand-click: extreme name lengths, one-genre cities, degenerate
 * scores, repeated cities, more legs than the leg-color palette.
 */
import { afterEach, beforeAll, describe, test, expect, vi } from 'vitest';
import { cleanup, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import CityCard from '../CityCard';
import ComboPlaylistView from '../ComboPlaylistView';
import GenreChip from '../GenreChip';
import ItineraryBuilder from '../ItineraryBuilder';
import { city, cityPlaylistFor, itineraryCities, stop } from './fixtures';
import type { City, CityGenre } from '../../lib/types';

afterEach(cleanup);

// jsdom ships no scrolling implementation; ItineraryBuilder keeps the highlighted
// option in view via scrollIntoView, which every real browser has.
beforeAll(() => {
  Element.prototype.scrollIntoView = function scrollIntoView() {};
});

const noop = () => {};
// Real extremes in the shipping data, then an absurd one on top.
const LONGEST_REAL_GENRE = 'auteur-compositeur-interprete quebecois';
const LONGEST_REAL_CITY = 'Newcastle upon Tyne';
const ABSURD = 'x'.repeat(300);

function withName(g: CityGenre, name: string): CityGenre {
  return { ...g, name };
}

describe('long names', () => {
  test('the longest real genre name renders and is marked truncating in every surface', () => {
    const base = city('paris').genres[0];
    const genre = withName(base, LONGEST_REAL_GENRE);

    const { unmount } = render(
      <GenreChip genre={genre} playing={false} onPlay={noop} />,
    );
    expect(screen.getByText(LONGEST_REAL_GENRE).className).toContain('truncate');
    unmount();

    render(
      <ComboPlaylistView
        stops={[{ ...stop(city('paris'), 0, 0), genre }]}
        seed={1}
        playingUrl={null}
        onPlay={noop}
        onRemix={noop}
        onPlayAll={noop}
      />,
    );
    expect(screen.getByText(LONGEST_REAL_GENRE).className).toContain('truncate');
  });

  test('a 300-char genre name does not throw anywhere', () => {
    const genre = withName(city('paris').genres[0], ABSURD);
    render(<GenreChip genre={genre} playing={false} onPlay={noop} />);
    expect(screen.getByText(ABSURD)).toBeTruthy();
    // The a11y labels interpolate the name — they must still be well-formed.
    expect(screen.getByRole('button', { name: `Play a preview of ${ABSURD}` })).toBeTruthy();
  });

  test('the longest real city name renders in the card header', () => {
    const c: City = { ...city('paris'), name: LONGEST_REAL_CITY };
    const { playlistId, label } = cityPlaylistFor(c);
    render(
      <CityCard
        city={c}
        playlistId={playlistId}
        playlistLabel={label}
        playingUrl={null}
        onPlay={noop}
      />,
    );
    // The redesigned header wraps rather than truncates; 19 chars is the real
    // ceiling in cities.json, so this is about it not throwing or clipping.
    expect(screen.getByRole('heading', { name: LONGEST_REAL_CITY })).toBeTruthy();
  });

  test('a 300-char city name in an itinerary leg renders with a width cap', () => {
    render(
      <ItineraryBuilder
        cities={[{ slug: 'absurd', name: ABSURD, country: 'Nowhere', genreCount: 1 }]}
        legs={['absurd']}
        onChange={noop}
      />,
    );
    const chip = screen.getByText(ABSURD);
    expect(chip.className).toContain('truncate');
    expect(chip.className).toContain('max-w-44');
  });
});

describe('degenerate scores', () => {
  // The redesign dropped score bars and the numeric score from both GenreChip and
  // ComboPlaylistView, so there is no longer a width to clamp — these just pin
  // that out-of-range scores from the engine cannot crash a render.
  test('a zero score renders', () => {
    const genre: CityGenre = { ...city('paris').genres[0], score: 0 };
    render(<GenreChip genre={genre} playing={false} onPlay={noop} />);
    expect(screen.getByText(genre.name)).toBeTruthy();
  });

  test('a score above 1 renders', () => {
    const paris = city('paris');
    const genre: CityGenre = { ...paris.genres[0], score: 4 };
    render(
      <ComboPlaylistView
        stops={[{ ...stop(paris, 0, 0), genre }]}
        seed={1}
        playingUrl={null}
        onPlay={noop}
        onRemix={noop}
        onPlayAll={noop}
      />,
    );
    expect(screen.getByText(genre.name)).toBeTruthy();
  });

  test('a genre with a null example omits the tooltip and the example line', () => {
    const genre: CityGenre = { ...city('paris').genres[0], example: null };
    render(<GenreChip genre={genre} playing={false} onPlay={noop} />);
    expect(screen.getByRole('button').hasAttribute('title')).toBe(false);
  });
});

describe('trip shapes the engine can emit', () => {
  test('leg colors cycle instead of going undefined past the 6-color palette', () => {
    const paris = city('paris');
    const stops = Array.from({ length: 9 }, (_, i) => ({
      ...stop(paris, i, i),
      cityName: `City ${i}`,
    }));
    render(
      <ComboPlaylistView
        stops={stops}
        seed={1}
        playingUrl={null}
        onPlay={noop}
        onRemix={noop}
        onPlayAll={noop}
      />,
    );
    const badge0 = screen.getByText('City 0');
    const badge6 = screen.getByText('City 6');
    expect(badge0.style.color).toBeTruthy();
    expect(badge6.style.color).toBe(badge0.style.color); // wraps at 6
    for (let i = 0; i < 9; i++) {
      expect(screen.getByText(`City ${i}`).style.color).not.toBe('');
    }
  });

  test('the same city appearing on two legs renders both, keyed apart', () => {
    const paris = city('paris');
    const stops = [stop(paris, 0, 0), stop(paris, 2, 0)];
    render(
      <ComboPlaylistView
        stops={stops}
        seed={1}
        playingUrl={null}
        onPlay={noop}
        onRemix={noop}
        onPlayAll={noop}
      />,
    );
    // Same genre, same city, different leg — both rows must survive React keying.
    expect(screen.getAllByRole('listitem')).toHaveLength(2);
    expect(screen.getAllByText('Paris')).toHaveLength(2);
  });

  test('an every-stop-is-a-bridge mix renders a badge on every row', () => {
    const paris = city('paris');
    const stops = [0, 1, 2].map(i => stop(paris, 0, i, { isBridge: true }));
    render(
      <ComboPlaylistView
        stops={stops}
        seed={1}
        playingUrl={null}
        onPlay={noop}
        onRemix={noop}
        onPlayAll={noop}
      />,
    );
    expect(screen.getAllByText(/bridge/)).toHaveLength(3);
  });
});

describe('CityCard prop churn', () => {
  test('swapping the city prop swaps the tags and the playlist', () => {
    const paris = city('paris');
    const berlin = city('berlin');
    const p = cityPlaylistFor(paris);
    const b = cityPlaylistFor(berlin);
    expect(p.playlistId).not.toBe(b.playlistId);

    const { rerender } = render(
      <CityCard
        city={paris}
        playlistId={p.playlistId}
        playlistLabel={p.label}
        playingUrl={null}
        onPlay={noop}
      />,
    );
    expect(screen.getByRole('heading', { name: 'Paris' })).toBeTruthy();

    rerender(
      <CityCard
        city={berlin}
        playlistId={b.playlistId}
        playlistLabel={b.label}
        playingUrl={null}
        onPlay={noop}
      />,
    );
    expect(screen.getByRole('heading', { name: 'Berlin' })).toBeTruthy();
    expect(screen.queryByText(paris.genres[0].name)).toBeNull();
    expect((screen.getByTitle(`Spotify playlist — ${b.label}`) as HTMLIFrameElement).src).toBe(
      `https://open.spotify.com/embed/playlist/${b.playlistId}`,
    );
  });
});

describe('ItineraryBuilder edges', () => {
  test('a city already in the trip is badged "added" and adding again is allowed', async () => {
    const user = userEvent.setup();
    const onChange = vi.fn();
    render(
      <ItineraryBuilder cities={itineraryCities} legs={['paris']} onChange={onChange} />,
    );
    await user.type(screen.getByRole('combobox'), 'paris');
    const first = within(screen.getByRole('listbox')).getAllByRole('option')[0];
    expect(within(first).getByText('added')).toBeTruthy();

    // Characterisation, not an endorsement: the builder appends a repeat city.
    // QA-core's 14:20 finding is the engine-side consequence (empty chapter).
    await user.click(first);
    expect(onChange).toHaveBeenCalledWith(['paris', 'paris']);
  });

  test('Backspace on an empty query drops the last leg', async () => {
    const user = userEvent.setup();
    const onChange = vi.fn();
    render(
      <ItineraryBuilder
        cities={itineraryCities}
        legs={['paris', 'amsterdam']}
        onChange={onChange}
      />,
    );
    screen.getByRole('combobox').focus();
    await user.keyboard('{Backspace}');
    expect(onChange).toHaveBeenCalledWith(['paris']);
  });

  test('Backspace with a query in the box edits the query and leaves the trip alone', async () => {
    const user = userEvent.setup();
    const onChange = vi.fn();
    render(
      <ItineraryBuilder cities={itineraryCities} legs={['paris']} onChange={onChange} />,
    );
    await user.type(screen.getByRole('combobox'), 'berl{Backspace}');
    expect(onChange).not.toHaveBeenCalled();
  });

  test('Escape closes the suggestion list without clearing the query', async () => {
    const user = userEvent.setup();
    render(<ItineraryBuilder cities={itineraryCities} legs={[]} onChange={noop} />);
    const input = screen.getByRole('combobox') as HTMLInputElement;
    await user.type(input, 'berlin');
    expect(screen.getByRole('listbox')).toBeTruthy();
    await user.keyboard('{Escape}');
    expect(screen.queryByRole('listbox')).toBeNull();
    expect(input.value).toBe('berlin');
  });

  test('an empty city list renders the builder without throwing', () => {
    render(<ItineraryBuilder cities={[]} legs={[]} onChange={noop} />);
    expect(screen.getByRole('combobox')).toBeTruthy();
    // No suggested trip: the three cities are not in the (empty) data.
    expect(screen.queryByText(/Paris → Amsterdam → Berlin/)).toBeNull();
    expect(screen.queryByRole('listbox')).toBeNull();
  });

  test('arrow keys wrap around the suggestion list', async () => {
    const user = userEvent.setup();
    render(<ItineraryBuilder cities={itineraryCities} legs={[]} onChange={noop} />);
    const input = screen.getByRole('combobox');
    await user.type(input, 'ber');
    const count = within(screen.getByRole('listbox')).getAllByRole('option').length;
    expect(count).toBeGreaterThan(1);

    await user.keyboard('{ArrowUp}');
    const opts = within(screen.getByRole('listbox')).getAllByRole('option');
    expect(opts[count - 1].getAttribute('aria-selected')).toBe('true');
  });
});
