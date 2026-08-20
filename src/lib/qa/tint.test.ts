import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { alpha, hexToRgb, lift, luminance } from '../../components/tint';
import type { City, GenreInfo } from '../types';

/**
 * QA-CORE: `tint.ts` is pure and every genre colour in the dataset flows
 * through it, so the legibility guarantee is checked against all 6,291 of them.
 */

const cities: City[] = JSON.parse(readFileSync('public/data/cities.json', 'utf8'));
const genreMap: Record<string, GenreInfo> = JSON.parse(readFileSync('public/data/genres.json', 'utf8'));
const rgb = (css: string) => css.match(/\d+/g)!.slice(0, 3).map(Number) as [number, number, number];
/**
 * `luminance()` parses hex, but `lift()` returns `rgb(...)` — measuring the
 * lifted colour has to go through the channels, not back through `luminance`.
 */
const lumOf = (css: string) => {
  const [r, g, b] = rgb(css);
  return (0.299 * r + 0.587 * g + 0.114 * b) / 255;
};
const FLOOR_SLACK = 1 / 255; // per-channel rounding in lift()

describe('hexToRgb', () => {
  it('parses 6- and 3-digit hex, with or without the hash', () => {
    expect(hexToRgb('#ff8800')).toEqual([255, 136, 0]);
    expect(hexToRgb('ff8800')).toEqual([255, 136, 0]);
    expect(hexToRgb('#F80')).toEqual([255, 136, 0]);
    expect(hexToRgb('  #FF8800  ')).toEqual([255, 136, 0]);
  });

  it('falls back to slate-400 for anything unparseable', () => {
    // NB: 'rgb(r,g,b)' is deliberately NOT here — it is parseable now, so the
    // helpers compose (see 'helper composition' below).
    for (const bad of ['', '#12345', '#gggggg', 'nope', 'rgb(oops)']) {
      expect(hexToRgb(bad), bad).toEqual([148, 163, 184]);
    }
  });
});

describe('luminance', () => {
  it('anchors black and white', () => {
    expect(luminance('#000000')).toBe(0);
    expect(luminance('#ffffff')).toBe(1);
  });
  it('ranks a dark colour below a light one', () => {
    expect(luminance('#1b0f5c')).toBeLessThan(luminance('#ffee88'));
  });
});

describe('alpha', () => {
  it('emits an rgba string preserving the channels', () => {
    expect(alpha('#ff8800', 0.5)).toBe('rgba(255, 136, 0, 0.5)');
  });
  it('uses the fallback channels for a bad colour rather than emitting NaN', () => {
    expect(alpha('nope', 0.2)).toBe('rgba(148, 163, 184, 0.2)');
  });
});

describe('lift', () => {
  it('leaves an already-bright colour untouched', () => {
    expect(lift('#ffffff')).toBe('rgb(255, 255, 255)');
    expect(lift('#ffee88')).toBe('rgb(255, 238, 136)');
  });

  it('brightens a near-black colour to the readability floor', () => {
    const out = lift('#1b0f5c');
    expect(out).not.toBe('rgb(27, 15, 92)');
    expect(lumOf(out)).toBeGreaterThanOrEqual(0.62 - FLOOR_SLACK);
  });

  it('keeps black readable and honours a custom floor', () => {
    expect(lumOf(lift('#000000'))).toBeGreaterThanOrEqual(0.62 - FLOOR_SLACK);
    expect(lumOf(lift('#000000', 0.9))).toBeGreaterThanOrEqual(0.9 - FLOOR_SLACK);
    expect(lumOf(lift('#000000', 0.4))).toBeGreaterThanOrEqual(0.4 - FLOOR_SLACK);
  });

  it('preserves hue ordering — a blue stays bluer than it is red', () => {
    const [r, , b] = rgb(lift('#0a0a44'));
    expect(b).toBeGreaterThan(r);
  });

  it('lifts every genre colour in the dataset above the readability floor', () => {
    for (const [slug, g] of Object.entries(genreMap)) {
      expect(lumOf(lift(g.color)), `${slug} (${g.color}) stays unreadable`)
        .toBeGreaterThanOrEqual(0.62 - FLOOR_SLACK);
    }
  });

  it('lifts every city genre colour too, and never emits NaN', () => {
    for (const c of cities) {
      for (const g of c.genres) {
        const out = lift(g.color);
        expect(out, `${c.slug}/${g.slug}`).toMatch(/^rgb\(\d{1,3}, \d{1,3}, \d{1,3}\)$/);
        for (const ch of rgb(out)) expect(ch >= 0 && ch <= 255, `${c.slug}/${g.slug}`).toBe(true);
        expect(lumOf(out), `${c.slug}/${g.slug} (${g.color})`).toBeGreaterThanOrEqual(0.62 - FLOOR_SLACK);
      }
    }
  });

  it('never brightens a colour that is already past the floor', () => {
    for (const g of Object.values(genreMap)) {
      if (luminance(g.color) >= 0.62) expect(lift(g.color)).toBe(`rgb(${hexToRgb(g.color).join(', ')})`);
    }
  });
});

describe('helper composition', () => {
  it('parses the rgb() strings lift() produces, so helpers compose', () => {
    // Regression: WorldMap wrote alpha(lift(color), a) — every city dot came
    // out slate-400 because alpha() only understood hex.
    expect(hexToRgb('rgb(255, 136, 0)')).toEqual([255, 136, 0]);
    expect(hexToRgb('rgb(0,0,0)')).toEqual([0, 0, 0]);
    expect(hexToRgb('rgba(12, 34, 56, 0.5)')).toEqual([12, 34, 56]);
  });

  it('keeps alpha(lift(c)) faithful to the original hue', () => {
    for (const hex of ['#1b0f5c', '#ff8800', '#0a0a44', '#ffee88']) {
      const direct = rgb(lift(hex));
      const composed = alpha(lift(hex), 0.85).match(/\d+/g)!.slice(0, 3).map(Number);
      expect(composed, `alpha(lift(${hex})) lost the colour`).toEqual(direct);
      expect(composed, `alpha(lift(${hex})) fell back to slate-400`).not.toEqual([148, 163, 184]);
    }
  });

  it('keeps luminance(lift(c)) meaningful instead of a constant', () => {
    const dark = luminance(lift('#000000'));
    const bright = luminance(lift('#ffffff'));
    expect(bright).toBeGreaterThan(dark);
    expect(dark, 'still returning the slate-400 fallback constant').not.toBeCloseTo(0.631, 3);
  });

  it('colours every real city dot with its top genre, never the fallback', () => {
    // WorldMap paints alpha(lift(city.genres[0].color)) per city.
    for (const c of cities) {
      const painted = alpha(lift(c.genres[0].color), 0.85).match(/\d+/g)!.slice(0, 3).map(Number);
      const expected = rgb(lift(c.genres[0].color));
      expect(painted, `${c.slug} dot is not its genre colour`).toEqual(expected);
    }
  });

  it('still falls back for genuinely unparseable input', () => {
    expect(hexToRgb('rgb(oops)')).toEqual([148, 163, 184]);
    expect(hexToRgb('')).toEqual([148, 163, 184]);
  });
});
