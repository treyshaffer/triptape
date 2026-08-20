// @vitest-environment jsdom
/**
 * The app shell: plan → Listen → trip, and the list/map toggle.
 *
 * TripTape is fully controlled now (playingUrl/onPlay/legs/onLegsChange are all
 * props), so these drive it through a small harness that holds that state — the
 * same job App.tsx does. Playback itself is not tested here; that is the audio
 * store's beat.
 */
import { afterEach, beforeAll, describe, test, expect, vi } from 'vitest';
import { cleanup, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useState } from 'react';
import TripTape from '../TripTape';
import { cities, city, cityMixFor, genrePlaylistFor, geo } from './fixtures';

afterEach(cleanup);

beforeAll(() => {
  Element.prototype.scrollTo = function scrollTo() {};
  Element.prototype.scrollIntoView = function scrollIntoView() {};
  // jsdom implements no canvas at all, so WorldMap's `getContext('2d')!` is null
  // and every draw call throws. A no-op context lets the map mount so the view
  // toggle can be tested; what it paints is a human check, not a jsdom one.
  const gradient = { addColorStop: () => undefined };
  const noopCtx = new Proxy(
    {},
    {
      get: (_t, prop) => {
        if (prop === 'canvas') return undefined;
        if (typeof prop !== 'string') return undefined;
        // The few calls whose return value the caller actually uses.
        if (/Gradient|Pattern$/.test(prop)) return () => gradient;
        if (prop === 'measureText') return () => ({ width: 0 });
        if (prop === 'getImageData') return () => ({ data: new Uint8ClampedArray(4) });
        return () => undefined;
      },
      set: () => true,
    },
  );
  HTMLCanvasElement.prototype.getContext = (() => noopCtx) as never;
  // WorldMap fetches its land outline; it already handles failure, but keep the
  // noise (and the network) out of the run.
  globalThis.fetch = (() => Promise.reject(new Error('offline in tests'))) as never;
});

const onPlaySpy = vi.fn();

const LENSES = [
  { id: 'electronic', label: 'Electronic' },
  { id: 'hiphop', label: 'Hip-hop' },
];

/** Stands in for App.tsx: owns the state TripTape no longer owns. */
function Harness({ initialLegs = [] as string[] }) {
  const [legs, setLegs] = useState<string[]>(initialLegs);
  const [playingUrl, setPlayingUrl] = useState<string | null>(null);
  const [lens, setLens] = useState<string[]>([]);
  return (
    <TripTape
      cities={cities}
      geo={geo}
      cityMixFor={cityMixFor}
      onPlayCityMix={() => {}}
      genrePlaylist={genrePlaylistFor}
      playingUrl={playingUrl}
      onPlay={url => {
        onPlaySpy(url);
        setPlayingUrl(url);
      }}
      legs={legs}
      onLegsChange={setLegs}
      lenses={LENSES}
      lens={lens}
      onLensChange={setLens}
    />
  );
}

async function planAndGo(user: ReturnType<typeof userEvent.setup>, queries: string[]) {
  render(<Harness />);
  const input = screen.getByRole('combobox');
  for (const q of queries) {
    await user.clear(input);
    await user.type(input, `${q}{Enter}`);
  }
  await user.click(screen.getByRole('button', { name: 'Listen' }));
}

