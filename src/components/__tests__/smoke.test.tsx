// @vitest-environment jsdom
/** Every component renders without throwing given props shaped like production's. */
import { afterEach, describe, test, expect } from 'vitest';
import { cleanup, render, screen } from '@testing-library/react';
import CityCard from '../CityCard';
import ComboPlaylistView from '../ComboPlaylistView';
import GenreChip from '../GenreChip';
import ItineraryBuilder from '../ItineraryBuilder';
import NowPlayingBar from '../NowPlayingBar';
import SpotifyEmbed from '../SpotifyEmbed';
import TripCarousel from '../TripCarousel';
import {
  city,
  itineraryCities,
  parisAmsterdamBerlinStops,
  playlistIdFor,
} from './fixtures';

afterEach(cleanup);

const noop = () => {};

describe('render smoke', () => {
  test('CityCard renders a real city', () => {
    render(
      <CityCard city={city('paris')} playingUrl={null} onPlay={noop} playlistIdFor={playlistIdFor} />,
    );
    expect(screen.getByRole('heading', { name: 'Paris' })).toBeTruthy();
    expect(screen.getByText('53 genres')).toBeTruthy();
  });

  test('GenreChip renders a real CityGenre', () => {
    const genre = city('paris').genres[0];
    render(<GenreChip genre={genre} selected={false} playing={false} onSelect={noop} onPlay={noop} />);
    expect(screen.getByText(genre.name)).toBeTruthy();
    expect(screen.getByText(genre.score.toFixed(2))).toBeTruthy();
  });

  test('ComboPlaylistView renders a real trip', () => {
    const stops = parisAmsterdamBerlinStops();
    render(
      <ComboPlaylistView
        stops={stops}
        seed={7}
        playingUrl={null}
        onPlay={noop}
        onRemix={noop}
        onPlayAll={noop}
      />,
    );
    expect(screen.getAllByRole('listitem')).toHaveLength(stops.length);
  });

  test('ItineraryBuilder renders with all 314 cities and a 3-leg trip', () => {
    render(
      <ItineraryBuilder
        cities={itineraryCities}
        legs={['paris', 'amsterdam', 'berlin']}
        onChange={noop}
      />,
    );
    expect(screen.getByRole('combobox')).toBeTruthy();
    expect(screen.getByText('Paris')).toBeTruthy();
    expect(screen.getByText('Berlin')).toBeTruthy();
  });

  test('NowPlayingBar renders with a label', () => {
    render(<NowPlayingBar label={'r&b francais — KeBlack "LAISSE MOI"'} onStop={noop} />);
    expect(screen.getByText('r&b francais — KeBlack "LAISSE MOI"')).toBeTruthy();
  });

  test('SpotifyEmbed renders for a real playlist id', () => {
    render(<SpotifyEmbed playlistId={playlistIdFor('rbfrancais')} genreName="r&b francais" />);
    expect(screen.getByTitle('Spotify playlist — the sound of r&b francais')).toBeTruthy();
  });

  test('TripCarousel renders one section per leg', () => {
    render(
      <TripCarousel
        legLabels={[
          { city: 'Paris', country: 'France' },
          { city: 'Amsterdam', country: 'Netherlands' },
        ]}
      >
        {[<p key="a">leg one</p>, <p key="b">leg two</p>]}
      </TripCarousel>,
    );
    expect(screen.getByText('leg one')).toBeTruthy();
    expect(screen.getByText('leg two')).toBeTruthy();
    expect(screen.getByText(/Leg 01 of 02/)).toBeTruthy();
  });
});
