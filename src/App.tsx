import { useEffect, useMemo, useState } from 'react';
import { loadData, type AppData } from './lib/data';
import { getProvider, type ProviderKind } from './lib/providers/MusicProvider';
import { buildTripMix } from './lib/comboPlaylist';
import { player, useNowPlaying } from './lib/audio';
import type { City, CityGenre } from './lib/types';
import TripTape from './components/TripTape';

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

  /** "The Sound of <city>" — a city card is just a one-leg trip mix. */
  const cityMixFor = useMemo(() => {
    if (!data) return undefined;
    const cache = new Map<string, ReturnType<typeof buildTripMix>>();
    return (city: City) => {
      let mix = cache.get(city.slug);
      if (!mix) {
        mix = buildTripMix([city], data.genres, data.playlists, { seed: 1, perLegLimit: 8 });
        cache.set(city.slug, mix);
      }
      return mix;
    };
  }, [data]);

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
      // A city's own playlist is the Sound of its most distinctive genre that
      // actually has one — see components/cityPlaylist.ts for the rule.
      cityPlaylist={city => {
        for (const g of city.genres) {
          const id = provider?.playlistForGenre(g.slug);
          if (id) return { playlistId: id, label: `the sound of ${g.name}` };
        }
        return { playlistId: null, label: `the sound of ${city.name}` };
      }}
      cityMixFor={cityMixFor}
      onPlayCityMix={city =>
        player.playAll((cityMixFor?.(city) ?? []).map(s => s.genre.previewUrl))
      }
    />
  );
}
