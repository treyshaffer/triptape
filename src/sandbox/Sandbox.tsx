/**
 * TripTape component sandbox — a second Vite entry at /sandbox.html.
 *
 * WHY IT IS ITS OWN ENTRY: several sessions are editing App.tsx and the main
 * pages at once. This page imports nothing from App/main, so it can never
 * conflict with them, and every panel is wrapped in an error boundary — a
 * component that is mid-merge shows a red card instead of blanking the page.
 *
 * Data is the real thing (public/data/*.json), not fixtures, so what you see
 * here is what the app shows.
 */
import { Component, useEffect, useMemo, useState } from 'react';
import type { ErrorInfo, ReactNode } from 'react';
import type { City, GenreInfo, Track, TripStop } from '../lib/types';
import { ink } from '../components/tint';
import { btnPrimary } from '../components/styles';
import { SUPER_GENRES } from '../lib/superGenres';
import LensPicker from '../components/LensPicker';
import { toggleLens } from '../components/lens';
import { buildTripMix } from '../lib/comboPlaylist';

import TripTape from '../components/TripTape';
import ItineraryBuilder from '../components/ItineraryBuilder';
import CityCard from '../components/CityCard';
import GenreChip from '../components/GenreChip';
import SpotifyEmbed from '../components/SpotifyEmbed';
import NowPlayingBar from '../components/NowPlayingBar';
import TripCarousel from '../components/TripCarousel';
import ComboPlaylistView from '../components/ComboPlaylistView';
import StopTracks from '../components/StopTracks';
import TripMap from '../components/TripMap';
import WorldMap from '../components/WorldMap';
import Drawer from '../components/Drawer';

// ─── data ────────────────────────────────────────────────────────────────────

interface Data {
  cities: City[];
  bySlug: Map<string, City>;
  genres: Record<string, GenreInfo>;
  playlists: Record<string, string>;
  geo: Record<string, { lat: number; lon: number }>;
}

function useData() {
  const [data, setData] = useState<Data | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let live = true;
    Promise.all([
      fetch('/data/cities.json').then(r => r.json()),
      fetch('/data/genres.json').then(r => r.json()),
      fetch('/data/playlists.json').then(r => r.json()),
      fetch('/data/citygeo.json').then(r => r.json()).catch(() => ({})),
    ])
      .then(([cities, genres, playlists, geo]) => {
        if (!live) return;
        setData({
          cities,
          bySlug: new Map((cities as City[]).map(c => [c.slug, c])),
          genres,
          playlists,
          geo,
        });
      })
      .catch(e => live && setError(String(e)));
    return () => {
      live = false;
    };
  }, []);

  return { data, error };
}

// ─── plumbing ────────────────────────────────────────────────────────────────

class Boundary extends Component<{ children: ReactNode }, { err: Error | null }> {
  state = { err: null as Error | null };
  static getDerivedStateFromError(err: Error) {
    return { err };
  }
  componentDidCatch(err: Error, info: ErrorInfo) {
    console.error('[sandbox]', err, info.componentStack);
  }
  render() {
    if (this.state.err) {
      return (
        <div className="rounded-xl border border-rose-200 bg-rose-50 p-4">
          <p className="text-sm font-medium text-rose-900">This component threw.</p>
          <p className="mt-1 font-mono text-xs break-words text-rose-700">
            {this.state.err.message}
          </p>
          <p className="mt-2 text-xs text-rose-500">
            Usually means another session is mid-edit on it. The rest of the page still works.
          </p>
        </div>
      );
    }
    return this.props.children;
  }
}

interface Spec {
  id: string;
  title: string;
  /** One line: what it is, in product terms. */
  blurb: string;
  /** Set when this panel is one I am actively changing. */
  mine?: boolean;
  /** Render at full-bleed (maps, whole-app views) instead of inside a card. */
  wide?: boolean;
  render(d: Data, ctx: Ctx): ReactNode;
}

interface Ctx {
  playingUrl: string | null;
  setPlayingUrl(url: string | null): void;
}

