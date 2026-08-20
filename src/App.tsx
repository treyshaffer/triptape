import { useCallback, useEffect, useMemo, useState } from 'react';
import { useTripState } from './state/tripState';
import { legColor } from './ui';
import { loadCityTape, loadData, loadLandOutline, searchCities, type AppData, type LandOutline } from './lib/data';
import { cityTapeFromGenres } from './lib/cityTape.ts';
import { getProvider, type ProviderKind } from './lib/providers/MusicProvider';
import { buildTripMix } from './lib/comboPlaylist';
import { buildJourney } from './lib/journey';
import { SUPER_GENRES } from './lib/superGenres';
import { buildTripTape, type TripTapeEntry } from './lib/tripTape';
import { player, useNowPlaying, usePlayerState } from './lib/audio';
import type { City, CityTape, TripStop } from './lib/types';
import ItineraryBuilder from './components/ItineraryBuilder';
import LensPicker from './components/LensPicker';
import TripCarousel from './components/TripCarousel';
import CityCard from './components/CityCard';
import ComboPlaylistView from './components/ComboPlaylistView';
import JourneyView from './components/JourneyView';
import TripMap from './components/TripMap';
import TripTapeView from './components/TripTapeView';
import WorldMap from './components/WorldMap';
import NowPlayingBar from './components/NowPlayingBar';

