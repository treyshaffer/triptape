/**
 * No-auth Spotify playlist embed.
 *
 * The iframe markup is deliberately verbatim: `loading="lazy"` was verified to
 * break the embed inside the snap-scrolling carousel (off-screen legs never
 * hydrate), so it is intentionally absent. Do not "optimize" it back in.
 */
export interface SpotifyEmbedProps {
  playlistId: string | null;
  /** What the playlist represents — used for the title and the fallback link. */
  genreName: string;
}

export default function SpotifyEmbed({ playlistId, genreName }: SpotifyEmbedProps) {
  if (!playlistId) {
    return (
      <div className="flex h-[352px] flex-col items-center justify-center gap-3 rounded-xl border border-dashed border-slate-200 px-6 text-center">
        <p className="text-sm text-slate-500">
          No ready-made playlist for{' '}
          <span className="font-medium text-slate-900">{genreName}</span> yet.
        </p>
        <a
          className="rounded-full border border-slate-300 px-4 py-2 text-sm font-medium text-slate-700 transition duration-200 hover:border-slate-900 hover:text-slate-900"
          href={`https://open.spotify.com/search/${encodeURIComponent(genreName)}`}
          target="_blank"
          rel="noreferrer"
        >
          Find it on Spotify ↗
        </a>
      </div>
    );
  }

  return (
    <iframe
      src={'https://open.spotify.com/embed/playlist/' + playlistId}
      width="100%"
      height={352}
      style={{ borderRadius: 12, border: 0 }}
      allow="autoplay; clipboard-write; encrypted-media; fullscreen; picture-in-picture"
      title={`Spotify playlist — ${genreName}`}
    />
  );
}
