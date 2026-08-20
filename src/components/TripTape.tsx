import { useEffect, useMemo, useRef, useState } from 'react';
import type { ReactNode } from 'react';
import type { City, CityGenre, TripStop } from '../lib/types';
import type { PlaylistTarget } from './CityCard';
import ItineraryBuilder from './ItineraryBuilder';
import TripCarousel from './TripCarousel';
import CityCard from './CityCard';
import GenrePanel from './GenrePanel';
import WorldMap from './WorldMap';
import Drawer from './Drawer';
import NowPlayingBar from './NowPlayingBar';
import LensPicker, { type Lens } from './LensPicker';
import { toggleLens } from './lens';
import { player, usePlayerState } from '../lib/audio';
import { cityColor, ink, spectrum } from './tint';
import { focusRing } from './styles';

export interface TripTapeProps {
  cities: City[];
  /** slug -> lat/lon, from the geo pipeline. Cities missing here skip the map. */
  geo: Record<string, { lat: number; lon: number }>;
  /** "The Sound of <city>" — the engine's weighted walk across its genres. */
  cityMixFor(city: City): TripStop[];
  /** Play that mix from the top, auto-advancing. */
  onPlayCityMix(city: City): void;
  /** One genre's Spotify playlist, for the tag drawer. */
  genrePlaylist(genre: CityGenre): PlaylistTarget;
  playingUrl: string | null;
  onPlay(url: string | null): void;
  /** Lifted so the map can add cities without leaving the map. */
  legs: string[];
  onLegsChange(legs: string[]): void;
  /** Taste Lens options, normally SUPER_GENRES. */
  lenses: Lens[];
  /** Active super-genre ids. Empty means no lens. */
  lens: string[];
  onLensChange(next: string[]): void;
  /** True for genres outside a non-empty lens — dims the city tags. */
  isDimmed?(genre: CityGenre): boolean;
  /** The genre's family colour, shared with the filter rail. */
  familyColor?(genre: CityGenre): string | undefined;
}

type View = 'list' | 'map';

/**
 * Height reserved for the transport bar, in rem. A constant rather than a
 * measurement: the bar is a single fixed-padding row, and over-reserving by a
 * few pixels is invisible while under-reserving hides drawer content.
 */
const TRANSPORT_REM = 4.5;

/** The drawer shows one genre, pulled out from a city card. */
interface DrawerState {
  citySlug: string;
  genreSlug: string;
}

/**
 * Content with the genre filter standing beside it.
 *
 * The rail is sticky so it stays put while a long playlist scrolls past, and
 * the content keeps its own max width so a playlist is the same measure in
 * both views.
 */
function Beside({
  rail,
  wide = false,
  children,
}: {
  rail: ReactNode;
  /** Widens the column when the mini-map shares it with the filter. */
  wide?: boolean;
  children: ReactNode;
}) {
  return (
    <div className="flex flex-col gap-8 md:flex-row md:items-start md:gap-10">
      <aside className={`md:sticky md:top-8 md:shrink-0 ${wide ? 'md:w-60' : 'md:w-40'}`}>
        {rail}
      </aside>
      <div className="min-w-0 flex-1">
        <div className="mx-auto max-w-3xl">{children}</div>
      </div>
    </div>
  );
}

/**
 * The app. Two screens, nothing preloaded:
 *   plan — one search box, add cities, press Listen
 *   trip — the cities you picked, as a list or on the map
 *
 * Audio is single-channel by construction: every preview goes through the one
 * `playingUrl` the parent owns, so starting anything stops everything else.
 * Spotify's own embed is the exception — it is an iframe we cannot pause, so
 * starting a preview remounts it (see `embedReset`).
 */
