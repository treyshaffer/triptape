/**
 * City Tape generator — builds OUR OWN per-city playlist of real tracks from
 * the city's scored genre tags (NOT a scrape of everynoise's playlists).
 *
 *   npm run build:tapes -- paris amsterdam berlin     # demo cities (default)
 *   npm run build:tapes -- --all                      # all 314 (throttled,
 *                                                     # resumable via cache)
 *   npm run build:tapes -- --fresh paris amsterdam berlin
 *     Deezer preview urls expire after a few hours; --fresh re-fetches so the
 *     demo cities' tapes carry live audio. (Real fix: store deezer track ids
 *     and resolve previews at play time — same MusicProvider seam.)
 *
 * Sourcing per genre (Deezer, no auth): the everynoise exemplar artist's top
 * tracks, 3 related artists' top tracks, and a genre-name search. Every HTTP
 * response is cached under scripts/.cache/deezer/, so reruns are free and the
 * output is deterministic given cache + seed. Selection/scoring/constraints
 * live in src/lib/cityTape.ts (pure, unit-tested).
 */
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { assembleTape, parseExample, type TapeCandidate } from '../src/lib/cityTape.ts';
import type { City, GenreInfo } from '../src/lib/types.ts';

const ROOT = new URL('..', import.meta.url).pathname;
const CACHE = ROOT + 'scripts/.cache/deezer/';
mkdirSync(CACHE, { recursive: true });
mkdirSync(ROOT + 'public/data/cityplaylists', { recursive: true });

const cities: City[] = JSON.parse(readFileSync(ROOT + 'public/data/cities.json', 'utf8'));
const genreMap: Record<string, GenreInfo> = JSON.parse(readFileSync(ROOT + 'public/data/genres.json', 'utf8'));

const args = process.argv.slice(2).filter(a => !a.startsWith('--'));
const flags = new Set(process.argv.slice(2).filter(a => a.startsWith('--')));
const slugs = flags.has('--all') ? cities.map(c => c.slug) : args.length ? args : ['paris', 'amsterdam', 'berlin'];
const MAX_GENRES = 8;
const SEED = 1;

const sleep = (ms: number) => new Promise(r => setTimeout(r, ms));
let lastCall = 0;

const FRESH = flags.has('--fresh'); // bypass cache reads: Deezer preview urls expire after a few hours

async function deezer(path: string): Promise<any> {
  const key = CACHE + createHash('sha1').update(path).digest('hex') + '.json';
  if (!FRESH && existsSync(key)) return JSON.parse(readFileSync(key, 'utf8'));
  const wait = lastCall + 150 - Date.now(); // ~6 req/s, under Deezer's 50/5s quota
  if (wait > 0) await sleep(wait);
  lastCall = Date.now();
  for (let attempt = 1; ; attempt++) {
    const res = await fetch('https://api.deezer.com' + path);
    const json = await res.json();
    if (json?.error?.code === 4 && attempt < 5) { await sleep(1500 * attempt); continue; } // quota
    writeFileSync(key, JSON.stringify(json));
    return json;
  }
}

const toCandidate = (t: any, genreSlug: string, why: TapeCandidate['why']): TapeCandidate | null =>
  t?.preview
    ? {
        title: t.title ?? 'Untitled',
        artist: t.artist?.name ?? 'Unknown artist',
        previewUrl: t.preview,
        deezerUrl: t.link ?? null,
        cover: t.album?.cover_medium ?? null,
        genreSlug,
        why,
      }
    : null;

async function candidatesForGenre(slug: string): Promise<TapeCandidate[]> {
  const out: TapeCandidate[] = [];
  const exemplar = parseExample(genreMap[slug]?.example ?? null);
  if (exemplar) {
    const found = (await deezer(`/search/artist?limit=1&q=${encodeURIComponent(exemplar.artist)}`))?.data?.[0];
    if (found?.id) {
      for (const t of (await deezer(`/artist/${found.id}/top?limit=10`))?.data ?? [])
        out.push(toCandidate(t, slug, 'exemplar')!);
      const related = ((await deezer(`/artist/${found.id}/related?limit=3`))?.data ?? []).slice(0, 3);
      for (const r of related)
        for (const t of (await deezer(`/artist/${r.id}/top?limit=5`))?.data ?? [])
          out.push(toCandidate(t, slug, 'related')!);
    }
  }
  const name = genreMap[slug]?.name ?? slug;
  for (const t of (await deezer(`/search?limit=15&q=${encodeURIComponent(`"${name}"`)}`))?.data ?? [])
    out.push(toCandidate(t, slug, 'search')!);
  return out.filter(Boolean);
}

// Phase 1: source candidate pools for every requested city.
const pools = new Map<string, Record<string, TapeCandidate[]>>();
for (const slug of slugs) {
  const city = cities.find(c => c.slug === slug);
  if (!city) { console.error(`unknown city: ${slug}`); continue; }
  const byGenre: Record<string, TapeCandidate[]> = {};
  for (const g of city.genres.slice(0, MAX_GENRES)) byGenre[g.slug] = await candidatesForGenre(g.slug);
  pools.set(slug, byGenre);
  console.log(`${slug}: sourced ${Object.values(byGenre).flat().length} candidates across ${Object.keys(byGenre).length} genres`);
}

// Phase 2: cross-city artist counts (in how many OTHER cities' pools does the artist appear?).
const artistCities = new Map<string, Set<string>>();
for (const [slug, byGenre] of pools)
  for (const c of Object.values(byGenre).flat()) {
    const a = c.artist.trim().toLowerCase();
    (artistCities.get(a) ?? artistCities.set(a, new Set()).get(a)!).add(slug);
  }

// Phase 3: assemble + write.
for (const [slug, byGenre] of pools) {
  const city = cities.find(c => c.slug === slug)!;
  const countsElsewhere: Record<string, number> = {};
  for (const [artist, inCities] of artistCities)
    countsElsewhere[artist] = inCities.size - (inCities.has(slug) ? 1 : 0);
  const tape = assembleTape(slug, city.genres, byGenre, countsElsewhere, { total: 20, maxGenres: MAX_GENRES, seed: SEED });
  writeFileSync(ROOT + `public/data/cityplaylists/${slug}.json`, JSON.stringify(tape, null, 1));
  const why = tape.tracks.reduce((m: Record<string, number>, t) => ((m[t.why] = (m[t.why] ?? 0) + 1), m), {});
  const genresUsed = new Set(tape.tracks.map(t => t.genreSlug)).size;
  console.log(`${slug}: ${tape.tracks.length} tracks · ${genresUsed} genres · channels ${JSON.stringify(why)}`);
}
console.log('done.');
