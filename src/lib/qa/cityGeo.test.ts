import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { indexData } from '../data';
import type { City, GenreInfo } from '../types';

/**
 * QA-CORE: the GeoNames join behind WorldMap (public/data/citygeo.json).
 * A silently-missing or mis-joined city is a dot in the wrong ocean, so the
 * join is checked for completeness, range, uniqueness and real-world position.
 */

type LatLon = { lat: number; lon: number };

const cities: City[] = JSON.parse(readFileSync('public/data/cities.json', 'utf8'));
const genreMap: Record<string, GenreInfo> = JSON.parse(readFileSync('public/data/genres.json', 'utf8'));
const rawPlaylists = JSON.parse(readFileSync('public/data/playlists.json', 'utf8'));
const geo: Record<string, LatLon> = JSON.parse(readFileSync('public/data/citygeo.json', 'utf8'));
const data = indexData(cities, genreMap, rawPlaylists, geo);

/** Great-circle distance in km. */
function haversine(a: LatLon, b: LatLon): number {
  const R = 6371;
  const rad = (x: number) => (x * Math.PI) / 180;
  const dLat = rad(b.lat - a.lat);
  const dLon = rad(b.lon - a.lon);
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(rad(a.lat)) * Math.cos(rad(b.lat)) * Math.sin(dLon / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(h));
}

describe('citygeo.json — the GeoNames join', () => {
  it('covers every city exactly once, with no orphan entries', () => {
    for (const c of cities) expect(geo[c.slug], `${c.slug} has no coordinates`).toBeTruthy();
    for (const slug of Object.keys(geo)) {
      expect(data.cityBySlug.has(slug), `${slug} has coordinates but no city`).toBe(true);
    }
    expect(Object.keys(geo)).toHaveLength(cities.length);
  });

  it('holds finite coordinates inside the real lat/lon range', () => {
    for (const [slug, g] of Object.entries(geo)) {
      expect(Object.keys(g).sort(), slug).toEqual(['lat', 'lon']);
      expect(Number.isFinite(g.lat) && Number.isFinite(g.lon), slug).toBe(true);
      expect(g.lat >= -90 && g.lat <= 90, `${slug} lat ${g.lat}`).toBe(true);
      expect(g.lon >= -180 && g.lon <= 180, `${slug} lon ${g.lon}`).toBe(true);
    }
  });

  it('never falls back to Null Island or a shared placeholder point', () => {
    const seen = new Map<string, string>();
    for (const [slug, g] of Object.entries(geo)) {
      expect(g.lat === 0 && g.lon === 0, `${slug} sits at (0, 0)`).toBe(false);
      const key = `${g.lat},${g.lon}`;
      expect(seen.get(key), `${slug} shares a point with ${seen.get(key)}`).toBeUndefined();
      seen.set(key, slug);
    }
  });

  it('puts well-known cities where they actually are', () => {
    const known: Record<string, LatLon> = {
      paris: { lat: 48.85, lon: 2.35 },
      amsterdam: { lat: 52.37, lon: 4.89 },
      berlin: { lat: 52.52, lon: 13.41 },
      'london-england': { lat: 51.51, lon: -0.13 },
      tokyo: { lat: 35.69, lon: 139.69 },
      saopaulo: { lat: -23.55, lon: -46.64 },
      sydney: { lat: -33.87, lon: 151.21 },
      mexicocity: { lat: 19.43, lon: -99.13 },
      lagos: { lat: 6.45, lon: 3.39 },
      seoul: { lat: 37.57, lon: 126.98 },
      reykjavik: { lat: 64.14, lon: -21.9 },
    };
    for (const [slug, want] of Object.entries(known)) {
      expect(haversine(geo[slug], want), `${slug} is off the map`).toBeLessThan(25);
    }
  });

  it('keeps the demo route the right distance apart', () => {
    expect(haversine(geo.paris, geo.amsterdam)).toBeGreaterThan(380);
    expect(haversine(geo.paris, geo.amsterdam)).toBeLessThan(480);
    expect(haversine(geo.amsterdam, geo.berlin)).toBeGreaterThan(520);
    expect(haversine(geo.amsterdam, geo.berlin)).toBeLessThan(640);
  });

  it('keeps cities of one country within that country\'s plausible span', () => {
    // A bad join usually lands a city on the wrong continent, which shows up as
    // an implausible spread among cities sharing a country. The bound is the
    // country's real diagonal with headroom — this catches an ocean, not a border.
    const MAX_SPAN_KM: Record<string, number> = {
      USA: 9000, Russia: 9000, Canada: 6000, Australia: 4500, China: 5500,
      Brazil: 4500, India: 3600, Indonesia: 5500, Argentina: 4000, Kazakhstan: 3500,
    };
    const byCountry = new Map<string, string[]>();
    for (const c of cities) byCountry.set(c.country, [...(byCountry.get(c.country) ?? []), c.slug]);
    for (const [country, slugs] of byCountry) {
      if (slugs.length < 2) continue;
      const limit = MAX_SPAN_KM[country] ?? 3200;
      for (let i = 0; i < slugs.length; i++) {
        for (let j = i + 1; j < slugs.length; j++) {
          const d = haversine(geo[slugs[i]], geo[slugs[j]]);
          expect(d, `${country}: ${slugs[i]} and ${slugs[j]} are ${Math.round(d)}km apart`).toBeLessThan(limit);
        }
      }
    }
  });
});

describe('indexData — geo wiring', () => {
  it('passes the geo table through untouched', () => {
    expect(data.geo).toBe(geo);
    expect(data.geo.paris).toEqual(geo.paris);
  });

  it('defaults to an empty geo table so callers never read undefined', () => {
    expect(indexData([], {}, {}).geo).toEqual({});
    expect(indexData(cities, genreMap, rawPlaylists).geo).toEqual({});
  });

  it('resolves a coordinate for every city on the demo route', () => {
    for (const slug of ['paris', 'amsterdam', 'berlin']) {
      expect(data.geo[slug]).toBeTruthy();
      expect(data.cityBySlug.get(slug)).toBeTruthy();
    }
  });
});
