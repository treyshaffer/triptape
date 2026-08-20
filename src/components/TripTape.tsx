import { useMemo, useState } from 'react';
import type { City, CityGenre, TripStop } from '../lib/types';
import type { PlaylistTarget } from './CityCard';
import ItineraryBuilder from './ItineraryBuilder';
import TripCarousel from './TripCarousel';
import CityCard from './CityCard';
import WorldMap from './WorldMap';
import Drawer from './Drawer';
import NowPlayingBar from './NowPlayingBar';

export interface TripTapeProps {
  cities: City[];
  /** slug -> lat/lon, from the geo pipeline. Cities missing here skip the map. */
  geo: Record<string, { lat: number; lon: number }>;
  /** The city's own playlist. Engine-owned seam. */
  cityPlaylist(city: City): PlaylistTarget;
  /** One genre's playlist, for when a tag is selected. */
  genrePlaylist(genre: CityGenre): PlaylistTarget;
  /** "The Sound of <city>" sampler for a city, if the engine has one. */
  cityMixFor?(city: City): TripStop[];
  onPlayCityMix?(city: City): void;
  playingUrl: string | null;
  onPlay(url: string | null): void;
  /** Lifted so the map can add cities without leaving the map. */
  legs: string[];
  onLegsChange(legs: string[]): void;
}

type View = 'list' | 'map';

/**
 * The app. Two screens, nothing preloaded:
 *   plan — one search box, add cities, press Listen
 *   trip — the cities you picked, as a list or on the map
 */
export default function TripTape({
  cities,
  geo,
  cityPlaylist,
  genrePlaylist,
  cityMixFor,
  onPlayCityMix,
  playingUrl,
  onPlay,
  legs,
  onLegsChange,
}: TripTapeProps) {
  const [started, setStarted] = useState(false);
  const [view, setView] = useState<View>('list');
  const [openSlug, setOpenSlug] = useState<string | null>(null);

  const bySlug = useMemo(() => new Map(cities.map(c => [c.slug, c])), [cities]);

  const options = useMemo(
    () =>
      cities.map(c => ({
        slug: c.slug,
        name: c.name,
        country: c.country,
        genreCount: c.genres.length,
      })),
    [cities],
  );

  const stops = useMemo(
    () => legs.map(s => bySlug.get(s)).filter((c): c is City => Boolean(c)),
    [legs, bySlug],
  );

  const openCity = openSlug ? (bySlug.get(openSlug) ?? null) : null;

  const nowPlaying = useMemo(() => {
    if (!playingUrl) return null;
    // Search every city, not just the trip: the map can play a city you have
    // not added yet.
    for (const city of cities) {
      const g = city.genres.find(x => x.previewUrl === playingUrl);
      if (g) return `${g.name}${g.example ? ` — ${g.example}` : ''}`;
    }
    return 'preview';
  }, [playingUrl, cities]);

  function card(city: City) {
    return (
      <CityCard
        city={city}
        cityPlaylist={cityPlaylist(city)}
        genrePlaylist={genrePlaylist}
        playingUrl={playingUrl}
        onPlay={onPlay}
        cityMix={cityMixFor?.(city)}
        onPlayCityMix={onPlayCityMix ? () => onPlayCityMix(city) : undefined}
      />
    );
  }

  if (!started) {
    return (
      <div className="flex min-h-screen flex-col bg-white">
        <main className="mx-auto flex w-full max-w-xl flex-1 flex-col justify-center px-6 pb-24">
          <h1 className="text-center text-5xl font-semibold tracking-tight text-slate-900">
            TripTape
          </h1>
          <p className="mt-3 mb-10 text-center text-slate-400">
            Every city has a sound. Build the trip, hear it.
          </p>

          <ItineraryBuilder cities={options} legs={legs} onChange={onLegsChange} />

          {legs.length > 0 && (
            <div className="mt-10 text-center">
              <button
                type="button"
                onClick={() => setStarted(true)}
                className="cursor-pointer rounded-full bg-slate-900 px-10 py-3 text-base font-medium text-white transition duration-200 hover:bg-slate-700"
              >
                Listen
              </button>
            </div>
          )}
        </main>
      </div>
    );
  }

  const tab = (v: View) =>
    `cursor-pointer rounded-full px-3.5 py-1 text-sm transition duration-200 ${
      view === v ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-500 hover:text-slate-900'
    }`;

  return (
    <div className="min-h-screen bg-white">
      <header className="border-b border-slate-100">
        <div className="mx-auto flex max-w-5xl flex-wrap items-center gap-x-4 gap-y-2 px-6 py-4">
          <span className="font-semibold tracking-tight text-slate-900">TripTape</span>
          <p className="min-w-0 flex-1 truncate text-sm text-slate-400">
            {stops.map(c => c.name).join(' → ')}
          </p>

          <div className="flex shrink-0 gap-1 rounded-full bg-slate-100 p-1">
            <button type="button" onClick={() => setView('list')} className={tab('list')}>
              List
            </button>
            <button type="button" onClick={() => setView('map')} className={tab('map')}>
              Map
            </button>
          </div>

          <button
            type="button"
            onClick={() => {
              setStarted(false);
              setOpenSlug(null);
              onPlay(null);
            }}
            className="shrink-0 cursor-pointer text-sm text-slate-400 transition duration-200 hover:text-slate-900"
          >
            Edit trip
          </button>
        </div>
      </header>

      <main className="mx-auto max-w-5xl px-6 pt-10 pb-32">
        {view === 'list' ? (
          <div className="mx-auto max-w-3xl">
            <TripCarousel legLabels={stops.map(c => ({ city: c.name, country: c.country }))}>
              {stops.map(city => (
                <div key={city.slug}>{card(city)}</div>
              ))}
            </TripCarousel>
          </div>
        ) : (
          <WorldMap
            cities={cities}
            geo={geo}
            tripSlugs={legs}
            playingUrl={playingUrl}
            selectedSlug={openSlug}
            onSelect={c => setOpenSlug(c.slug)}
            onAddToTrip={slug => {
              if (!legs.includes(slug)) onLegsChange([...legs, slug]);
            }}
          />
        )}
      </main>

      <Drawer
        open={Boolean(openCity)}
        title={openCity?.name}
        onClose={() => setOpenSlug(null)}
      >
        {openCity && (
          <>
            {card(openCity)}
            {!legs.includes(openCity.slug) && (
              <button
                type="button"
                onClick={() => onLegsChange([...legs, openCity.slug])}
                className="mt-6 w-full cursor-pointer rounded-full border border-slate-200 py-2.5 text-sm text-slate-600 transition duration-200 hover:border-slate-900 hover:text-slate-900"
              >
                Add {openCity.name} to the trip
              </button>
            )}
          </>
        )}
      </Drawer>

      <NowPlayingBar label={nowPlaying} onStop={() => onPlay(null)} />
    </div>
  );
}
