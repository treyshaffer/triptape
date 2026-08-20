// Parses cached Every Noise at Once pages into clean JSON for the trip-soundtrack app.
// Sources (fetched 2026-08-20, site frozen since 2023): everynoise.com/ and /cities.html
import { readFileSync, writeFileSync } from 'fs';

const RAW = new URL('../raw/', import.meta.url).pathname;
const OUT = new URL('../soundtrack/', import.meta.url).pathname;

const decode = s => s
  .replace(/&quot;/g, '"').replace(/&amp;/g, '&')
  .replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&#39;/g, "'");
const slugify = s => decode(s).toLowerCase().replace(/[^a-z0-9]/g, '');

// --- 1. Genre map: 6,291 divs with position, color, popularity, preview mp3, example track
const main = readFileSync(RAW + 'everynoise.html', 'utf8');
const genreRe = /<div id=item\d+ preview_url="([^"]*)"[^>]*style="color: (#\w{6}); top: (\d+)px; left: (\d+)px; font-size: (\d+)%"[^>]*title="e\.g\. ([^"]*)"[^>]*>([^<]+)</g;
const genres = {};
let m;
while ((m = genreRe.exec(main))) {
  const [, previewUrl, color, top, left, size, example, name] = m;
  genres[slugify(name)] = {
    name: decode(name), color,
    x: +left, y: +top, popularity: +size,
    previewUrl, example: decode(example),
  };
}

// --- 2. Cities: 315 rows of <td class=city title="City, Region, Country"> + scored statpacks
const citiesHtml = readFileSync(RAW + 'cities.html', 'utf8');
const cityRe = /<td class=city title="([^"]+)">([^<]+)<\/td><td>(.*?)<\/td>/g;
const statRe = /<span class=instat>([\d.]+)<\/span><a href="engenremap-([a-z0-9]+)\.html"[^>]*style="color: (#\w{6})">([^<]+)<\/a>/g;
const cities = [];
let joined = 0, total = 0;
while ((m = cityRe.exec(citiesHtml))) {
  const [, fullTitle, shortName, packs] = m;
  const parts = fullTitle.split(', ');
  const city = {
    name: decode(shortName),
    slug: slugify(shortName),
    fullName: decode(fullTitle),
    region: parts.length > 2 ? parts[1] : '',
    country: parts[parts.length - 1],
    genres: [],
  };
  let s;
  while ((s = statRe.exec(packs))) {
    const [, score, slug, color, gname] = s;
    total++;
    const g = genres[slug];
    if (g) joined++;
    city.genres.push({
      slug, name: decode(gname), score: +score, color,
      previewUrl: g?.previewUrl ?? null,
      example: g?.example ?? null,
      popularity: g?.popularity ?? null,
    });
  }
  city.genres.sort((a, b) => b.score - a.score);
  cities.push(city);
}

// Merge true duplicates (same city+region listed twice, e.g. Hong Kong under two countries)
for (let i = cities.length - 1; i > 0; i--) {
  const c = cities[i];
  const twin = cities.slice(0, i).find(t => t.slug === c.slug && slugify(t.region) === slugify(c.region));
  if (twin) {
    for (const g of c.genres) if (!twin.genres.some(t => t.slug === g.slug)) twin.genres.push(g);
    twin.genres.sort((a, b) => b.score - a.score);
    if (twin.name === 'Hong Kong') twin.country = 'Hong Kong';
    cities.splice(i, 1);
  }
}

// De-dupe slugs: same short name in multiple places -> append region/country slug
const bySlug = {};
cities.forEach(c => (bySlug[c.slug] ??= []).push(c));
for (const group of Object.values(bySlug))
  if (group.length > 1)
    for (const c of group) c.slug = slugify(c.name) + '-' + slugify(c.region || c.country);

writeFileSync(OUT + 'cities.json', JSON.stringify(cities, null, 1));
writeFileSync(OUT + 'genres.json', JSON.stringify(genres, null, 1));
console.log(`genres parsed: ${Object.keys(genres).length}`);
console.log(`cities parsed: ${cities.length}`);
console.log(`city-genre pairs: ${total}, joined to genre map: ${joined} (${(100*joined/total).toFixed(1)}%)`);
console.log(`pairs with previewUrl: ${cities.flatMap(c=>c.genres).filter(g=>g.previewUrl).length}`);
const sample = cities.find(c => c.slug === 'paris');
console.log('sample Paris top-3:', JSON.stringify(sample.genres.slice(0,3), null, 1));
