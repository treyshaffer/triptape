/**
 * No-auth Spotify playlist embed for the currently selected genre.
 *
 * The iframe markup is deliberately verbatim: `loading="lazy"` was verified to
 * break the embed inside the snap-scrolling carousel (off-screen legs never
 * hydrate), so it is intentionally absent. Do not "optimize" it back in.
 */
export interface SpotifyEmbedProps {
  playlistId: string | null;
  genreName: string;
}

export default function SpotifyEmbed({ playlistId, genreName }: SpotifyEmbedProps) {
  if (!playlistId) {
    return (
      <div className="flex h-[352px] flex-col items-center justify-center gap-3 rounded-xl border border-dashed border-slate-800 bg-slate-950/40 px-6 text-center">
        <span className="text-3xl" aria-hidden="true">
          ♪
        </span>
        <p className="text-sm text-slate-400">
          No “Sound of” playlist for{' '}
          <span className="font-medium text-slate-200">{genreName}</span> yet.
        </p>
        <a
          className="rounded-full border border-slate-700 px-4 py-2 text-sm font-medium text-slate-200 transition duration-200 hover:border-emerald-500/60 hover:bg-emerald-500/10 hover:text-emerald-300"
          href={`https://open.spotify.com/search/${encodeURIComponent(genreName)}`}
          target="_blank"
          rel="noreferrer"
        >
          Search Spotify for “{genreName}” ↗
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
      title={`Spotify playlist — the sound of ${genreName}`}
    />
  );
}
