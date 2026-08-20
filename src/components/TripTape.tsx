import { useEffect, useMemo, useRef, useState } from 'react';
import type { City } from '../lib/types';
import ItineraryBuilder from './ItineraryBuilder';
import TripCarousel from './TripCarousel';
import CityCard from './CityCard';
import NowPlayingBar from './NowPlayingBar';

export interface TripTapeProps {
  cities: City[];
  /**
   * A city's ONE playlist. Engine-owned seam — today it resolves to the "Sound
   * of X" for the city's top genre that has a playlist; when the real
   * sound-of-a-city playlist lands, only this function changes.
   */
  cityPlaylist(city: City): { playlistId: string | null; label: string };
}

/**
 * The app. Two states, nothing preloaded:
 *   plan — one search box, add cities, press Go
 *   trip — the cities you picked, one playlist each
 */
export default function TripTape({ cities, cityPlaylist }: TripTapeProps) {
  const [legs, setLegs] = useState<string[]>([]);
  const [started, setStarted] = useState(false);
  const [playingUrl, setPlayingUrl] = useState<string | null>(null);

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

  const nowPlaying = useMemo(() => {
    if (!playingUrl) return null;
    for (const city of stops) {
      const g = city.genres.find(x => x.previewUrl === playingUrl);
      if (g) return `${g.name} — ${g.example ?? city.name}`;
    }
    return 'Preview';
  }, [playingUrl, stops]);

  // Previews are played here rather than in lib/audio so the UI layer stays
  // self-contained; swap this for the shared player when the engine lands one.
  const audioRef = useRef<HTMLAudioElement | null>(null);

  useEffect(() => {
    const a = (audioRef.current ??= new Audio());
    const onEnd = () => setPlayingUrl(null);
    a.addEventListener('ended', onEnd);
    return () => {
      a.removeEventListener('ended', onEnd);
      a.pause();
    };
  }, []);

  useEffect(() => {
    const a = (audioRef.current ??= new Audio());
    if (playingUrl) {
      a.src = playingUrl;
      void a.play().catch(() => undefined);
    } else {
      a.pause();
    }
  }, [playingUrl]);

  // Leaving the trip should not leave a preview playing behind you.
  function edit() {
    setStarted(false);
    setPlayingUrl(null);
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

          <ItineraryBuilder cities={options} legs={legs} onChange={setLegs} />

          {legs.length > 0 && (
            <div className="mt-10 text-center">
              <button
                type="button"
                onClick={() => setStarted(true)}
                className="cursor-pointer rounded-full bg-slate-900 px-10 py-3 text-base font-medium text-white transition duration-200 hover:bg-slate-700"
              >
                Go
              </button>
            </div>
          )}
        </main>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-white">
      <header className="border-b border-slate-100">
        <div className="mx-auto flex max-w-3xl flex-wrap items-center gap-x-4 gap-y-1 px-6 py-4">
          <span className="font-semibold tracking-tight text-slate-900">TripTape</span>
          <p className="min-w-0 flex-1 truncate text-sm text-slate-400">
            {stops.map(c => c.name).join(' → ')}
          </p>
          <button
            type="button"
            onClick={edit}
            className="shrink-0 cursor-pointer text-sm text-slate-400 transition duration-200 hover:text-slate-900"
          >
            Edit trip
          </button>
        </div>
      </header>

      <main className="mx-auto max-w-3xl px-6 pt-10 pb-32">
        <TripCarousel legLabels={stops.map(c => ({ city: c.name, country: c.country }))}>
          {stops.map(city => {
            const { playlistId, label } = cityPlaylist(city);
            return (
              <CityCard
                key={city.slug}
                city={city}
                playlistId={playlistId}
                playlistLabel={label}
                playingUrl={playingUrl}
                onPlay={setPlayingUrl}
              />
            );
          })}
        </TripCarousel>
      </main>

      <NowPlayingBar label={nowPlaying} onStop={() => setPlayingUrl(null)} />
    </div>
  );
}
