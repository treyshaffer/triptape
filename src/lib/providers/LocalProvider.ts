import type { Track } from '../types';
import type { AppData } from '../data';
import type { MusicProvider } from './MusicProvider';
import { parseExample } from '../cityTape.ts';

/** Resolves tracks/playlists instantly from the bundled everynoise dataset. */
export class LocalProvider implements MusicProvider {
  private data: AppData;

  constructor(data: AppData) {
    this.data = data;
  }

  // Local data carries exactly ONE exemplar track per genre, so `limit` only
  // caps (a limit of 0 is honored); richer pools come from the live providers.
  async tracksForGenre(slug: string, limit = 1): Promise<Track[]> {
    const g = this.data.genres[slug];
    if (!g?.previewUrl || limit < 1) return [];
    const ex = parseExample(g.example);
    return [
      {
        title: ex?.title ?? g.name,
        artist: ex?.artist ?? 'Unknown artist',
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
