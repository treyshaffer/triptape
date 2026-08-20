import type { Track } from '../types';
import type { AppData } from '../data';
import { LocalProvider } from './LocalProvider';

/**
 * Abstraction over "where do tracks and playlists come from".
 *
 * The interview constraint is that the Spotify Web API must never block the
 * product, so the default implementation (LocalProvider) resolves everything
 * from the bundled everynoise dataset: real Spotify preview mp3s + real
 * "The Sound of X" playlist ids (embeds need no auth). A live-API provider
 * (Deezer today, OAuth'd Spotify later) slots in behind the same interface.
 */
export interface MusicProvider {
  /** Playable tracks for a genre. Local data has exactly one per genre. */
  tracksForGenre(slug: string, limit?: number): Promise<Track[]>;
  /** Spotify playlist id for the no-auth iframe embed, if known. */
  playlistForGenre(slug: string): string | null;
}

export function getProvider(data: AppData): MusicProvider {
  // Future: read a ?provider= flag and return DeezerProvider / SpotifyProvider.
  return new LocalProvider(data);
}
