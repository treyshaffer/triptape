import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { loadData, type AppData } from './lib/data';
import { getProvider, type ProviderKind } from './lib/providers/MusicProvider';
import { buildTripMix } from './lib/comboPlaylist';
import { player, useNowPlaying } from './lib/audio';
import type { City, CityGenre, TripStop } from './lib/types';
import TripTape from './components/TripTape';
import { SUPER_GENRES } from './lib/superGenres';

/**
 * Wiring only: load the data, hand the engine's seams to the UI.
 *
 * NOTE for the integrator — this replaced the earlier all-sections layout. The
 * product is now the landing page (search → Go → the cities), so App just
 * mounts TripTape. TripMap / ComboPlaylistView / StopTracks are still built and
 * exercised in DevGallery; they are off the main flow, not deleted.
 */
export default function App() {
  const [data, setData] = useState<AppData | null>(null);
  const [legs, setLegs] = useState<string[]>([]);
  /** Taste Lens: super-genre ids. Empty means no lens, i.e. unfiltered. */
  const [lens, setLens] = useState<string[]>([]);
  const playingUrl = useNowPlaying();

  useEffect(() => {
    loadData().then(setData).catch(err => console.error('data load failed', err));
  }, []);

  const providerKind: ProviderKind =
    new URLSearchParams(window.location.search).get('provider') === 'deezer' ? 'deezer' : 'local';
  const provider = useMemo(
    () => (data ? getProvider(data, providerKind) : null),
    [data, providerKind],
  );

  /**
   * "The Sound of <city>" — a city card is just a one-leg trip mix.
   * Cached so the list keeps a stable running order between renders (the
   * sampler is seeded, but re-deriving it on every render would still churn
   * the array identity and restart the playlist rows).
   */
  const cacheRef = useRef(new Map<string, TripStop[]>());
  const lensKey = lens.join(',');
  const cityMixFor = useCallback(
    (city: City): TripStop[] => {
      if (!data) return [];
      const cache = cacheRef.current;
      // Keyed by lens too: the same city under a different lens is a different
      // mix, and reusing the cached one is how a lens silently does nothing.
      const key = `${city.slug}|${lensKey}`;
      let mix = cache.get(key);
      if (!mix) {
        mix = buildTripMix([city], data.genres, data.playlists, {
          seed: 1,
          perLegLimit: 8,
          lens,
          supers: data.supers,
        });
        cache.set(key, mix);
      }
      return mix;
    },
    [data, lens, lensKey],
  );

  // A new dataset invalidates every cached sampler.
  useEffect(() => {
    cacheRef.current = new Map();
  }, [data]);

  /**
   * A genre is dimmed when a lens is active and it falls outside it. Computed
   * here because App is what holds `supers`; the components take a predicate.
   */
  const isDimmed = useCallback(
    (genre: CityGenre) => lens.length > 0 && !lens.includes(data?.supers[genre.slug] ?? ''),
    [lens, data],
  );

  if (!data) {
    return (
      <div className="grid min-h-screen place-items-center bg-white text-slate-400">
        Loading the sounds of 314 cities…
      </div>
    );
  }

  const genrePlaylist = (genre: CityGenre) => ({
    playlistId: provider?.playlistForGenre(genre.slug) ?? null,
    label: `the sound of ${genre.name}`,
  });

  return (
    <TripTape
      cities={data.cities}
      geo={data.geo}
      legs={legs}
      onLegsChange={setLegs}
      playingUrl={playingUrl}
      onPlay={url => player.toggle(url)}
      genrePlaylist={genrePlaylist}
      lenses={SUPER_GENRES}
      lens={lens}
      onLensChange={setLens}
      isDimmed={isDimmed}
      cityMixFor={cityMixFor}
      onPlayCityMix={(city: City) =>
        player.playAll(cityMixFor(city).map(s => s.genre.previewUrl))
      }
    />
  );
}
