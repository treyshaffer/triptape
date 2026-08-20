import { describe, test, expect } from 'vitest';
import { alpha, hexToRgb, lift, luminance } from '../tint';
import { cities, genres } from './fixtures';

describe('tint', () => {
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

  test('lift() clears the legibility floor for every real color', () => {
    const dark = cities
      .flatMap(c => c.genres.map(g => g.color))
      .filter(c => luminance(c) < 0.62);
    expect(dark.length).toBeGreaterThan(0);
    for (const c of dark) {
      const m = /^rgb\((\d+), (\d+), (\d+)\)$/.exec(lift(c))!;
      expect(m).toBeTruthy();
      const hex =
        '#' + [1, 2, 3].map(i => Number(m[i]).toString(16).padStart(2, '0')).join('');
      // Rounding can land a hair under; a 1/255 tolerance keeps this about the
      // guarantee rather than about float noise.
      expect(luminance(hex)).toBeGreaterThan(0.62 - 1 / 255);
    }
  });

  test('lift() leaves already-bright colors alone', () => {
    expect(lift('#ffffff')).toBe('rgb(255, 255, 255)');
  });

  test('3-digit hex and missing "#" both parse', () => {
    expect(hexToRgb('#abc')).toEqual([170, 187, 204]);
    expect(hexToRgb('aabbcc')).toEqual([170, 187, 204]);
  });

  test('garbage colors fall back to slate-400 rather than NaN', () => {
    for (const bad of ['', 'not-a-color', '#12', '#1234567', 'rgb(1,2,3)']) {
      expect(hexToRgb(bad)).toEqual([148, 163, 184]);
    }
    expect(alpha('nope', 0.5)).toBe('rgba(148, 163, 184, 0.5)');
    expect(Number.isNaN(luminance('nope'))).toBe(false);
  });

  test('alpha() emits a valid rgba string', () => {
    expect(alpha('#A69602', 0.14)).toBe('rgba(166, 150, 2, 0.14)');
  });
});