export default function TripTape({
  cities,
  geo,
  cityMixFor,
  onPlayCityMix,
  genrePlaylist,
  playingUrl,
  onPlay,
  legs,
  onLegsChange,
  lenses,
  lens,
  onLensChange,
  isDimmed,
  familyColor,
}: TripTapeProps) {
  const [started, setStarted] = useState(false);
  const [view, setView] = useState<View>('list');
  const [drawer, setDrawer] = useState<DrawerState | null>(null);
  /** Which stop the map has open. Its card renders below the map, not over it. */
  const [mapCity, setMapCity] = useState<string | null>(null);

  const bySlug = useMemo(() => new Map(cities.map(c => [c.slug, c])), [cities]);

  // Bumped whenever a preview *starts*, to silence a playing Spotify embed.
  // Only on a null -> url transition: the sampler advancing track to track
  // must not remount the iframe, or it would reload every 30 seconds.
  const [embedReset, setEmbedReset] = useState(0);
  const prevPlaying = useRef<string | null>(null);
  useEffect(() => {
    const was = prevPlaying.current;
    prevPlaying.current = playingUrl;
    if (!was && playingUrl) setEmbedReset(n => n + 1);
  }, [playingUrl]);

  const options = useMemo(
    () =>
      cities.map(c => ({
        slug: c.slug,
        name: c.name,
        country: c.country,
        genreCount: c.genres.length,
        color: cityColor(c.slug),
      })),
    [cities],
  );

  const stops = useMemo(
    () => legs.map(s => bySlug.get(s)).filter((c): c is City => Boolean(c)),
    [legs, bySlug],
  );

  const drawerCity = drawer ? (bySlug.get(drawer.citySlug) ?? null) : null;
  const drawerGenre =
    drawerCity && drawer
      ? (drawerCity.genres.find(g => g.slug === drawer.genreSlug) ?? null)
      : null;
  const openMapCity = mapCity ? (bySlug.get(mapCity) ?? null) : null;

  // playlist / cursor / volume. `playingUrl` still arrives as a prop because the
  // parent owns the seam; this is the rest of the transport the parent does not
  // model.
  const transport = usePlayerState();

  /**
   * previewUrl -> how to name it. Built over every city, not just the trip: the
   * map can play a city you have not added yet, and the queue has to be able to
   * label whatever the radio is holding.
   */
  const describe = useMemo(() => {
    const byUrl = new Map<string, { label: string; sublabel: string; color: string }>();
    for (const city of cities) {
      for (const g of city.genres) {
        if (!g.previewUrl || byUrl.has(g.previewUrl)) continue;
        byUrl.set(g.previewUrl, {
          label: `${g.name}${g.example ? ` — ${g.example}` : ''}`,
          sublabel: `${city.name} · ${city.country}`,
          color: ink(g.color),
        });
      }
    }
    return byUrl;
  }, [cities]);

  const nowPlaying = playingUrl
    ? (describe.get(playingUrl) ?? { label: 'preview', sublabel: undefined, color: undefined })
    : null;

  // The radio playlist, named for the queue view.
  const queue = useMemo(
    () =>
      transport.playlist.map(url => ({
        url,
        label: describe.get(url)?.label ?? 'preview',
        sublabel: describe.get(url)?.sublabel,
        color: describe.get(url)?.color,
      })),
    [transport.playlist, describe],
  );

  /** Nothing playing means nothing to reserve space for. */
  const inset = playingUrl ? TRANSPORT_REM : 0;

  /** Tag click: open the genre on its own and start its preview. */
  function openGenre(city: City, genre: CityGenre) {
    setDrawer({ citySlug: city.slug, genreSlug: genre.slug });
    onPlay(genre.previewUrl);
  }

  function closeDrawer() {
    setDrawer(null);
    onPlay(null);
  }

  const worldMap = (
    <WorldMap
      cities={cities}
      geo={geo}
      tripSlugs={legs}
      playingUrl={playingUrl}
      selectedSlug={mapCity}
      compact={Boolean(mapCity)}
      onSelect={c => {
        // A new stop replaces whatever the drawer was showing — otherwise you
        // are looking at two cities at once.
        setDrawer(null);
        // Re-clicking the open stop closes it and gives the map back.
        setMapCity(prev => (prev === c.slug ? null : c.slug));
      }}
      onAddToTrip={slug => {
        if (!legs.includes(slug)) onLegsChange([...legs, slug]);
      }}
    />
  );

  const railEl = (
    <LensPicker
      layout="rail"
      lenses={lenses}
      selected={lens}
      onToggle={id => onLensChange(toggleLens(lens, id))}
      onClear={() => onLensChange([])}
    />
  );

  function cityCard(city: City) {
    return (
      <CityCard
        city={city}
        cityMix={cityMixFor(city)}
        onPlayCityMix={() => onPlayCityMix(city)}
        playingUrl={playingUrl}
        onPlay={onPlay}
        onOpenGenre={genre => openGenre(city, genre)}
        openGenreSlug={drawer?.citySlug === city.slug ? drawer.genreSlug : null}
        isDimmed={isDimmed}
        familyColor={familyColor}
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
                className={`cursor-pointer rounded-full bg-slate-900 px-10 py-3 text-base font-medium text-white transition duration-200 hover:bg-slate-700 ${focusRing}`}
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
              setDrawer(null);
              setMapCity(null);
              onPlay(null);
            }}
            className={`shrink-0 cursor-pointer rounded-full px-2 py-1 text-sm text-slate-400 transition duration-200 hover:text-slate-900 ${focusRing}`}
          >
            Edit trip
          </button>
        </div>
      </header>

      {/* The panel overlays the right edge on desktop, so the page steps aside
          rather than letting the drawer sit on top of the city you opened. */}
      <main
        className={`mx-auto max-w-6xl px-6 pt-10 pb-32 transition-[padding] duration-200 ${
          drawerGenre ? 'md:pr-[27rem]' : ''
        }`}
      >
        {view === 'list' ? (
          <Beside rail={railEl}>
            <TripCarousel
              legLabels={stops.map(c => ({
                city: c.name,
                country: c.country,
                color: cityColor(c.slug),
              }))}
            >
              {stops.map(city => (
                <div key={city.slug}>{cityCard(city)}</div>
              ))}
            </TripCarousel>
          </Beside>
        ) : (
          <>
            {/*
             * Two states, and the selection itself decides which.
             *
             * Nothing open: the map is the page — full width, because looking
             * at the whole trip is the only thing to do here.
             *
             * A stop open: the map folds into the left column above the filter,
             * where it becomes a place marker rather than the subject, and the
             * playlist takes the main column. Re-clicking the open stop, or
             * "Show whole trip", unfolds it again.
             */}
            {openMapCity ? (
              <Beside
                wide
                rail={
                  <div className="space-y-4">
                    {worldMap}
                    <button
                      type="button"
                      onClick={() => setMapCity(null)}
                      className={`cursor-pointer rounded-full px-2 py-1 text-xs text-slate-500 transition duration-200 hover:text-slate-900 ${focusRing}`}
                    >
                      ← Show whole trip
                    </button>
                    {railEl}
                  </div>
                }
              >
                {/* Keyed on the slug so switching stops re-runs the fade rather
                    than swapping the text under you. */}
                <div
                  key={openMapCity.slug}
                  className="motion-safe:animate-[fade-in_180ms_ease-out]"
                >
                  {cityCard(openMapCity)}
                </div>
              </Beside>
            ) : (
              <>
                {worldMap}
                <div className="mt-8">
                  <Beside rail={railEl}>
                    <p className="py-10 text-center text-sm text-slate-400">
                      Pick a stop on the map to hear it.
                    </p>
                  </Beside>
                </div>
              </>
            )}
          </>
        )}
      </main>

      <Drawer
        open={Boolean(drawerGenre)}
        title={drawerGenre?.name}
        onClose={closeDrawer}
        bottomInset={inset}
        accent={drawerGenre ? spectrum([drawerGenre.color]) : undefined}
      >
        {drawerCity && drawerGenre && (
          <GenrePanel
            genre={drawerGenre}
            cityName={drawerCity.name}
            playlist={genrePlaylist(drawerGenre)}
            playingUrl={playingUrl}
            onPlay={onPlay}
            resetToken={embedReset}
          />
        )}
      </Drawer>

      <NowPlayingBar
        label={nowPlaying?.label ?? null}
        sublabel={nowPlaying?.sublabel}
        color={nowPlaying?.color}
        // The singleton element, so the bar scrubs the audio that is actually
        // playing instead of keeping a second copy of the transport state.
        audio={player.element}
        onStop={() => onPlay(null)}
        onPrevious={() => player.previous()}
        onNext={() => player.next()}
        canPrevious={transport.index > 0}
        canNext={player.hasNext}
        queue={queue}
        queueIndex={transport.index}
        onPlayQueueItem={i => player.playAt(i)}
        volume={transport.volume}
        muted={transport.muted}
        onVolumeChange={v => player.setVolume(v)}
        onToggleMuted={() => player.toggleMuted()}
      />
    </div>
  );
}
