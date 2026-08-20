// @vitest-environment jsdom
import { afterEach, describe, test, expect } from 'vitest';
import { cleanup, render, screen } from '@testing-library/react';
import SpotifyEmbed from '../SpotifyEmbed';
import { playlistIdFor, playlists } from './fixtures';

afterEach(cleanup);

describe('SpotifyEmbed', () => {
  test('renders a no-auth iframe with the exact embed url shape', () => {
    const id = playlistIdFor('rbfrancais')!;
    expect(id).toBeTruthy();
    render(<SpotifyEmbed playlistId={id} genreName="r&b francais" />);

    const frame = screen.getByTitle('Spotify playlist — the sound of r&b francais') as HTMLIFrameElement;
    expect(frame.tagName).toBe('IFRAME');
    expect(frame.getAttribute('src')).toBe(`https://open.spotify.com/embed/playlist/${id}`);
    expect(frame.getAttribute('width')).toBe('100%');
    expect(frame.getAttribute('height')).toBe('352');
    // Verified to break the embed inside the snap carousel — must stay absent.
    expect(frame.hasAttribute('loading')).toBe(false);
    expect(frame.getAttribute('allow')).toContain('encrypted-media');
  });

  test('every real playlist id produces a well-formed embed url', () => {
    const ids = Object.values(playlists).slice(0, 50).map(p => p.sound);
    for (const id of ids) {
      const { unmount } = render(<SpotifyEmbed playlistId={id} genreName="g" />);
      const src = (screen.getByTitle('Spotify playlist — the sound of g') as HTMLIFrameElement).src;
      expect(src).toMatch(/^https:\/\/open\.spotify\.com\/embed\/playlist\/[A-Za-z0-9]{22}$/);
      unmount();
    }
  });

  test('playlistId null falls back to a Spotify search link, no iframe', () => {
    render(<SpotifyEmbed playlistId={null} genreName="cantonese worship" />);
    expect(screen.queryByTitle(/Spotify playlist/)).toBeNull();
    const link = screen.getByRole('link', { name: /Search Spotify for/ });
    expect(link.getAttribute('href')).toBe(
      'https://open.spotify.com/search/cantonese%20worship',
    );
    expect(link.getAttribute('rel')).toBe('noreferrer');
  });

  test('the fallback url-encodes genre names with & and spaces', () => {
    render(<SpotifyEmbed playlistId={null} genreName="r&b francais" />);
    expect(screen.getByRole('link').getAttribute('href')).toBe(
      'https://open.spotify.com/search/r%26b%20francais',
    );
  });
});