function Panel({ spec, data, ctx, width }: { spec: Spec; data: Data; ctx: Ctx; width: number | null }) {
  return (
    <section id={spec.id} className="scroll-mt-6">
      <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
        <h2 className="text-lg font-semibold tracking-tight text-slate-900">{spec.title}</h2>
        {spec.mine && (
          <span className="rounded-full bg-emerald-50 px-2 py-0.5 text-[11px] font-medium text-emerald-700">
            edited this session
          </span>
        )}
        <p className="text-sm text-slate-400">{spec.blurb}</p>
      </div>

      <div className="mt-3 overflow-hidden rounded-2xl border border-slate-200 bg-white">
        <div
          className="mx-auto transition-[max-width] duration-300"
          style={{ maxWidth: width ? `${width}px` : undefined }}
        >
          <div className={spec.wide ? '' : 'p-6'}>
            <Boundary>{spec.render(data, ctx)}</Boundary>
          </div>
        </div>
      </div>
    </section>
  );
}

/** Shows the props a component is being driven with, next to the component. */
function StateReadout({ label, value }: { label: string; value: unknown }) {
  return (
    <div className="mt-5 rounded-xl bg-slate-50 px-4 py-3">
      <span className="font-mono text-[11px] tracking-wide text-slate-400 uppercase">{label}</span>
      <pre className="mt-1 overflow-x-auto font-mono text-xs text-slate-600">
        {JSON.stringify(value)}
      </pre>
    </div>
  );
}

// ─── the panels ──────────────────────────────────────────────────────────────

function ItineraryBuilderDemo({ d, initial = [] }: { d: Data; initial?: string[] }) {
  const [legs, setLegs] = useState<string[]>(initial);
  const options = useMemo(
    () =>
      d.cities.map(c => ({
        slug: c.slug,
        name: c.name,
        country: c.country,
        genreCount: c.genres.length,
      })),
    [d.cities],
  );
  return (
    <div>
      <ItineraryBuilder cities={options} legs={legs} onChange={setLegs} />
      <StateReadout label="legs" value={legs} />
    </div>
  );
}

function CityCardDemo({ d, ctx, slug }: { d: Data; ctx: Ctx; slug: string }) {
  const [openGenre, setOpenGenre] = useState<string | null>(null);
  const city = d.bySlug.get(slug);
  if (!city) return <p className="text-sm text-slate-400">No city “{slug}” in the data.</p>;
  return (
    <CityCard
      city={city}
      cityMix={cityMix(d, city)}
      onPlayCityMix={() =>
        ctx.setPlayingUrl(city.genres.find(g => g.previewUrl)?.previewUrl ?? null)
      }
      playingUrl={ctx.playingUrl}
      onPlay={ctx.setPlayingUrl}
      onOpenGenre={g => {
        setOpenGenre(g.slug);
        ctx.setPlayingUrl(g.previewUrl);
      }}
      openGenreSlug={openGenre}
    />
  );
}

/** "The Sound of <city>" stand-in: the city's own top genres as a mix. */
function cityMix(d: Data, city: City): TripStop[] {
  return city.genres.slice(0, 8).map(genre => ({
    legIndex: 0,
    citySlug: city.slug,
    cityName: city.name,
    genre,
    playlistId: d.playlists[genre.slug] ?? null,
    isBridge: false,
  }));
}

function ComboDemo({ d, ctx, slugs }: { d: Data; ctx: Ctx; slugs: string[] }) {
  const [seed, setSeed] = useState(1);
  // Remix has to rebuild, not reshuffle a frozen array — that is the whole point.
  const mix = useMemo(() => tripStops(d, slugs, seed), [d, slugs, seed]);
  return (
    <ComboPlaylistView
      stops={mix}
      seed={seed}
      playingUrl={ctx.playingUrl}
      onPlay={ctx.setPlayingUrl}
      onRemix={() => setSeed(s => s + 1)}
      onPlayAll={() => ctx.setPlayingUrl(mix.find(s => s.genre.previewUrl)?.genre.previewUrl ?? null)}
    />
  );
}

function tripStops(d: Data, slugs: string[], seed = 1): TripStop[] {
  const legs = slugs.map(s => d.bySlug.get(s)).filter((c): c is City => Boolean(c));
  if (legs.length === 0) return [];
  return buildTripMix(legs, d.genres, d.playlists, { perLegLimit: 4, seed });
}

