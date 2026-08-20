import type { Track } from '../types';
import type { AppData } from '../data';
import type { MusicProvider } from './MusicProvider';

/** Resolves tracks/playlists instantly from the bundled everynoise dataset. */
export class LocalProvider implements MusicProvider {
  private data: AppData;

  constructor(data: AppData) {
    this.data = data;
  }

  async tracksForGenre(slug: string): Promise<Track[]> {
    const g = this.data.genres[slug];
    if (!g?.previewUrl) return [];
    // example is formatted `Artist "Track Title"`
    const m = g.example?.match(/^(.*?) "(.*)"$/);
    return [
      {
        title: m?.[2] ?? g.name,
        artist: m?.[1] ?? 'Unknown artist',
        previewUrl: g.previewUrl,
        genreSlug: slug,
        source: 'local',
      },
    ];
  }

  playlistForGenre(slug: string): string | null {
    return this.data.playlists[slug] ?? null;
  }
}