export default function App() {
  const [data, setData] = useState<AppData | null>(null);
  // Trip state (legs/seed/lens/view) is unified in one reducer with URL sync —
  // see src/state/tripState.ts. Everything below reads state and dispatches.
  const { state: trip, dispatch } = useTripState();
  const { legs, seed, lens, view: tripView } = trip;
  const [tapes, setTapes] = useState<Map<string, CityTape | null>>(new Map());
  const [land, setLand] = useState<LandOutline | null>(null);
  const playingUrl = useNowPlaying();
  const playerState = usePlayerState();

  useEffect(() => {
    loadData().then(setData).catch(err => console.error('data load failed', err));
    loadLandOutline().then(setLand).catch(err => console.error('land outline failed to load', err));
  }, []);

  // Drop URL-supplied legs that don't exist in the dataset (ghost chips otherwise).
  useEffect(() => {
    if (data) dispatch({ type: 'sanitize-legs', known: new Set(data.cityBySlug.keys()) });
  }, [data, dispatch]);

  useEffect(() => {
    let alive = true;
    Promise.all(
      legs.map(async slug => {
        // A generated tape wins; otherwise fall back to a tape built from the
        // city's own genre previews, so every city has one. loadCityTape
        // returns null when a tape's signed Deezer urls have expired.
        const generated = await loadCityTape(slug);
        const city = data?.cityBySlug.get(slug);
        const fallback = city ? cityTapeFromGenres(city) : null;
        // An empty tape would render an empty panel; null lets CityCard show
        // the Spotify playlist tab instead.
        return [slug, generated ?? (fallback?.tracks.length ? fallback : null)] as const;
      }),
    ).then(entries => {
      if (alive) setTapes(new Map(entries));
    });
    return () => { alive = false; };
  }, [legs, data]);

  const providerKind: ProviderKind = useMemo(
    () => (new URLSearchParams(window.location.search).get('provider') === 'deezer' ? 'deezer' : 'local'),
    [],
  );
  const provider = useMemo(() => (data ? getProvider(data, providerKind) : null), [data, providerKind]);
  const loadTracks = useCallback(
    (slug: string) => provider!.tracksForGenre(slug, 5),
    [provider],
  );

  const searchItinerary = useCallback(
    (q: string) =>
      data
        ? searchCities(data.cities, q).map(c => ({ slug: c.slug, name: c.name, country: c.country, genreCount: c.genres.length }))
        : [],
    [data],
  );
  const itineraryCities = useMemo(
    () => data?.cities.map(c => ({ slug: c.slug, name: c.name, country: c.country, genreCount: c.genres.length })) ?? [],
    [data],
  );
  const legCities = useMemo(
    () => (data ? legs.map(s => data.cityBySlug.get(s)).filter((c): c is City => !!c) : []),
    [data, legs],
  );
  const stops = useMemo(
    () => (data && legCities.length ? buildTripMix(legCities, data.genres, data.playlists, { seed, lens, supers: data.supers }) : []),
    [data, legCities, seed, lens],
  );
  const journey = useMemo(
    () =>
      data && legCities.length && tripView === 'journey'
        ? buildJourney(legCities, data.genres, data.playlists, data.supers, { seed, lens, supers: data.supers })
        : [],
    [data, legCities, seed, lens, tripView],
  );
  const superLabelOf = useMemo(() => {
    const labels = new Map(SUPER_GENRES.map(s => [s.id, s.label]));
    return (slug: string) => labels.get(data?.supers[slug] ?? '') ?? 'other';
  }, [data]);
  const tripTape = useMemo(
    () => (data && legCities.length ? buildTripTape(legCities, tapes, data.genres, { seed }) : []),
    [data, legCities, tapes, seed],
  );
  const entryMeta = useCallback((e: TripTapeEntry) => ({
    title: e.track.title,
    subtitle: `${e.track.artist} · ${e.cityName}`,
    cover: e.track.cover,
    color: data?.genres[e.track.genreSlug]?.color,
  }), [data]);

  /** "The Sound of <city>" sampler radio — a city is just a one-leg trip mix. */
  const playCitySampler = useCallback(
    (city: City) => {
      if (!data) return;
      player.playAll(
        buildTripMix([city], data.genres, data.playlists, { seed, perLegLimit: 8 }).map(s => s.genre.previewUrl),
      );
    },
    [data, seed],
  );

  /** "The Sound of <city>" samplers — each city card is a one-leg trip mix. */
  const cityMixes = useMemo(() => {
    const m = new Map<string, TripStop[]>();
    if (data) for (const c of legCities) m.set(c.slug, buildTripMix([c], data.genres, data.playlists, { seed, perLegLimit: 8 }));
    return m;
  }, [data, legCities, seed]);
  useEffect(() => {
    if (!data) return;
    const genreByUrl = new Map(
      Object.values(data.genres).filter(g => g.previewUrl).map(g => [g.previewUrl, g]),
    );
    const tapeTrackByUrl = new Map(
      [...tapes.values()].flatMap(t => t?.tracks ?? []).map(t => [t.previewUrl, t]),
    );
    player.setResolver(url => {
      const track = tapeTrackByUrl.get(url);
      if (track) {
        return {
          title: track.title,
          subtitle: track.artist,
          cover: track.cover,
          color: data.genres[track.genreSlug]?.color,
        };
      }
      const g = genreByUrl.get(url);
      if (g) return { title: g.name, subtitle: g.example ?? undefined, color: g.color };
      return null;
    });
  }, [data, tapes]);

  if (!data) {
    return (
      <div className="grid min-h-screen place-items-center bg-slate-950 text-slate-400">
        Loading the sounds of 314 cities…
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-slate-950 pb-24 text-slate-100">
      {/* Slim sticky navbar: brand + the live trip (leg-colored, in order) + edit shortcut.
          Mirrors the NowPlayingBar's translucent treatment so the app is framed top and bottom. */}
      <header className="sticky top-0 z-30 border-b border-slate-800/60 bg-slate-900/80 backdrop-blur">
        <div className="mx-auto flex max-w-5xl flex-wrap items-center gap-x-6 gap-y-1 px-6 py-3">
          <h1 className="text-xl font-bold tracking-tight">TripTape</h1>
          {legCities.length > 0 ? (
            <nav aria-label="Current trip" className="ml-auto flex min-w-0 items-center gap-3">
              <p className="truncate text-sm">
                {legCities.map((c, i) => (
                  <span key={c.slug}>
                    {i > 0 && (
                      <span className="mx-1.5 text-slate-600" aria-hidden="true">→</span>
                    )}
                    <span className="font-medium" style={{ color: legColor(i) }}>{c.name}</span>
                  </span>
                ))}
              </p>
              <button
                type="button"
                onClick={() => document.getElementById('itinerary')?.scrollIntoView({ behavior: 'smooth' })}
                className="shrink-0 cursor-pointer rounded-full border border-slate-700 px-3 py-1 text-xs font-medium text-slate-400 transition duration-200 hover:border-slate-500 hover:text-slate-200"
              >
                Edit trip
              </button>
            </nav>
          ) : (
            <p className="ml-auto hidden truncate text-sm text-slate-500 sm:block">
              Hear your trip before you take it — soundtracks built from what locals actually listen to.
            </p>
          )}
        </div>
      </header>

      <main className="mx-auto max-w-5xl space-y-8 px-6 pt-8">
        <div id="itinerary" className="scroll-mt-16">
          <ItineraryBuilder cities={itineraryCities} search={searchItinerary} legs={legs} onChange={legs => dispatch({ type: 'set-legs', legs })} />
        </div>

        <LensPicker supers={SUPER_GENRES} selected={lens} onChange={lens => dispatch({ type: 'set-lens', lens })} />

        <WorldMap
          cities={data.cities}
          geo={data.geo}
          land={land}
          playingUrl={playingUrl}
          onListen={playCitySampler}
          onAddToTrip={slug => dispatch({ type: 'add-city', slug })}
        />

        {legCities.length > 0 && (
          <TripCarousel legLabels={legCities.map(c => ({ city: c.name, country: c.country }))}>
            {legCities.map(c => (
              <CityCard
                key={c.slug}
                city={c}
                playingUrl={playingUrl}
                onPlay={url => player.toggle(url)}
                playlistIdFor={slug => provider?.playlistForGenre(slug) ?? null}
                cityMix={cityMixes.get(c.slug) ?? []}
                onPlayCityMix={() =>
                  player.playAll((cityMixes.get(c.slug) ?? []).map(s => s.genre.previewUrl))
                }
                tape={tapes.get(c.slug) ?? null}
                onPlayTape={() =>
                  player.playAll((tapes.get(c.slug)?.tracks ?? []).map(t => t.previewUrl))
                }
              />
            ))}
          </TripCarousel>
        )}

        {tripTape.length > 0 && (
          <TripTapeView
            entries={tripTape}
            seed={seed}
            playingUrl={playingUrl}
            onPlay={e => player.toggle(e.track.previewUrl === playingUrl ? null : e.track.previewUrl, entryMeta(e))}
            onPlayAll={() => player.playAll(tripTape.map(e => ({ url: e.track.previewUrl, meta: entryMeta(e) })))}
            onRemix={() => dispatch({ type: 'remix' })}
          />
        )}

        {stops.length > 0 && (
          <TripMap
            stops={stops}
            genres={data.genres}
            playingUrl={playingUrl}
            onPlay={url => player.toggle(url)}
          />
        )}

        {stops.length > 0 && (
          <div className="flex justify-end">
            <div className="flex gap-1 rounded-full border border-slate-800 bg-slate-950/50 p-0.5 text-[10px] font-semibold tracking-wide uppercase">
              {(['mix', 'journey'] as const).map(v => (
                <button
                  key={v}
                  type="button"
                  onClick={() => dispatch({ type: 'set-view', view: v })}
                  className={`cursor-pointer rounded-full px-2.5 py-1 transition duration-200 ${
                    tripView === v ? 'bg-slate-700 text-slate-100' : 'text-slate-500 hover:text-slate-300'
                  }`}
                >
                  {v === 'mix' ? 'Mix' : 'Journey'}
                </button>
              ))}
            </div>
          </div>
        )}

        {tripView === 'journey' && journey.length > 0 && (
          <JourneyView
            items={journey}
            seed={seed}
            playingUrl={playingUrl}
            onPlay={url => player.toggle(url)}
            onPlayAll={() =>
              player.playAll(
                journey.map(i => (i.kind === 'stop' ? i.stop.genre.previewUrl : i.transit.previewUrl)),
              )
            }
            onRemix={() => dispatch({ type: 'remix' })}
            cityName={slug => data.cityBySlug.get(slug)?.name ?? slug}
            superLabel={superLabelOf}
          />
        )}

        {tripView === 'mix' && stops.length > 0 && (
          <ComboPlaylistView
            stops={stops}
            seed={seed}
            playingUrl={playingUrl}
            onPlay={url => player.toggle(url)}
            onRemix={() => dispatch({ type: 'remix' })}
            onPlayAll={() => player.playAll(stops.map(s => s.genre.previewUrl))}
            loadTracks={provider ? loadTracks : undefined}
          />
        )}
      </main>

      <NowPlayingBar
        state={playerState}
        onPauseResume={() => player.pauseResume()}
        onStop={() => player.stop()}
      />
    </div>
  );
}
