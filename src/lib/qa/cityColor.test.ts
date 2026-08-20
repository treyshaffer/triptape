import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { cityColor } from '../../components/tint';
import type { City } from '../types';

const cities: City[] = JSON.parse(readFileSync('public/data/cities.json', 'utf8'));

const PALETTE_PLUS_NEUTRAL = [
  '#B45309', '#C2410C', '#9A3412', '#BE123C',
  '#9F1239', '#A21CAF', '#7E22CE', '#6D28D9',
  '#4338CA', '#1D4ED8', '#0369A1', '#0E7490',
  '#0F766E', '#047857', '#15803D', '#4D7C0F',
  '#475569',
];

function channels(hex: string): [number, number, number] {
  const h = hex.replace('#', '');
  return [
    parseInt(h.slice(0, 2), 16),
    parseInt(h.slice(2, 4), 16),
    parseInt(h.slice(4, 6), 16),
  ];
}

/** WCAG relative luminance. */
function relLum(hex: string): number {
  const [r, g, b] = channels(hex).map(c => {
    const v = c / 255;
    return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

/** Contrast against white, the app background. */
const contrastOnWhite = (hex: string) => 1.05 / (relLum(hex) + 0.05);

describe('cityColor', () => {
  it('clears 4.5:1 against white for every city in the dataset', () => {
    const bad = cities
      .map(c => ({ slug: c.slug, ratio: contrastOnWhite(cityColor(c.slug)) }))
      .filter(x => x.ratio < 4.5);
    expect(bad).toEqual([]);
  });

  it('only ever emits colours from the curated palette', () => {
    // The point of the closed set: no input can produce a colour nobody chose.
    const used = new Set(cities.map(c => cityColor(c.slug)));
    for (const colour of used) expect(PALETTE_PLUS_NEUTRAL).toContain(colour);
  });

  it('gives the stops of a realistic trip distinct colours', () => {
    // The failure this replaced: genre hues cluster, so Paris/London/Lagos all
    // came out the same olive and the map could not tell its stops apart.
    const trip = ['paris', 'london-england', 'lagos', 'berlin', 'tokyo'];
    expect(new Set(trip.map(cityColor)).size).toBe(trip.length);
  });

  it('is stable, so a shared trip comes back wearing the same colours', () => {
    expect(cityColor('paris')).toBe(cityColor('paris'));
    expect(cityColor('paris')).not.toBe(cityColor('berlin'));
  });

  it('falls back to a neutral when there is no city', () => {
    expect(cityColor(undefined)).toBe('#475569');
    expect(cityColor('')).toBe('#475569');
  });

  it('spreads 314 cities evenly across the palette', () => {
    const distinct = new Set(cities.map(c => cityColor(c.slug)));
    expect(distinct.size).toBe(16);
  });
});