function TripTapeDemo({ d, ctx }: { d: Data; ctx: Ctx }) {
  // TripTape lifted legs/playing/lens state to its parent, so the sandbox owns them.
  const [legs, setLegs] = useState<string[]>([]);
  const [lens, setLens] = useState<string[]>([]);
  const playlistFor = (slug: string | undefined, fallback: string) => ({
    playlistId: (slug && d.playlists[slug]) || null,
    label: fallback,
  });
  return (
    <TripTape
      cities={d.cities}
      geo={d.geo}
      legs={legs}
      onLegsChange={setLegs}
      playingUrl={ctx.playingUrl}
      onPlay={ctx.setPlayingUrl}
      cityMixFor={city => cityMix(d, city)}
      onPlayCityMix={city =>
        ctx.setPlayingUrl(city.genres.find(g => g.previewUrl)?.previewUrl ?? null)
      }
      genrePlaylist={g => playlistFor(g.slug, g.name)}
      lenses={SUPER_GENRES}
      lens={lens}
      onLensChange={setLens}
    />
  );
}

function LensPickerDemo() {
  const [selected, setSelected] = useState<string[]>([]);
  return (
    <div>
      <LensPicker
        lenses={SUPER_GENRES}
        selected={selected}
        onToggle={id => setSelected(cur => toggleLens(cur, id))}
        onClear={() => setSelected([])}
      />
      <StateReadout label="selected" value={selected} />
    </div>
  );
}

/** One element for this panel, created on first use and reused thereafter. */
let demoAudioEl: HTMLAudioElement | null = null;
const demoAudio = () => (demoAudioEl ??= new Audio());

function NowPlayingDemo({ d }: { d: Data }) {
  // Its own element and its own cursor, not the shared singleton: this panel is
  // about the bar's transport, so it must be drivable without stopping whatever
  // another panel started.
  // `started` is the only state: the element itself lives at module scope, so
  // it is neither a ref read during render nor a useState value being mutated —
  // src/volume/muted ARE a media element's API, and it has to outlive renders.
  const [started, setStarted] = useState(false);
  const audio = started ? demoAudio() : null;
  const [i, setI] = useState(0);
  const [volume, setVolume] = useState(1);
  const [muted, setMuted] = useState(false);

  const picks = useMemo(
    () => (d.bySlug.get('paris') ?? d.cities[0]).genres.filter(g => g.previewUrl).slice(0, 6),
    [d],
  );
  const genre = picks[Math.min(i, picks.length - 1)];

  useEffect(() => () => demoAudio().pause(), []);

  const playAt = (n: number) => {
    const g = picks[n];
    if (!g?.previewUrl) return;
    const a = demoAudio();
    a.src = g.previewUrl;
    a.volume = volume;
    a.muted = muted;
    void a.play().catch(() => undefined);
    setI(n);
    setStarted(true);
  };

  return (
    <div>
      <div className="flex flex-wrap items-center gap-3">
        <button type="button" onClick={() => playAt(0)} className={btnPrimary}>
          Play the queue
        </button>
        <p className="text-sm text-slate-400">
          Space toggles · ← → seek 5s · ⌘← ⌘→ skip · m mutes · the keyboard&rsquo;s own
          play/pause key works too.
        </p>
      </div>

      <StateReadout
        label="transport"
        value={{ track: i + 1, of: picks.length, volume: Math.round(volume * 100) / 100, muted }}
      />

      {genre && (
        <NowPlayingBar
          label={`${genre.name}${genre.example ? ` — ${genre.example}` : ''}`}
          sublabel="Paris · France"
          color={ink(genre.color)}
          audio={audio}
          onPrevious={() => playAt(i - 1)}
          onNext={() => playAt(i + 1)}
          canPrevious={i > 0}
          canNext={i < picks.length - 1}
          queue={picks.map(g => ({
            url: g.previewUrl!,
            label: `${g.name}${g.example ? ` — ${g.example}` : ''}`,
            sublabel: 'Paris · France',
            color: ink(g.color),
          }))}
          queueIndex={audio ? i : -1}
          onPlayQueueItem={playAt}
          volume={volume}
          muted={muted}
          onVolumeChange={v => {
            setVolume(v);
            if (v > 0) setMuted(false);
            const a = demoAudio();
            a.volume = v;
            if (v > 0) a.muted = false;
          }}
          onToggleMuted={() => {
            const next = !muted;
            setMuted(next);
            demoAudio().muted = next;
          }}
          onStop={() => {
            demoAudio().pause();
            setStarted(false);
          }}
        />
      )}
    </div>
  );
}

