import { useState } from 'react';
import type { City, CityTape, TripStop } from '../lib/types';
import CityTapePanel from './CityTapePanel';
import GenreChip from './GenreChip';
import SpotifyEmbed from './SpotifyEmbed';
import { alpha, lift } from './tint';

const COLLAPSED_COUNT = 8;

export interface CityCardProps {
  city: City;
  /** previewUrl of whatever is currently playing app-wide, or null. */
  playingUrl: string | null;
  onPlay(url: string | null): void;
  /**
   * PROP-CONTRACT NOTE (integrator): `slug` here is the GENRE slug, not the city
   * slug — public/data/playlists.json is keyed by genre slug ("londonrap"), and
   * the embed shows the "Sound of <genre>" playlist for the selected genre.
   * The prop name in the spec is just `slug`; wire it as
   * `slug => appData.playlists[slug] ?? null`.
   */
  playlistIdFor(slug: string): string | null;
  /**
   * "The Sound of <city>" sampler: a weighted draw over the city's genres
   * (engine-generated — a city card is just a one-leg trip). Ordered as it plays.
   */
  cityMix?: TripStop[];
  /** Start the sampler radio (auto-advances through cityMix previews). */
  onPlayCityMix?(): void;
  /** Generated City Tape for this city, if one has been built. */
  tape?: CityTape | null;
  /** Play the whole tape (radio). */
  onPlayTape?(): void;
}

/**
 * One city in the trip: its genres ranked by affinity, and a Spotify embed for
 * whichever genre is selected (top genre by default).
 *
 * Genre lists range from 1 entry (Okinawa) to 165 (London), so the list
 * collapses past 8 and the column scrolls rather than pushing the embed off
 * screen.
 */
