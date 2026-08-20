import { SUPER_GENRES } from '../lib/superGenres.ts';
import { useEffect, useReducer } from 'react';

/**
 * The trip's core state, unified: itinerary, seed, taste lens, and view — with
 * the invariants enforced in ONE place (legs unique, seed drives determinism)
 * and the URL kept in sync so a reload or shared link restores the session.
 *
 * The reducer is pure and exported for tests; components never touch this —
 * they stay props-driven and App wires the pieces (see the qa-ui contract test).
 */

export interface TripState {
  /** City slugs in itinerary order. Unique by construction. */
  legs: string[];
  /** RNG seed: same (trip, seed, lens) always rebuilds the same mix. */
  seed: number;
  /** Selected super-genre ids (Taste Lens); empty = no filtering. */
  lens: string[];
  view: 'mix' | 'journey';
}

export type TripAction =
  | { type: 'set-legs'; legs: string[] }
  | { type: 'add-city'; slug: string }
  | { type: 'remove-city'; slug: string }
  | { type: 'sanitize-legs'; known: ReadonlySet<string> }
  | { type: 'remix' }
  | { type: 'set-view'; view: TripState['view'] }
  | { type: 'set-lens'; lens: string[] }
  | { type: 'toggle-lens'; superId: string };

const dedupe = (legs: string[]) => [...new Set(legs)];

export function tripReducer(s: TripState, a: TripAction): TripState {
  switch (a.type) {
    case 'set-legs':
      return { ...s, legs: dedupe(a.legs) };
    case 'add-city':
      return s.legs.includes(a.slug) ? s : { ...s, legs: [...s.legs, a.slug] };
    case 'remove-city':
      return { ...s, legs: s.legs.filter(l => l !== a.slug) };
    case 'sanitize-legs': {
      // Slugs arrive from the URL before the dataset loads; once cities are
      // known, drop anything unknown (mistyped/crafted links) so no ghost
      // itinerary chip renders. No-op when everything is valid.
      const legs = s.legs.filter(l => a.known.has(l));
      return legs.length === s.legs.length ? s : { ...s, legs };
    }
    case 'remix':
      return { ...s, seed: s.seed + 1 };
    case 'set-view':
      return { ...s, view: a.view };
    case 'set-lens':
      return { ...s, lens: dedupe(a.lens) };
    case 'toggle-lens':
      return {
        ...s,
        lens: s.lens.includes(a.superId)
          ? s.lens.filter(id => id !== a.superId)
          : [...s.lens, a.superId],
      };
  }
}

/** Parse trip/seed/lens from a query string (pure — pass `window.location.search`). */
const KNOWN_SUPERS = new Set(SUPER_GENRES.map(s => s.id));

export function readUrlState(search: string): Pick<TripState, 'legs' | 'seed' | 'lens'> {
  const q = new URLSearchParams(search);
  return {
    legs: dedupe((q.get('trip') ?? '').split(',').filter(Boolean)),
    seed: Number(q.get('seed')) || 1,
    // Unknown lens ids from crafted links are inert but would echo back into
    // the URL forever — drop them at the door.
    lens: dedupe((q.get('lens') ?? '').split(',').filter(id => KNOWN_SUPERS.has(id))),
  };
}

/** Serialize the shareable parts of the state back to a query string ('' when default). */
export function urlQuery(s: Pick<TripState, 'legs' | 'seed' | 'lens'>, base = ''): string {
  const q = new URLSearchParams(base);
  s.legs.length ? q.set('trip', s.legs.join(',')) : q.delete('trip');
  s.seed !== 1 ? q.set('seed', String(s.seed)) : q.delete('seed');
  s.lens.length ? q.set('lens', s.lens.join(',')) : q.delete('lens');
  const qs = q.toString();
  return qs ? `?${qs}` : '';
}

/** App-side binding: reducer + URL restore on mount + URL sync on change. */
export function useTripState() {
  const [state, dispatch] = useReducer(tripReducer, undefined, () => ({
    ...readUrlState(window.location.search),
    view: 'mix' as const,
  }));

  useEffect(() => {
    // Preserve unrelated params (e.g. ?provider=deezer) while syncing trip/seed.
    const next = urlQuery(state, window.location.search);
    window.history.replaceState(null, '', next || window.location.pathname);
  }, [state.legs, state.seed, state.lens]); // eslint-disable-line react-hooks/exhaustive-deps

  return { state, dispatch };
}