function GenreChipDemo({ d, ctx }: { d: Data; ctx: Ctx }) {
  // `selected` (which playlist is showing) and `playing` (which preview is
  // audible) are separate states, so the demo has to track them separately.
  const [selected, setSelected] = useState<string | null>(null);
  const city = d.bySlug.get('paris') ?? d.cities[0];
  return (
    <div className="flex flex-wrap gap-2">
      {city.genres.slice(0, 8).map(g => (
        <GenreChip
          key={g.slug}
          genre={g}
          selected={selected === g.slug}
          playing={ctx.playingUrl != null && ctx.playingUrl === g.previewUrl}
          onSelect={() => {
            setSelected(g.slug);
            ctx.setPlayingUrl(g.previewUrl);
          }}
        />
      ))}
    </div>
  );
}

function DrawerDemo({ d, ctx }: { d: Data; ctx: Ctx }) {
  const [open, setOpen] = useState(false);
  const city = d.bySlug.get('paris') ?? d.cities[0];
  return (
    <div>
      <button
        type="button"
        onClick={() => setOpen(true)}
        className="cursor-pointer rounded-full bg-slate-900 px-5 py-2 text-sm font-medium text-white transition duration-200 hover:bg-slate-700"
      >
        Open drawer
      </button>
      <Drawer open={open} title={city.name} onClose={() => setOpen(false)}>
        <CityCardDemo d={d} ctx={ctx} slug={city.slug} />
      </Drawer>
    </div>
  );
}

function WorldMapDemo({ d, ctx, start }: { d: Data; ctx: Ctx; start: string[] }) {
  const [selected, setSelected] = useState<string | null>(null);
  const [trip, setTrip] = useState<string[]>(start);
  const open = selected ? (d.bySlug.get(selected) ?? null) : null;

  // Mirrors how TripTape composes these: the map shrinks and the picked city's
  // card opens BELOW it. Demoing WorldMap on its own hid the whole interaction.
  return (
    <div>
      <WorldMap
        cities={d.cities}
        geo={d.geo}
        tripSlugs={trip}
        playingUrl={ctx.playingUrl}
        selectedSlug={selected}
        compact={Boolean(open)}
        onSelect={city => setSelected(city.slug)}
        onAddToTrip={slug => setTrip(t => (t.includes(slug) ? t : [...t, slug]))}
      />

      <div className="mt-8">
        {open ? (
          <div key={open.slug} className="motion-safe:animate-[fade-rise_320ms_ease-out]">
            <CityCardDemo d={d} ctx={ctx} slug={open.slug} />
          </div>
        ) : (
          <p className="py-10 text-center text-sm text-slate-400">
            Pick a stop on the map to hear it.
          </p>
        )}
      </div>
    </div>
  );
}

/**
 * One track loader per dataset, cached by Data identity. StopTracks depends on
 * this function, so handing it a fresh arrow each render would refetch the list
 * on every render of the panel.
 */
const trackLoaders = new WeakMap<Data, (slug: string) => Promise<Track[]>>();
function loadLocalTracks(d: Data) {
  let fn = trackLoaders.get(d);
  if (!fn) {
    fn = async (slug: string): Promise<Track[]> => {
      const info = d.genres[slug];
      if (!info?.previewUrl) return [];
      const m = info.example?.match(/^(.*?) "(.*)"$/);
      return [
        {
          title: m?.[2] ?? info.name,
          artist: m?.[1] ?? 'Unknown artist',
          previewUrl: info.previewUrl,
          genreSlug: slug,
          source: 'local',
        },
      ];
    };
    trackLoaders.set(d, fn);
  }
  return fn;
}

const GLOBAL_TRIP = ['paris', 'tokyo', 'lagos'];
const COMBO_SLUGS = ['paris', 'amsterdam', 'berlin'];

