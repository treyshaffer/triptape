import { useEffect, useState } from 'react';
import type { Track } from '../lib/types';
import { alpha, ink } from './tint';

export interface StopTracksProps {
  genreSlug: string;
  genreColor: string;
  /** Provider-backed loader (Deezer live or bundled local, caller decides). */
  loadTracks(slug: string): Promise<Track[]>;
  playingUrl: string | null;
  onPlay(url: string | null): void;
}

/**
 * Expansion panel for one Trip Mix stop: resolves the genre to real playable
 * tracks through the MusicProvider interface. This is where the provider
 * abstraction becomes visible product: local data answers instantly, the
 * Deezer provider answers with a live catalog, same component either way.
 */
export default function StopTracks({ genreSlug, genreColor, loadTracks, playingUrl, onPlay }: StopTracksProps) {
  const [tracks, setTracks] = useState<Track[] | null>(null);

  // The caller keys this component on `genreSlug`, so a different genre is a
  // different instance and the "still loading" state falls out of remounting —
  // there is no synchronous setTracks(null) walking the state back.
  // `loadTracks` must be stable at the call site; an inline arrow refetches on
  // every parent render.
  useEffect(() => {
    let alive = true;
    loadTracks(genreSlug).then(t => alive && setTracks(t));
    return () => {
      alive = false;
    };
  }, [genreSlug, loadTracks]);

  if (tracks === null) {
    return <p className="py-2 pl-[4.75rem] text-xs text-slate-400">Finding tracks…</p>;
  }
  if (tracks.length === 0) {
    return <p className="py-2 pl-[4.75rem] text-xs text-slate-400">No extra tracks found for this genre.</p>;
  }

  const color = ink(genreColor);
  return (
    <ul className="mb-2 ml-[4.75rem] space-y-1 border-l pl-4" style={{ borderColor: alpha(genreColor, 0.25) }}>
      {tracks.map(t => {
        const playing = t.previewUrl === playingUrl;
        return (
          <li key={t.previewUrl} className="flex items-center gap-2 text-xs">
            <button
              type="button"
              onClick={() => onPlay(playing ? null : t.previewUrl)}
              aria-label={`${playing ? 'Stop' : 'Play'} ${t.title} by ${t.artist}`}
              className="flex size-6 shrink-0 cursor-pointer items-center justify-center rounded-full border transition duration-200"
              style={{
                borderColor: alpha(genreColor, playing ? 0.9 : 0.35),
                background: alpha(genreColor, playing ? 0.18 : 0.06),
                color,
              }}
            >
              <span aria-hidden="true" className="text-[9px]">{playing ? '⏸' : '▶'}</span>
            </button>
            <span className="truncate text-slate-700">{t.title}</span>
            <span className="truncate text-slate-400">— {t.artist}</span>
            <span
              className="ml-auto shrink-0 rounded-full border border-slate-200 px-1.5 py-px text-[9px] tracking-wide text-slate-400 uppercase"
              title={t.source === 'deezer' ? 'Live from the Deezer API' : 'From the bundled everynoise dataset'}
            >
              {t.source}
            </span>
          </li>
        );
      })}
    </ul>
  );
}
