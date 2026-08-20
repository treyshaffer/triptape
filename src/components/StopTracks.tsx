import { useEffect, useState } from 'react';
import type { Track } from '../lib/types';
import { alpha, lift } from './tint';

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

  useEffect(() => {
    let alive = true;
    setTracks(null);
    loadTracks(genreSlug).then(t => alive && setTracks(t));
    return () => {
      alive = false;
    };
  }, [genreSlug, loadTracks]);

  if (tracks === null) {
    return <p className="py-2 pl-[4.75rem] text-xs text-slate-500">Finding tracks…</p>;
  }
  if (tracks.length === 0) {
    return <p className="py-2 pl-[4.75rem] text-xs text-slate-500">No extra tracks found for this genre.</p>;
  }

  const color = lift(genreColor);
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
                background: alpha(genreColor, playing ? 0.25 : 0.08),
                color,
              }}
            >
              <span aria-hidden="true" className="text-[9px]">{playing ? '⏸' : '▶'}</span>
            </button>
            <span className="truncate text-slate-300">{t.title}</span>
            <span className="truncate text-slate-500">— {t.artist}</span>
            <span
              className="ml-auto shrink-0 rounded-full border border-slate-700 px-1.5 py-px text-[9px] tracking-wide text-slate-500 uppercase"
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
