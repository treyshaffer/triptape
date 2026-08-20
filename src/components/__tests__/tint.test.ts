import { describe, test, expect } from 'vitest';
import { alpha, hexToRgb, ink, luminance } from '../tint';
import { cities, genres } from './fixtures';

/**
 * The neutral tint.ts falls back to has flipped between slate-400 and slate-500
 * as the page went dark → white → dark. Pinning the *behaviour* (one stable
 * neutral, never NaN) rather than the literal keeps this from breaking on every
 * palette change — QA-core's copy of this assertion has broken twice already.
 */
const FALLBACK = hexToRgb('not-a-color');

describe('tint', () => {
  test('the fallback is a real, stable rgb triple', () => {
    expect(FALLBACK).toHaveLength(3);
    for (const ch of FALLBACK) {
      expect(Number.isInteger(ch)).toBe(true);
      expect(ch).toBeGreaterThanOrEqual(0);
      expect(ch).toBeLessThanOrEqual(255);
    }
  });

  test('parses every real everynoise color in the shipping data', () => {
    const colors = [
      ...cities.flatMap(c => c.genres.map(g => g.color)),
      ...Object.values(genres).map(g => g.color),
    ];
    expect(colors.length).toBeGreaterThan(6000);
    for (const c of colors) {
      const [r, g, b] = hexToRgb(c);
      for (const ch of [r, g, b]) {
        expect(Number.isInteger(ch)).toBe(true);
        expect(ch).toBeGreaterThanOrEqual(0);
        expect(ch).toBeLessThanOrEqual(255);
      }
    }
  });

  test('ink() clears the legibility ceiling for every real color', () => {
    const pale = cities
      .flatMap(c => c.genres.map(g => g.color))
      .filter(c => luminance(c) > 0.5);
    expect(pale.length).toBeGreaterThan(0);
    for (const c of pale) {
      const m = /^rgb\((\d+), (\d+), (\d+)\)$/.exec(ink(c))!;
      expect(m).toBeTruthy();
      const hex =
        '#' + [1, 2, 3].map(i => Number(m[i]).toString(16).padStart(2, '0')).join('');
      // Rounding can land a hair over; a 1/255 tolerance keeps this about the
      // guarantee rather than about float noise.
      expect(luminance(hex)).toBeLessThan(0.5 + 1 / 255);
    }
  });

  test('ink() leaves already-dark colors alone', () => {
    expect(ink('#000000')).toBe('rgb(0, 0, 0)');
    expect(ink('#1B0F5C')).toBe('rgb(27, 15, 92)');
  });

  test('ink() does not divide by zero on pure black', () => {
    expect(ink('#000000', 0)).toBe('rgb(0, 0, 0)');
  });

  test('3-digit hex and missing "#" both parse', () => {
    expect(hexToRgb('#abc')).toEqual([170, 187, 204]);
    expect(hexToRgb('aabbcc')).toEqual([170, 187, 204]);
  });

  test('garbage colors fall back to the neutral rather than NaN', () => {
    for (const bad of ['', 'not-a-color', '#12', '#1234567', 'rgb(1,2,3)']) {
      expect(hexToRgb(bad)).toEqual(FALLBACK);
    }
    expect(alpha('nope', 0.5)).toBe(`rgba(${FALLBACK.join(', ')}, 0.5)`);
    expect(Number.isNaN(luminance('nope'))).toBe(false);
  });

  test('alpha() emits a valid rgba string', () => {
    expect(alpha('#A69602', 0.14)).toBe('rgba(166, 150, 2, 0.14)');
  });
});
