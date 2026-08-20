// @vitest-environment jsdom
/** Every component renders without throwing given props shaped like production's. */
import { afterEach, beforeAll, describe, test, expect } from 'vitest';
import { cleanup, render, screen } from '@testing-library/react';
import CityCard from '../CityCard';
import ComboPlaylistView from '../ComboPlaylistView';
import GenreChip from '../GenreChip';
import ItineraryBuilder from '../ItineraryBuilder';
import NowPlayingBar from '../NowPlayingBar';
import SpotifyEmbed from '../SpotifyEmbed';
import TripCarousel from '../TripCarousel';
import TripTape from '../TripTape';
import {
  cardProps,
  cities,
  city,
  cityMixFor,
  genrePlaylistFor,
  geo,
  itineraryCities,
  parisAmsterdamBerlinStops,
  soundOf,
} from './fixtures';

afterEach(cleanup);

// jsdom ships no scrolling and no media pipeline; every real browser has both.
beforeAll(() => {
  Element.prototype.scrollTo = function scrollTo() {};
  Element.prototype.scrollIntoView = function scrollIntoView() {};
  HTMLMediaElement.prototype.play = function play() {
    return Promise.resolve();
  };
  HTMLMediaElement.prototype.pause = function pause() {};
});

const noop = () => {};

describe('render smoke', () => {
  test('CityCard renders a real city with its one playlist', () => {
    const paris = city('paris');
    render(<CityCard {...cardProps(paris, noop)} />);
    expect(screen.getByRole('heading', { name: 'Paris' })).toBeTruthy();
    expect(screen.getByText('France')).toBeTruthy();
    expect(screen.getByRole('heading', { name: 'The Sound of Paris' })).toBeTruthy();
  });

  test('GenreChip renders a real CityGenre', () => {
    const genre = city('paris').genres[0];
    render(<GenreChip genre={genre} selected={false} playing={false} onSelect={noop} />);
    expect(screen.getByRole('button', { name: genre.name })).toBeTruthy();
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
    render(<SpotifyEmbed playlistId={soundOf['rbfrancais']} genreName="r&b francais" />);
    expect(screen.getByTitle('Spotify playlist — r&b francais')).toBeTruthy();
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
    expect(screen.getByText('01 / 02')).toBeTruthy();
  });

  test('TripTape renders the landing state with the real city list', () => {
    render(
      <TripTape
        cities={cities}
        geo={geo}
        cityMixFor={cityMixFor}
        onPlayCityMix={noop}
        genrePlaylist={genrePlaylistFor}
        playingUrl={null}
        onPlay={noop}
        legs={[]}
        onLegsChange={noop}
        lenses={[{ id: 'electronic', label: 'Electronic' }]}
        lens={[]}
        onLensChange={noop}
      />,
    );
    expect(screen.getByRole('heading', { name: 'TripTape' })).toBeTruthy();
    expect(screen.getByRole('combobox')).toBeTruthy();
    // Nothing preloaded: no trip, so no Go.
    expect(screen.queryByRole('button', { name: 'Listen' })).toBeNull();
  });
});
