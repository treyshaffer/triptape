import { useState } from 'react';
import type { City } from '../lib/types';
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
}

/**
 * One city in the trip: its genres ranked by affinity, and a Spotify embed for
 * whichever genre is selected (top genre by default).
 *
 * Genre lists range from 1 entry (Okinawa) to 165 (London), so the list
 * collapses past 8 and the column scrolls rather than pushing the embed off
 * screen.
 */
export default function CityCard({ city, playingUrl, onPlay, playlistIdFor }: CityCardProps) {
  const [selectedSlug, setSelectedSlug] = useState<string | null>(null);
  const [showAll, setShowAll] = useState(false);

  // Falling back to genres[0] when the slug isn't found also self-heals when the
  // `city` prop swaps out from under us — no effect needed.
  const selected = city.genres.find(g => g.slug === selectedSlug) ?? city.genres[0];
  const hidden = city.genres.length - COLLAPSED_COUNT;
  const visible = showAll ? city.genres : city.genres.slice(0, COLLAPSED_COUNT);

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
        <span className="rounded-full border border-slate-700/70 bg-slate-950/50 px-3 py-1 font-mono text-[11px] tracking-wide text-slate-400 tabular-nums">
          {city.genres.length} {city.genres.length === 1 ? 'genre' : 'genres'}
        </span>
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

          {city.genres.length <= 2 && (
            // Okinawa charts exactly one genre. Without this the column reads as
            // a loading state next to the 352px embed rather than a finished card.
            <p className="mt-3 rounded-xl border border-slate-800/70 bg-slate-950/40 px-3 py-2.5 text-xs leading-relaxed text-slate-500">
              {city.name} only charts {city.genres.length === 1 ? 'one' : 'two'} distinctive{' '}
              {city.genres.length === 1 ? 'genre' : 'genres'} in the listening data — that is the
              whole local sound, not a truncated list.
            </p>
          )}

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
          <p className="mb-2 flex items-baseline gap-2 text-[10px] font-semibold tracking-[0.2em] text-slate-500 uppercase">
            Now sampling
            <span
              className="truncate text-xs font-semibold normal-case tracking-normal"
              style={{ color: lift(selected.color) }}
            >
              {selected.name}
            </span>
          </p>
          <SpotifyEmbed
            playlistId={playlistIdFor(selected.slug)}
            genreName={selected.name}
          />
        </div>
      </div>
    </section>
  );
}
