import { describe, expect, it } from 'vitest';
import { toggleLens } from '../../components/LensPicker';

describe('toggleLens', () => {
  it('adds an unselected lens', () => {
    expect(toggleLens([], 'electronic')).toEqual(['electronic']);
    expect(toggleLens(['rock'], 'electronic')).toEqual(['rock', 'electronic']);
  });

  it('removes a selected lens', () => {
    expect(toggleLens(['rock', 'electronic'], 'rock')).toEqual(['electronic']);
  });

  it('empties back to no lens, which means unfiltered rather than nothing', () => {
    expect(toggleLens(['rock'], 'rock')).toEqual([]);
  });

  it('does not mutate the input', () => {
    const before = ['rock'];
    toggleLens(before, 'electronic');
    expect(before).toEqual(['rock']);
  });

  it('preserves selection order so the chips do not reshuffle', () => {
    let sel: string[] = [];
    for (const id of ['jazz', 'rock', 'electronic']) sel = toggleLens(sel, id);
    expect(sel).toEqual(['jazz', 'rock', 'electronic']);
    expect(toggleLens(sel, 'rock')).toEqual(['jazz', 'electronic']);
  });
});
