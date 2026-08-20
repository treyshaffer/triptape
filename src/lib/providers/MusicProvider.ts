import type { Track } from '../types';
import type { AppData } from '../data';
import { LocalProvider } from './LocalProvider.ts';
import { DeezerProvider } from './DeezerProvider.ts';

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

export type ProviderKind = 'local' | 'deezer';

/**
 * `?provider=deezer` opts into the live API; default is the bundled dataset.
 * An OAuth'd Spotify Web API provider would be the third branch here.
 */
export function getProvider(data: AppData, kind: ProviderKind = 'local'): MusicProvider {
  return kind === 'deezer' ? new DeezerProvider(data) : new LocalProvider(data);
}