export default function CityCard({ city, playingUrl, onPlay, playlistIdFor, cityMix = [], onPlayCityMix, tape, onPlayTape }: CityCardProps) {
  const [selectedSlug, setSelectedSlug] = useState<string | null>(null);
  const [showAll, setShowAll] = useState(false);
  // null = no explicit choice; default to the tape once it exists (it loads async).
  const [userTab, setUserTab] = useState<'tape' | 'playlist' | null>(null);
  const rightTab: 'tape' | 'playlist' = userTab ?? (tape ? 'tape' : 'playlist');
  const showTape = rightTab === 'tape' && !!tape;

  // Falling back to genres[0] when the slug isn't found also self-heals when the
  // `city` prop swaps out from under us — no effect needed.
  const selected = city.genres.find(g => g.slug === selectedSlug) ?? city.genres[0];
  const hidden = city.genres.length - COLLAPSED_COUNT;
  const visible = showAll ? city.genres : city.genres.slice(0, COLLAPSED_COUNT);
  const mixPlaying = cityMix.some(s => s.genre.previewUrl && s.genre.previewUrl === playingUrl);
  const playableMix = cityMix.filter(s => s.genre.previewUrl).length;

  if (!selected) {
    return (
      <section className="rounded-2xl border border-slate-800 bg-slate-900 p-6 text-slate-400">
        <h2 className="text-xl font-semibold text-slate-100">{city.name}</h2>
        <p className="mt-2 text-sm">No genre data for this city.</p>
      </section>
    );
  }

  return (
    <section className="overflow-hidden rounded-2xl border border-slate-800 bg-slate-900 transition duration-200">
      <header
        className="flex flex-wrap items-end justify-between gap-x-6 gap-y-2 border-b border-slate-800 px-5 py-5 sm:px-6"
        style={{
          background: `linear-gradient(120deg, ${alpha(selected.color, 0.14)}, transparent 60%)`,
        }}
      >
        <div className="min-w-0">
          <h2 className="truncate text-2xl font-semibold tracking-tight text-slate-100">
            {city.name}
          </h2>
          <p className="mt-0.5 truncate text-sm text-slate-400">
            {city.region && city.region !== city.country ? `${city.region} · ` : ''}
            {city.country}
          </p>
        </div>
        <div className="flex shrink-0 items-center gap-3">
          <button
            type="button"
            onClick={() => (mixPlaying ? onPlay(null) : onPlayCityMix?.())}
            disabled={playableMix === 0 || !onPlayCityMix}
            className="cursor-pointer rounded-full px-4 py-2 text-sm font-semibold transition duration-200 disabled:cursor-not-allowed disabled:opacity-40"
            style={{
              background: alpha(selected.color, mixPlaying ? 0.35 : 0.18),
              border: `1px solid ${alpha(selected.color, 0.5)}`,
              color: lift(selected.color),
            }}
            title={`A weighted ${playableMix}-track sampler across ${city.name}'s genres`}
          >
            <span aria-hidden="true">{mixPlaying ? '⏹' : '▶'}</span>{' '}
            {mixPlaying ? 'Stop sampler' : `Play the Sound of ${city.name}`}
          </button>
          <span className="rounded-full border border-slate-700/70 bg-slate-950/50 px-3 py-1 font-mono text-[11px] tracking-wide text-slate-400 tabular-nums">
            {city.genres.length} {city.genres.length === 1 ? 'genre' : 'genres'}
          </span>
        </div>
      </header>

      <div className="grid gap-6 p-5 sm:p-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,380px)]">
        <div className="min-w-0">
          <p className="mb-2 text-[10px] font-semibold tracking-[0.2em] text-slate-500 uppercase">
            The sound of {city.name}
          </p>

          <div className="-mx-1 max-h-[420px] space-y-1 overflow-y-auto px-1 lg:max-h-[352px]">
            {visible.map(genre => (
              <GenreChip
                key={genre.slug}
                genre={genre}
                selected={genre.slug === selected.slug}
                playing={Boolean(genre.previewUrl) && genre.previewUrl === playingUrl}
                onSelect={() => setSelectedSlug(genre.slug)}
                onPlay={() =>
                  onPlay(genre.previewUrl === playingUrl ? null : genre.previewUrl)
                }
              />
            ))}
          </div>

          {hidden > 0 && (
            <button
              type="button"
              onClick={() => setShowAll(v => !v)}
              className="mt-3 w-full cursor-pointer rounded-xl border border-slate-800 bg-slate-950/40 px-3 py-2 text-xs font-medium text-slate-400 transition duration-200 hover:border-slate-700 hover:bg-slate-800/60 hover:text-slate-200"
            >
              {showAll ? '▲ Show top 8' : `▼ Show all ${city.genres.length} genres (+${hidden})`}
            </button>
          )}
        </div>

        <div className="min-w-0">
          <div className="mb-2 flex items-baseline justify-between gap-2">
            {tape ? (
              <div className="flex gap-1 rounded-full border border-slate-800 bg-slate-950/50 p-0.5 text-[10px] font-semibold tracking-wide uppercase">
                {(['tape', 'playlist'] as const).map(t => (
                  <button
                    key={t}
                    type="button"
                    onClick={() => setUserTab(t)}
                    className={`cursor-pointer rounded-full px-2.5 py-1 transition duration-200 ${
                      rightTab === t ? 'bg-slate-700 text-slate-100' : 'text-slate-500 hover:text-slate-300'
                    }`}
                  >
                    {t === 'tape' ? '✦ City Tape' : 'Spotify playlist'}
                  </button>
                ))}
              </div>
            ) : (
              <p className="text-[10px] font-semibold tracking-[0.2em] text-slate-500 uppercase">Now sampling</p>
            )}
            {!showTape && (
              <span
                className="truncate text-xs font-semibold"
                style={{ color: lift(selected.color) }}
              >
                {selected.name}
              </span>
            )}
          </div>
          {showTape && tape ? (
            <CityTapePanel
              tape={tape}
              genreColors={Object.fromEntries(city.genres.map(g => [g.slug, g.color]))}
              playingUrl={playingUrl}
              onPlay={onPlay}
              onPlayAll={() => onPlayTape?.()}
            />
          ) : (
            <SpotifyEmbed
              playlistId={playlistIdFor(selected.slug)}
              genreName={selected.name}
            />
          )}
        </div>
      </div>
    </section>
  );
}
