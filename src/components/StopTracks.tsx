import { useEffect, useState } from 'react';
import type { NowPlayingMeta } from '../lib/audio';
import type { Track } from '../lib/types';
import { alpha, Badge, PlayButton } from '../ui';

export interface StopTracksProps {
  genreSlug: string;
  genreColor: string;
  /** Provider-backed loader (Deezer live or bundled local, caller decides). */
  loadTracks(slug: string): Promise<Track[]>;
  playingUrl: string | null;
  /** Runtime-fetched tracks are unknown to the global resolver — meta rides along. */
  onPlay(url: string | null, meta?: NowPlayingMeta): void;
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

  return (
    <ul className="mb-2 ml-[4.75rem] space-y-1 border-l pl-4" style={{ borderColor: alpha(genreColor, 0.25) }}>
      {tracks.map(t => {
        const playing = t.previewUrl === playingUrl;
        return (
          <li key={t.previewUrl} className="flex items-center gap-2 text-xs">
            <PlayButton
              playing={playing}
              color={genreColor}
              size="sm"
              label={`${playing ? 'Stop' : 'Play'} ${t.title} by ${t.artist}`}
              onClick={() =>
                onPlay(playing ? null : t.previewUrl, { title: t.title, subtitle: t.artist, color: genreColor })
              }
            />
            <span className="truncate text-slate-300">{t.title}</span>
            <span className="truncate text-slate-500">— {t.artist}</span>
            <span className="ml-auto flex shrink-0">
              <Badge
                size="xs"
                tone="faint"
                uppercase
                title={t.source === 'deezer' ? 'Live from the Deezer API' : 'From the bundled everynoise dataset'}
              >
                {t.source}
              </Badge>
            </span>
          </li>
        );
      })}
    </ul>
  );
}
