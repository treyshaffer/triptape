import type { Track } from '../types';
import type { AppData } from '../data';
import type { MusicProvider } from './MusicProvider';
import { LocalProvider } from './LocalProvider.ts';

/**
 * Live-API provider: resolves multiple real tracks per genre from Deezer's
 * public search API (no auth). Requests go through the Vite dev proxy at
 * /api/deezer because Deezer sends no CORS headers.
 *
 * Spotify playlist embeds still come from the bundled dataset — Deezer only
 * deepens the per-genre track pool, and any failure falls back to LocalProvider
 * behavior, honoring the "Spotify/API must never block the product" constraint.
 */
export class DeezerProvider implements MusicProvider {
  private data: AppData;
  private local: LocalProvider;

  constructor(data: AppData) {
    this.data = data;
    this.local = new LocalProvider(data);
  }

  async tracksForGenre(slug: string, limit = 5): Promise<Track[]> {
    const genre = this.data.genres[slug];
    if (!genre) return [];
    try {
      const res = await fetch(
        `/api/deezer/search?limit=${limit}&q=${encodeURIComponent(`"${genre.name}"`)}`,
      );
      if (!res.ok) throw new Error(`deezer ${res.status}`);
      const tracks = mapDeezerTracks(await res.json(), slug);
      if (tracks.length > 0) return tracks;
    } catch {
      // fall through to local
    }
    return this.local.tracksForGenre(slug);
  }

  playlistForGenre(slug: string): string | null {
    return this.data.playlists[slug] ?? null;
  }

}

/** Pure response mapper, unit-tested without network. */
export function mapDeezerTracks(json: unknown, genreSlug: string): Track[] {
  const items = (json as { data?: Array<{ title?: string; preview?: string; artist?: { name?: string } }> })?.data ?? [];
  return items
    .filter(t => typeof t.preview === 'string' && t.preview.length > 0)
    .map(t => ({
      title: t.title ?? 'Untitled',
      artist: t.artist?.name ?? 'Unknown artist',
      previewUrl: t.preview as string,
      genreSlug,
      source: 'deezer' as const,
    }));
}
