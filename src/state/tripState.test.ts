import { describe, expect, it } from 'vitest';
import { readUrlState, tripReducer, urlQuery, type TripState } from './tripState';

const base: TripState = { legs: ['paris', 'berlin'], seed: 1, lens: [], view: 'mix' };

describe('tripReducer', () => {
  it('add-city appends and is a no-op for a city already on the trip', () => {
    expect(tripReducer(base, { type: 'add-city', slug: 'amsterdam' }).legs).toEqual([
      'paris', 'berlin', 'amsterdam',
    ]);
    expect(tripReducer(base, { type: 'add-city', slug: 'paris' })).toBe(base);
  });

  it('set-legs dedupes while preserving first-seen order', () => {
    expect(
      tripReducer(base, { type: 'set-legs', legs: ['a', 'b', 'a', 'c', 'b'] }).legs,
    ).toEqual(['a', 'b', 'c']);
  });

  it('remove-city drops exactly that leg', () => {
    expect(tripReducer(base, { type: 'remove-city', slug: 'paris' }).legs).toEqual(['berlin']);
  });

  it('remix bumps the seed and nothing else', () => {
    const next = tripReducer(base, { type: 'remix' });
    expect(next).toEqual({ ...base, seed: 2 });
  });

  it('toggle-lens adds then removes a super id', () => {
    const on = tripReducer(base, { type: 'toggle-lens', superId: 'rock' });
    expect(on.lens).toEqual(['rock']);
    expect(tripReducer(on, { type: 'toggle-lens', superId: 'rock' }).lens).toEqual([]);
  });

  it('set-lens replaces the selection, deduped', () => {
    expect(tripReducer(base, { type: 'set-lens', lens: ['rock', 'rock', 'jazz'] }).lens).toEqual(['rock', 'jazz']);
  });

  it('set-view switches between mix and journey', () => {
    expect(tripReducer(base, { type: 'set-view', view: 'journey' }).view).toBe('journey');
  });
});

describe('url round-trip', () => {
  it('readUrlState(urlQuery(s)) restores legs, seed, and lens', () => {
    const s = { legs: ['paris', 'amsterdam', 'berlin'], seed: 7, lens: ['rock', 'jazz'] };
    expect(readUrlState(urlQuery(s))).toEqual(s);
  });

  it('defaults serialize to an empty query and parse back to defaults', () => {
    expect(urlQuery({ legs: [], seed: 1, lens: [] })).toBe('');
    expect(readUrlState('')).toEqual({ legs: [], seed: 1, lens: [] });
  });

  it('sanitize-legs drops unknown slugs once the dataset is known, no-op when clean', () => {
    const dirty: TripState = { ...base, legs: ['paris', 'NOTACITY', 'berlin'] };
    const known = new Set(['paris', 'berlin']);
    expect(tripReducer(dirty, { type: 'sanitize-legs', known }).legs).toEqual(['paris', 'berlin']);
    const clean: TripState = { ...base, legs: ['paris', 'berlin'] };
    expect(tripReducer(clean, { type: 'sanitize-legs', known })).toBe(clean); // referential no-op
  });

  it('drops unknown lens ids from crafted links', () => {
    expect(readUrlState('?lens=bogus,world,rock,').lens).toEqual(['world', 'rock']);
  });

  it('dedupes legs smuggled in via a crafted link', () => {
    expect(readUrlState('?trip=paris,paris,berlin').legs).toEqual(['paris', 'berlin']);
  });

  it('preserves unrelated params through the base argument', () => {
    expect(urlQuery({ legs: ['paris'], seed: 1, lens: [] }, '?provider=deezer')).toContain('provider=deezer');
  });
});
