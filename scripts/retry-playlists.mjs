// Retry pass for slugs that got rate-limited on the first pull; merges into playlists.json
import { readFileSync, writeFileSync } from 'fs';
const OUT = new URL('../soundtrack/', import.meta.url).pathname;
const playlists = JSON.parse(readFileSync(OUT + 'playlists.json', 'utf8'));
const cities = JSON.parse(readFileSync(OUT + 'cities.json', 'utf8'));
const slugs = [...new Set(cities.flatMap(c => c.genres.map(g => g.slug)))].filter(s => !playlists[s]);
console.log('retrying', slugs.length);
const sleep = ms => new Promise(r => setTimeout(r, ms));
let done = 0, fail = 0, i = 0;
async function one(slug, attempt = 1) {
  try {
    const r = await fetch(`https://everynoise.com/engenremap-${slug}.html`, { headers: { 'User-Agent': 'Mozilla/5.0' } });
    if (r.status === 429 || r.status >= 500) throw new Error(r.status);
    if (!r.ok) { fail++; return; }
    const ids = [...new Set([...(await r.text()).matchAll(/playlists?\/([A-Za-z0-9]{22})/g)].map(m => m[1]))];
    if (ids.length) playlists[slug] = { sound: ids[0], all: ids.slice(0, 4) };
    else fail++;
  } catch (e) {
    if (attempt < 4) { await sleep(1500 * attempt); return one(slug, attempt + 1); }
    fail++;
  }
}
await Promise.all(Array.from({ length: 4 }, async () => {
  while (i < slugs.length) { const s = slugs[i++]; await one(s); await sleep(150); if (++done % 150 === 0) console.log(done, 'fail', fail); }
}));
writeFileSync(OUT + 'playlists.json', JSON.stringify(playlists, null, 1));
console.log(`DONE retry: total coverage ${Object.keys(playlists).length}/1848, unresolved ${fail}`);