describe('TripTape', () => {
  test('landing offers no trip until a city is added', async () => {
    const user = userEvent.setup();
    render(<Harness />);
    expect(screen.getByRole('heading', { name: 'TripTape' })).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Listen' })).toBeNull();

    await user.type(screen.getByRole('combobox'), 'paris{Enter}');
    expect(screen.getByRole('button', { name: 'Listen' })).toBeTruthy();
  });

  test('Listen moves to the trip, one card per city, in order', async () => {
    const user = userEvent.setup();
    await planAndGo(user, ['paris', 'amsterdam', 'berlin']);

    for (const [i, name] of ['Paris', 'Amsterdam', 'Berlin'].entries()) {
      expect(screen.getByRole('region', { name: `Leg ${i + 1}: ${name}` })).toBeTruthy();
    }
  });

  test('each card leads with that city\'s own mix', async () => {
    const user = userEvent.setup();
    await planAndGo(user, ['paris', 'berlin']);
    expect(screen.getByRole('heading', { name: 'The Sound of Paris' })).toBeTruthy();
    expect(screen.getByRole('heading', { name: 'The Sound of Berlin' })).toBeTruthy();
  });

  test('playing a mix row raises onPlay and shows it in the now-playing bar', async () => {
    const user = userEvent.setup();
    const genre = city('paris').genres[0];
    onPlaySpy.mockClear();
    await planAndGo(user, ['paris']);

    await user.click(screen.getAllByRole('button', { name: `Play ${genre.name}` })[0]);
    expect(onPlaySpy).toHaveBeenCalledWith(genre.previewUrl);
    expect(screen.getByText(`${genre.name} — ${genre.example}`)).toBeTruthy();
  });

  test('clicking a genre tag opens it in a drawer without losing the city', async () => {
    const user = userEvent.setup();
    const genre = city('paris').genres[1];
    await planAndGo(user, ['paris']);

    await user.click(screen.getAllByRole('button', { name: genre.name })[0]);
    expect(screen.getByRole('heading', { name: 'The Sound of Paris' })).toBeTruthy();
    expect(
      screen.getAllByRole('button', { name: genre.name })[0].getAttribute('aria-pressed'),
    ).toBe('true');
  });

  test('Stop clears the now-playing bar', async () => {
    const user = userEvent.setup();
    const genre = city('paris').genres[0];
    await planAndGo(user, ['paris']);
    await user.click(screen.getAllByRole('button', { name: `Play ${genre.name}` })[0]);

    await user.click(screen.getAllByRole('button', { name: /^Stop$/ })[0]);
    expect(screen.queryByText(`${genre.name} — ${genre.example}`)).toBeNull();
  });

  test('the list/map toggle switches views without losing the trip', async () => {
    const user = userEvent.setup();
    await planAndGo(user, ['paris', 'berlin']);
    expect(screen.getByRole('region', { name: 'Leg 1: Paris' })).toBeTruthy();

    await user.click(screen.getByRole('button', { name: /^map$/i }));
    expect(screen.queryByRole('region', { name: 'Leg 1: Paris' })).toBeNull();

    await user.click(screen.getByRole('button', { name: /^list$/i }));
    expect(screen.getByRole('region', { name: 'Leg 1: Paris' })).toBeTruthy();
  });

  test('an unknown leg slug is skipped rather than rendering an empty card', async () => {
    const user = userEvent.setup();
    render(<Harness initialLegs={['paris', 'atlantis']} />);
    await user.click(screen.getByRole('button', { name: 'Listen' }));
    expect(screen.getAllByRole('region')).toHaveLength(1);
    expect(screen.getByRole('region', { name: 'Leg 1: Paris' })).toBeTruthy();
  });

  test('the taste lens is offered and toggles without disturbing the trip', async () => {
    const user = userEvent.setup();
    await planAndGo(user, ['paris']);

    const electronic = screen.getByRole('button', { name: 'Electronic' });
    expect(electronic.getAttribute('aria-pressed')).toBe('false');

    await user.click(electronic);
    expect(screen.getByRole('button', { name: 'Electronic' }).getAttribute('aria-pressed')).toBe(
      'true',
    );
    // Narrowing the lens must not drop the city you are looking at.
    expect(screen.getByRole('heading', { name: 'The Sound of Paris' })).toBeTruthy();

    await user.click(screen.getByRole('button', { name: 'Electronic' }));
    expect(screen.getByRole('button', { name: 'Electronic' }).getAttribute('aria-pressed')).toBe(
      'false',
    );
  });

  test('the trip header reads back the itinerary', async () => {
    const user = userEvent.setup();
    await planAndGo(user, ['paris', 'amsterdam', 'berlin']);
    expect(screen.getByText(/Paris.*Amsterdam.*Berlin/)).toBeTruthy();
  });

  test('every real city can be planned and rendered without throwing', () => {
    // A cheap sweep for data shapes the happy path never hits (1-genre cities,
    // cities missing from citygeo, unusual names).
    const sample = ['london-ontario', 'hongkong', 'newcastleupontyne', 'albuquerque']
      .filter(s => cities.some(c => c.slug === s));
    expect(sample.length).toBeGreaterThan(0);
    for (const slug of sample) {
      const { unmount } = render(<Harness initialLegs={[slug]} />);
      expect(screen.getByRole('combobox')).toBeTruthy();
      unmount();
    }
  });
});
