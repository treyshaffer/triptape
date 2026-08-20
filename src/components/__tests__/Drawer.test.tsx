// @vitest-environment jsdom
import { afterEach, describe, test, expect, vi } from 'vitest';
import { cleanup, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import Drawer from '../Drawer';
import GenrePanel from '../GenrePanel';
import { city, genrePlaylistFor, soundOf, withoutPreview } from './fixtures';

afterEach(cleanup);

const noop = () => {};

describe('Drawer', () => {
  test('an open drawer is a labelled dialog holding its children', () => {
    render(
      <Drawer open title="cloud rap francais" onClose={noop}>
        <p>panel body</p>
      </Drawer>,
    );
    const dialog = screen.getByRole('dialog', { name: 'cloud rap francais' });
    expect(dialog.getAttribute('aria-hidden')).toBe('false');
    expect(screen.getByText('panel body')).toBeTruthy();
  });

  test('a closed drawer leaves the a11y tree', () => {
    const { container } = render(
      <Drawer open={false} title="x" onClose={noop}>
        <p>panel body</p>
      </Drawer>,
    );
    expect(screen.queryByRole('dialog')).toBeNull();
    // The scrim must not swallow clicks on the page behind it.
    const scrim = container.querySelector('[aria-hidden="true"]')!;
    expect(scrim.className).toContain('pointer-events-none');
  });

  test('falls back to a generic label when no title is given', () => {
    render(
      <Drawer open onClose={noop}>
        <p>body</p>
      </Drawer>,
    );
    expect(screen.getByRole('dialog', { name: 'Details' })).toBeTruthy();
  });

  test('the close button and the scrim both close it', async () => {
    const user = userEvent.setup();
    const onClose = vi.fn();
    const { container } = render(
      <Drawer open title="t" onClose={onClose}>
        <p>body</p>
      </Drawer>,
    );
    await user.click(screen.getByRole('button', { name: 'Close' }));
    expect(onClose).toHaveBeenCalledTimes(1);

    await user.click(container.querySelector('[aria-hidden="true"]') as HTMLElement);
    expect(onClose).toHaveBeenCalledTimes(2);
  });

  test('Escape closes it from anywhere on the page', async () => {
    const user = userEvent.setup();
    const onClose = vi.fn();
    render(
      <Drawer open title="t" onClose={onClose}>
        <p>body</p>
      </Drawer>,
    );
    document.body.focus();
    await user.keyboard('{Escape}');
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  test('Escape does nothing while closed, and the listener is torn down', async () => {
    const user = userEvent.setup();
    const onClose = vi.fn();
    const { rerender, unmount } = render(
      <Drawer open={false} title="t" onClose={onClose}>
        <p>body</p>
      </Drawer>,
    );
    await user.keyboard('{Escape}');
    expect(onClose).not.toHaveBeenCalled();

    rerender(
      <Drawer open title="t" onClose={onClose}>
        <p>body</p>
      </Drawer>,
    );
    unmount();
    await user.keyboard('{Escape}');
    expect(onClose).not.toHaveBeenCalled();
  });

  test('bottomInset keeps the transport bar from covering the content', () => {
    render(
      <Drawer open title="t" onClose={noop} bottomInset={5}>
        <p>body</p>
      </Drawer>,
    );
    // Some element in the panel has to reserve the space; assert it is applied
    // rather than assert an exact selector, so restyling does not break this.
    const dialog = screen.getByRole('dialog');
    expect(dialog.outerHTML).toContain('5rem');
  });
});

describe('GenrePanel', () => {
  const paris = city('paris');
  const genre = paris.genres[1];

  function renderPanel(g = genre, playingUrl: string | null = null) {
    const onPlay = vi.fn();
    render(
      <GenrePanel
        genre={g}
        cityName="Paris"
        playlist={genrePlaylistFor(g)}
        playingUrl={playingUrl}
        onPlay={onPlay}
      />,
    );
    return { onPlay };
  }

  test('names the genre and where it was heard', () => {
    renderPanel();
    expect(screen.getByRole('heading', { name: genre.name })).toBeTruthy();
    expect(screen.getByText('heard in Paris')).toBeTruthy();
  });

  test('embeds that genre playlist', () => {
    renderPanel();
    const frame = screen.getByTitle(`Spotify playlist — ${genre.name}`) as HTMLIFrameElement;
    expect(frame.getAttribute('src')).toBe(
      `https://open.spotify.com/embed/playlist/${soundOf[genre.slug]}`,
    );
  });

  test('the preview button plays this genre, then stops it', async () => {
    const user = userEvent.setup();
    const { onPlay } = renderPanel();
    await user.click(screen.getByRole('button', { name: /30s preview/ }));
    expect(onPlay).toHaveBeenCalledWith(genre.previewUrl);

    cleanup();
    const { onPlay: onPlay2 } = renderPanel(genre, genre.previewUrl);
    await user.click(screen.getByRole('button', { name: /Stop preview/ }));
    expect(onPlay2).toHaveBeenCalledWith(null);
  });

  test('a genre with no preview shows a disabled control, not a broken one', () => {
    renderPanel(withoutPreview(genre));
    expect(screen.getByRole('button', { name: /30s preview/ }).hasAttribute('disabled')).toBe(true);
  });

  test('a genre with no playlist falls back to the Spotify search link', () => {
    const orphan = { ...genre, slug: 'nosuchgenre', name: 'no such genre' };
    render(
      <GenrePanel
        genre={orphan}
        cityName="Paris"
        playlist={{ playlistId: null, label: 'the sound of no such genre' }}
        playingUrl={null}
        onPlay={noop}
      />,
    );
    expect(screen.queryByTitle(/Spotify playlist/)).toBeNull();
    expect(screen.getByRole('link', { name: /Find it on Spotify/ })).toBeTruthy();
  });

  test('resetToken remounts the embed so it stops when something else starts', () => {
    const { rerender } = render(
      <GenrePanel
        genre={genre}
        cityName="Paris"
        playlist={genrePlaylistFor(genre)}
        playingUrl={null}
        onPlay={noop}
        resetToken={1}
      />,
    );
    const first = screen.getByTitle(`Spotify playlist — ${genre.name}`);

    rerender(
      <GenrePanel
        genre={genre}
        cityName="Paris"
        playlist={genrePlaylistFor(genre)}
        playingUrl={null}
        onPlay={noop}
        resetToken={2}
      />,
    );
    // A new key means a new element — that is the whole mechanism.
    expect(screen.getByTitle(`Spotify playlist — ${genre.name}`)).not.toBe(first);
  });
});