const SPECS: Spec[] = [
  {
    id: 'itinerary-builder',
    title: 'ItineraryBuilder',
    blurb: 'Multi-city builder — rows of stops, a search row that is always last.',
    mine: true,
    render: d => <ItineraryBuilderDemo d={d} />,
  },
  {
    id: 'itinerary-builder-prefilled',
    title: 'ItineraryBuilder — with stops',
    blurb: 'Reorder and minus-to-remove, with the next search row underneath.',
    mine: true,
    render: d => <ItineraryBuilderDemo d={d} initial={['paris', 'amsterdam', 'berlin']} />,
  },
  {
    id: 'triptape-landing',
    title: 'TripTape — plan state',
    blurb: 'The whole landing page. Add cities, then Listen.',
    mine: true,
    wide: true,
    render: (d, ctx) => <TripTapeDemo d={d} ctx={ctx} />,
  },
  {
    id: 'city-card',
    title: 'CityCard',
    blurb: 'One stop: city, its genre tags, its playlist. (Paris — the ordinary case.)',
    render: (d, ctx) => <CityCardDemo d={d} ctx={ctx} slug="paris" />,
  },
  {
    id: 'city-card-edges',
    title: 'CityCard — the awkward ones',
    blurb: 'London has 165 genres; Okinawa has 1 and no playlist at all.',
    render: (d, ctx) => (
      <div className="grid gap-6">
        <CityCardDemo d={d} ctx={ctx} slug="london-england" />
        <CityCardDemo d={d} ctx={ctx} slug="okinawa" />
      </div>
    ),
  },
  {
    id: 'genre-chip',
    title: 'GenreChip',
    blurb: 'A genre as a tag. The whole pill is the 30s-preview toggle.',
    render: (d, ctx) => <GenreChipDemo d={d} ctx={ctx} />,
  },
  {
    id: 'spotify-embed',
    title: 'SpotifyEmbed',
    blurb: 'Real embed when there is a playlist id; a designed empty state when there is not.',
    render: d => {
      const first = Object.entries(d.playlists)[0];
      return (
        <div className="grid gap-6 lg:grid-cols-2">
          <SpotifyEmbed playlistId={first?.[1] ?? null} genreName={first?.[0] ?? 'unknown'} />
          <SpotifyEmbed playlistId={null} genreName="okinawan pop" />
        </div>
      );
    },
  },
  {
    id: 'trip-carousel',
    title: 'TripCarousel',
    blurb: 'One full-width leg per screen. Swipe, arrows and dots stay in sync.',
    render: (d, ctx) => (
      <TripCarousel
        legLabels={['paris', 'amsterdam', 'berlin']
          .map(s => d.bySlug.get(s))
          .filter((c): c is City => Boolean(c))
          .map(c => ({ city: c.name, country: c.country }))}
      >
        {['paris', 'amsterdam', 'berlin'].map(s => (
          <CityCardDemo key={s} d={d} ctx={ctx} slug={s} />
        ))}
      </TripCarousel>
    ),
  },
  {
    id: 'lens-picker',
    title: 'LensPicker',
    blurb: 'Taste Lens. Multi-select; empty means no lens, so it starts inert.',
    render: () => <LensPickerDemo />,
  },
  {
    id: 'now-playing',
    title: 'NowPlayingBar',
    mine: true,
    blurb: 'One transport button, scrub, elapsed time — plus hardware media keys.',
    render: d => <NowPlayingDemo d={d} />,
  },
  {
    id: 'combo-playlist',
    title: 'ComboPlaylistView',
    blurb: 'The cross-city Trip Mix. Not on the main flow today.',
    render: (d, ctx) => <ComboDemo d={d} ctx={ctx} slugs={COMBO_SLUGS} />,
  },
  {
    id: 'stop-tracks',
    title: 'StopTracks',
    blurb: 'Provider-backed track expansion for one genre.',
    render: (d, ctx) => {
      const g = d.bySlug.get('paris')?.genres[0];
      if (!g) return null;
      return (
        <StopTracks
          genreSlug={g.slug}
          genreColor={g.color}
          // Stable identity: StopTracks depends on this, so an inline arrow
          // would refetch the list on every render of this panel.
          loadTracks={loadLocalTracks(d)}
          playingUrl={ctx.playingUrl}
          onPlay={ctx.setPlayingUrl}
        />
      );
    },
  },
  {
    id: 'trip-map',
    title: 'TripMap',
    blurb: 'The trip plotted in the everynoise 2D sound-similarity embedding.',
    render: (d, ctx) => (
      <TripMap
        stops={tripStops(d, ['paris', 'amsterdam', 'berlin'])}
        genres={d.genres}
        playingUrl={ctx.playingUrl}
        onPlay={ctx.setPlayingUrl}
      />
    ),
  },
  {
    id: 'drawer',
    title: 'Drawer',
    blurb: 'Side panel on wide screens, bottom sheet on narrow ones. Escape closes it.',
    render: (d, ctx) => <DrawerDemo d={d} ctx={ctx} />,
  },
  {
    id: 'world-map',
    title: 'WorldMap',
    mine: true,
    blurb: 'Click a stop: the map shrinks and the city opens below it, no page scroll.',
    render: (d, ctx) => <WorldMapDemo d={d} ctx={ctx} start={GLOBAL_TRIP} />,
  },
  {
    id: 'world-map-regional',
    title: 'WorldMap — a regional trip',
    blurb: 'Same component, three European stops. The view zooms to fit them.',
    mine: true,
    render: (d, ctx) => <WorldMapDemo d={d} ctx={ctx} start={COMBO_SLUGS} />,
  },
];

