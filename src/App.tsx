import { useEffect, useMemo, useState } from 'react';
import { loadData, searchCities, type AppData } from './lib/data';
import { getProvider, type ProviderKind } from './lib/providers/MusicProvider';
import { buildTripMix } from './lib/comboPlaylist';
import { player, useNowPlaying } from './lib/audio';
import type { City } from './lib/types';

const DEMO_TRIP = ['paris', 'amsterdam', 'berlin'];

export default function App() {
  const [data, setData] = useState<AppData | null>(null);
  const [legs, setLegs] = useState<string[]>([]);
  const [seed, setSeed] = useState(1);
  const [query, setQuery] = useState('');
  const playingUrl = useNowPlaying();

  useEffect(() => {
    loadData().then(setData).catch(err => console.error('data load failed', err));
  }, []);

  const providerKind: ProviderKind =
    new URLSearchParams(window.location.search).get('provider') === 'deezer' ? 'deezer' : 'local';
  const provider = useMemo(() => (data ? getProvider(data, providerKind) : null), [data, providerKind]);
  const legCities = useMemo(
    () => (data ? legs.map(s => data.cityBySlug.get(s)).filter((c): c is City => !!c) : []),
    [data, legs],
  );
  const stops = useMemo(
    () => (data && legCities.length ? buildTripMix(legCities, data.genres, data.playlists, { seed }) : []),
    [data, legCities, seed],
  );
  const matches = useMemo(() => (data ? searchCities(data.cities, query) : []), [data, query]);

  if (!data) return <div className="p-8 text-slate-400">Loading the sounds of 314 cities…</div>;

  // ---- TEMP integration skeleton below: replaced by src/components/* at UI merge ----
  return (
    <div className="min-h-screen bg-slate-950 p-8 text-slate-100">
      <h1 className="mb-4 text-2xl font-bold">TripTape (integration skeleton)</h1>

      <div className="mb-2 flex gap-2">
        <input
          className="rounded bg-slate-800 px-3 py-1"
          placeholder="Add a city…"
          value={query}
          onChange={e => setQuery(e.target.value)}
        />
        <button className="rounded bg-slate-700 px-3 py-1" onClick={() => setLegs(DEMO_TRIP)}>
          Demo trip
        </button>
      </div>
      {matches.map(c => (
        <button
          key={c.slug}
          className="mr-2 rounded bg-slate-800 px-2 py-1 text-sm"
          onClick={() => { setLegs(l => [...l, c.slug]); setQuery(''); }}
        >
          + {c.name} — {c.country} · {c.genres.length}
        </button>
      ))}

      <div className="my-3">
        {legs.map((s, i) => (
          <button key={i} className="mr-2 rounded bg-indigo-900 px-2 py-1 text-sm"
            onClick={() => setLegs(l => l.filter((_, j) => j !== i))}>
            {i + 1}. {data.cityBySlug.get(s)?.name} ✕
          </button>
        ))}
      </div>

      {legCities.map(c => (
        <div key={c.slug} className="mb-4 rounded border border-slate-800 p-3">
          <div className="font-semibold">{c.name}, {c.country}</div>
          {c.genres.slice(0, 6).map(g => (
            <button key={g.slug} className="mr-2 text-sm" style={{ color: g.color }}
              onClick={() => player.toggle(g.previewUrl)}>
              {playingUrl === g.previewUrl ? '⏸' : '▶'} {g.name} ({g.score})
            </button>
          ))}
          {provider?.playlistForGenre(c.genres[0].slug) && (
            <iframe
              title={`sound of ${c.genres[0].name}`}
              src={`https://open.spotify.com/embed/playlist/${provider.playlistForGenre(c.genres[0].slug)}`}
              width="100%" height={152} style={{ borderRadius: 12, border: 0, marginTop: 8 }}
              allow="autoplay; clipboard-write; encrypted-media; fullscreen; picture-in-picture"
            />
          )}
        </div>
      ))}

      {stops.length > 0 && (
        <div className="rounded border border-slate-800 p-3">
          <div className="mb-2 font-semibold">
            Trip Mix · seed {seed}
            <button className="ml-3 rounded bg-slate-700 px-2" onClick={() => setSeed(s => s + 1)}>🎲 remix</button>
            <button className="ml-2 rounded bg-slate-700 px-2" onClick={() => player.playAll(stops.map(s => s.genre.previewUrl))}>▶ play trip</button>
          </div>
          {stops.map((s, i) => (
            <div key={i} className="text-sm">
              {i + 1}. [{s.cityName}] {s.isBridge ? '⌁ ' : ''}
              <button style={{ color: s.genre.color }} onClick={() => player.toggle(s.genre.previewUrl)}>
                {playingUrl === s.genre.previewUrl ? '⏸' : '▶'} {s.genre.name}
              </button>
            </div>
          ))}
        </div>
      )}
      {playingUrl && (
        <button className="fixed bottom-4 right-4 rounded bg-rose-800 px-3 py-1" onClick={() => player.stop()}>
          ⏹ stop
        </button>
      )}
    </div>
  );
}
