// @vitest-environment jsdom
/**
 * Taste Lens. The subtlety worth pinning is that an EMPTY selection means "no
 * lens / everything in scope", not "nothing in scope" — an off-by-one here
 * silently empties every trip.
 */
import { afterEach, describe, test, expect, vi } from 'vitest';
import { cleanup, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import LensPicker from '../LensPicker';
import { toggleLens } from '../lens';

afterEach(cleanup);

const LENSES = [
  { id: 'electronic', label: 'Electronic' },
  { id: 'hiphop', label: 'Hip-hop' },
  { id: 'rock', label: 'Rock' },
  { id: 'folk', label: 'Folk & traditional' },
];

describe('toggleLens', () => {
  test('adds when absent, removes when present, and never mutates', () => {
    const start = ['electronic'];
    const added = toggleLens(start, 'rock');
    expect(added).toEqual(['electronic', 'rock']);
    expect(start).toEqual(['electronic']);

    expect(toggleLens(added, 'electronic')).toEqual(['rock']);
  });

  test('toggling twice is the identity', () => {
    for (const id of LENSES.map(l => l.id)) {
      expect(toggleLens(toggleLens(['hiphop'], id), id)).toEqual(['hiphop']);
    }
  });

  test('preserves order of the already-selected lenses', () => {
    expect(toggleLens(['a', 'b', 'c'], 'b')).toEqual(['a', 'c']);
    expect(toggleLens(['a', 'c'], 'd')).toEqual(['a', 'c', 'd']);
  });

  test('an unknown id is still just an add — no throw', () => {
    expect(toggleLens([], 'nosuchlens')).toEqual(['nosuchlens']);
  });
});

describe('LensPicker', () => {
  test('renders one control per lens, all off by default', () => {
    render(<LensPicker lenses={LENSES} selected={[]} onToggle={() => {}} />);
    for (const l of LENSES) {
      expect(screen.getByRole('button', { name: l.label }).getAttribute('aria-pressed')).toBe(
        'false',
      );
    }
  });

  test('an empty selection means "no lens" — nothing is marked active', () => {
    render(<LensPicker lenses={LENSES} selected={[]} onToggle={() => {}} onClear={() => {}} />);
    expect(screen.queryByRole('button', { pressed: true })).toBeNull();
    // ...and there is nothing to clear yet.
    expect(screen.queryByRole('button', { name: 'clear' })).toBeNull();
  });

  test('selected lenses are exposed via aria-pressed, multi-select', () => {
    render(
      <LensPicker lenses={LENSES} selected={['hiphop', 'rock']} onToggle={() => {}} />,
    );
    expect(screen.getAllByRole('button', { pressed: true }).map(b => b.textContent)).toEqual([
      'Hip-hop',
      'Rock',
    ]);
  });

  test('clicking a lens reports its id', async () => {
    const user = userEvent.setup();
    const onToggle = vi.fn();
    render(<LensPicker lenses={LENSES} selected={[]} onToggle={onToggle} />);
    await user.click(screen.getByRole('button', { name: 'Folk & traditional' }));
    expect(onToggle).toHaveBeenCalledWith('folk');
  });

  test('clicking an active lens reports the same id (the parent decides to remove)', async () => {
    const user = userEvent.setup();
    const onToggle = vi.fn();
    render(<LensPicker lenses={LENSES} selected={['rock']} onToggle={onToggle} />);
    await user.click(screen.getByRole('button', { name: 'Rock' }));
    expect(onToggle).toHaveBeenCalledWith('rock');
  });

  test('clear appears only once something is selected, and fires onClear', async () => {
    const user = userEvent.setup();
    const onClear = vi.fn();
    render(
      <LensPicker lenses={LENSES} selected={['rock']} onToggle={() => {}} onClear={onClear} />,
    );
    await user.click(screen.getByRole('button', { name: 'clear' }));
    expect(onClear).toHaveBeenCalledTimes(1);
  });

  test('clear stays hidden when the parent did not pass onClear', () => {
    render(<LensPicker lenses={LENSES} selected={['rock']} onToggle={() => {}} />);
    expect(screen.queryByRole('button', { name: 'clear' })).toBeNull();
  });

  test('an empty lens list renders no controls, not a crash', () => {
    const { container } = render(<LensPicker lenses={[]} selected={[]} onToggle={() => {}} />);
    // Asserting structure, not copy — the heading has been "Taste lens" and
    // "Filter by genre" within the hour.
    expect(container.firstElementChild).toBeTruthy();
    expect(screen.queryAllByRole('button')).toHaveLength(0);
  });

  test('a selected id that is not in the lens list is ignored, not rendered', () => {
    render(<LensPicker lenses={LENSES} selected={['ghost']} onToggle={() => {}} />);
    expect(screen.queryAllByRole('button', { pressed: true })).toHaveLength(0);
    expect(screen.queryByText('ghost')).toBeNull();
  });

  test('a very long lens label does not break the row', () => {
    const long = 'Extremely long taste lens label '.repeat(6);
    render(<LensPicker lenses={[{ id: 'x', label: long }]} selected={[]} onToggle={() => {}} />);
    expect(screen.getByRole('button', { name: long.trim() })).toBeTruthy();
  });
});
