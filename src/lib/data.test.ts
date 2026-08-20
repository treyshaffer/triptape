import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { indexData, searchCities } from './data';
import type { City } from './types';

const mk = (name: string, country: string, n: number): City => ({
  name, slug: name.toLowerCase(), fullName: name, region: '', country,
  genres: Array.from({ length: n }, (_, i) => ({
    slug: `g${i}`, name: `g${i}`, score: 1 - i * 0.01, color: '#888888', previewUrl: null, example: null, popularity: null,
  })),
});

describe('searchCities', () => {
  const cities = [mk('Paris', 'France', 53), mk('Parintins', 'Brazil', 2), mk('New Paris', 'USA', 5), mk('Lima', 'Peru', 9)];
  it('ranks name-prefix over word-prefix over substring', () => {
    expect(searchCities(cities, 'par').map(c => c.name)).toEqual(['Paris', 'Parintins', 'New Paris']);
  });
  it('matches by country as a last resort and respects limit', () => {
    expect(searchCities(cities, 'peru').map(c => c.name)).toEqual(['Lima']);
    expect(searchCities(cities, 'p', 2)).toHaveLength(2);
  });
});

// Data-quality gate: the real bundled dataset must satisfy the app contract.
describe('bundled dataset contract', () => {
  const cities: City[] = JSON.parse(readFileSync('public/data/cities.json', 'utf8'));
  const genres = JSON.parse(readFileSync('public/data/genres.json', 'utf8'));
  const playlists = JSON.parse(readFileSync('public/data/playlists.json', 'utf8'));
  const data = indexData(cities, genres, playlists);

  it('has 314 uniquely-slugged cities, each with ≥1 genre sorted by score', () => {
    expect(cities).toHaveLength(314);
    expect(data.cityBySlug.size).toBe(314);
    for (const c of cities) {
      expect(c.genres.length).toBeGreaterThan(0);
      for (let i = 1; i < c.genres.length; i++) expect(c.genres[i - 1].score >= c.genres[i].score).toBe(true);
    }
  });

  it('every city genre resolves to an embedding point and a playlist id', () => {
    for (const c of cities) for (const g of c.genres) {
      expect(genres[g.slug], `genre map missing ${g.slug}`).toBeTruthy();
      expect(data.playlists[g.slug], `playlist missing ${g.slug}`).toBeTruthy();
      expect(g.previewUrl).toMatch(/^https:\/\/p\.scdn\.co\//);
    }
  });

  it('demo route is rich enough to demo', () => {
    for (const slug of ['paris', 'amsterdam', 'berlin']) {
      expect(data.cityBySlug.get(slug)!.genres.length).toBeGreaterThanOrEqual(5);
    }
  });
});