// ─── shell ───────────────────────────────────────────────────────────────────

const WIDTHS: Array<{ label: string; px: number | null }> = [
  { label: 'Phone', px: 390 },
  { label: 'Tablet', px: 768 },
  { label: 'Full', px: null },
];

export default function Sandbox() {
  const { data, error } = useData();
  const [playingUrl, setPlayingUrl] = useState<string | null>(null);
  const [width, setWidth] = useState<number | null>(null);
  const [only, setOnly] = useState<string | null>(null);

  // One <audio> for the whole sandbox, so previews behave like they do in the app.
  useEffect(() => {
    const a = new Audio();
    const onEnd = () => setPlayingUrl(null);
    a.addEventListener('ended', onEnd);
    if (playingUrl) {
      a.src = playingUrl;
      void a.play().catch(() => undefined);
    }
    return () => {
      a.removeEventListener('ended', onEnd);
      a.pause();
    };
  }, [playingUrl]);

  const shown = only ? SPECS.filter(s => s.id === only) : SPECS;

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900">
      <header className="sticky top-0 z-40 border-b border-slate-200 bg-white/85 backdrop-blur">
        <div className="mx-auto flex max-w-[1400px] flex-wrap items-center gap-x-6 gap-y-2 px-6 py-3">
          <span className="font-semibold tracking-tight">TripTape sandbox</span>
          <span className="text-sm text-slate-400">
            {SPECS.length} panels · real data · isolated from App.tsx
          </span>

          <div className="ml-auto flex items-center gap-1 rounded-full bg-slate-100 p-1">
            {WIDTHS.map(w => (
              <button
                key={w.label}
                type="button"
                onClick={() => setWidth(w.px)}
                className={`cursor-pointer rounded-full px-3 py-1 text-sm transition duration-200 ${
                  width === w.px ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-500 hover:text-slate-900'
                }`}
              >
                {w.label}
              </button>
            ))}
          </div>

          {only && (
            <button
              type="button"
              onClick={() => setOnly(null)}
              className="cursor-pointer rounded-full border border-slate-200 px-3 py-1 text-sm text-slate-500 transition duration-200 hover:text-slate-900"
            >
              Show all
            </button>
          )}
        </div>
      </header>

      <div className="mx-auto flex max-w-[1400px] gap-8 px-6 py-8">
        <nav className="sticky top-20 hidden h-fit w-56 shrink-0 lg:block">
          <ul className="space-y-0.5">
            {SPECS.map(s => (
              <li key={s.id}>
                <button
                  type="button"
                  onClick={() => setOnly(s.id)}
                  className={`flex w-full cursor-pointer items-center gap-2 rounded-lg px-3 py-1.5 text-left text-sm transition duration-200 ${
                    only === s.id ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-500 hover:bg-white hover:text-slate-900'
                  }`}
                >
                  <span className="truncate">{s.title}</span>
                  {s.mine && <span className="ml-auto size-1.5 shrink-0 rounded-full bg-emerald-500" />}
                </button>
              </li>
            ))}
          </ul>
          <p className="mt-4 px-3 text-xs leading-relaxed text-slate-400">
            <span className="inline-block size-1.5 translate-y-px rounded-full bg-emerald-500" /> = touched
            this session.
          </p>
        </nav>

        <main className="min-w-0 flex-1 space-y-12 pb-32">
          {error && (
            <p className="rounded-xl border border-rose-200 bg-rose-50 p-4 text-sm text-rose-800">
              Could not load /data — is the dev server running from the project root? {error}
            </p>
          )}
          {!data && !error && <p className="text-sm text-slate-400">Loading real city data…</p>}
          {data &&
            shown.map(spec => (
              <Panel
                key={spec.id}
                spec={spec}
                data={data}
                ctx={{ playingUrl, setPlayingUrl }}
                width={width}
              />
            ))}
        </main>
      </div>

      <NowPlayingBar
        label={playingUrl ? 'Sandbox preview' : null}
        onStop={() => setPlayingUrl(null)}
      />
    </div>
  );
}
