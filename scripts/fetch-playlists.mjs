// One-time enrichment: resolve each city-genre's "The Sound of X" Spotify playlist IDs
// from everynoise genre pages. Output: soundtrack/playlists.json  slug -> {sound, intro, pulse, edge}
import { readFileSync, writeFileSync } from 'fs';
const OUT = new URL('../soundtrack/', import.meta.url).pathname;
const cities = JSON.parse(readFileSync(OUT + 'cities.json', 'utf8'));
const slugs = [...new Set(cities.flatMap(c => c.genres.map(g => g.slug)))];
const result = {}; let done = 0, fail = 0;
async function fetchOne(slug) {
  try {
    const r = await fetch(`https://everynoise.com/engenremap-${slug}.html`, { headers: { 'User-Agent': 'Mozilla/5.0' } });
    if (!r.ok) throw new Error(r.status);
    const html = await r.text();
    const ids = [...html.matchAll(/playlists?\/([A-Za-z0-9]{22})/g)].map(m => m[1]);
    const uniq = [...new Set(ids)];
    if (uniq.length) result[slug] = { sound: uniq[0], all: uniq.slice(0, 4) };
    else fail++;
  } catch { fail++; }
  if (++done % 200 === 0) console.log(`${done}/${slugs.length} (fail ${fail})`);
}
const POOL = 10;
let i = 0;
await Promise.all(Array.from({ length: POOL }, async () => {
  while (i < slugs.length) await fetchOne(slugs[i++]);
}));
writeFileSync(OUT + 'playlists.json', JSON.stringify(result, null, 1));
console.log(`DONE: ${Object.keys(result).length}/${slugs.length} slugs got playlist IDs; failures: ${fail}`);
