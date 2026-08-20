import type { CityGenre } from '../lib/types';
import type { PlaylistTarget } from './CityCard';
import SpotifyEmbed from './SpotifyEmbed';
import { alpha, ink } from './tint';
import { focusRing } from './styles';

export interface GenrePanelProps {
  genre: CityGenre;
  /** Where this genre showed up — shown as context, e.g. "heard in Berlin". */
  cityName: string;
  playlist: PlaylistTarget;
  playingUrl: string | null;
  onPlay(url: string | null): void;
  /** Forces the embed to remount, so it stops when something else starts. */
  resetToken?: number;
}

/**
 * One genre, on its own: drawer contents when you click a tag.
 *
 * Two ways to hear it — the 30s preview (instant, ours) and the full Spotify
 * playlist (the real thing). The preview button is what participates in the
 * app's single-audio rule; the embed is Spotify's player and can only be
 * silenced by remounting it, which `resetToken` does.
 */
export default function GenrePanel({
  genre,
  cityName,
  playlist,
  playingUrl,
  onPlay,
  resetToken,
}: GenrePanelProps) {
  const color = ink(genre.color);
  const playing = Boolean(genre.previewUrl) && genre.previewUrl === playingUrl;

  return (
    <div>
      <p className="text-xs text-slate-400">heard in {cityName}</p>
      <h2 className="mt-1 text-2xl font-semibold tracking-tight" style={{ color }}>
        {genre.name}
      </h2>

      <div className="mt-4 flex flex-wrap items-center gap-3">
        <button
          type="button"
          onClick={() => onPlay(playing ? null : genre.previewUrl)}
          disabled={!genre.previewUrl}
          className={`cursor-pointer rounded-full border px-4 py-1.5 text-sm transition duration-200 disabled:cursor-not-allowed disabled:opacity-40 ${focusRing}`}
          style={{
            color,
            borderColor: alpha(genre.color, playing ? 0.6 : 0.3),
            background: playing ? alpha(genre.color, 0.12) : undefined,
          }}
        >
          <span aria-hidden="true">{playing ? '⏸' : '▶'}</span>{' '}
          {playing ? 'Stop preview' : '30s preview'}
        </button>
        {genre.example && (
          <p className="min-w-0 flex-1 truncate text-xs text-slate-400">{genre.example}</p>
        )}
      </div>

      <div
        aria-hidden="true"
        className="mt-6 h-px w-full"
        style={{ background: `linear-gradient(90deg, ${alpha(genre.color, 0.5)}, transparent)` }}
      />

      <p className="mt-5 mb-2 text-xs text-slate-400">{playlist.label}</p>
      <SpotifyEmbed
        key={resetToken}
        playlistId={playlist.playlistId}
        genreName={genre.name}
      />
    </div>
  );
}
