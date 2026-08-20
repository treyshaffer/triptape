// Join our 314 everynoise cities to GeoNames (cities15000, CC-BY) for lat/lon.
// Match: same country + diacritic-normalized name slug; highest population wins.
// Non-city entries (Indian states, islands, regions) come from OVERRIDES.
import { readFileSync, writeFileSync } from 'fs';

const CC = { USA:'US','United Kingdom':'GB',India:'IN',Canada:'CA',Germany:'DE',Italy:'IT',Brazil:'BR',Australia:'AU',France:'FR',Sweden:'SE',Netherlands:'NL',Spain:'ES',Mexico:'MX','New Zealand':'NZ',Ireland:'IE','South Africa':'ZA',Switzerland:'CH',Finland:'FI',Norway:'NO',Austria:'AT',Israel:'IL',Colombia:'CO',Turkey:'TR',Russia:'RU','Czech Republic':'CZ',Greece:'GR',Belgium:'BE',Japan:'JP',China:'CN',Indonesia:'ID',Argentina:'AR',Denmark:'DK',Portugal:'PT','Hong Kong':'HK',Chile:'CL',Hungary:'HU',Iceland:'IS',Uruguay:'UY',Peru:'PE',Cuba:'CU',Ukraine:'UA',Serbia:'RS',Venezuela:'VE',Slovakia:'SK',Jamaica:'JM',Iran:'IR',Slovenia:'SI',Nigeria:'NG',Estonia:'EE',Latvia:'LV',Bulgaria:'BG',Bangladesh:'BD',Philippines:'PH','South Korea':'KR',Belarus:'BY',Poland:'PL','Sri Lanka':'LK',Macao:'MO',Thailand:'TH',Lithuania:'LT',Senegal:'SN','Bosnia and Herzegovina':'BA',Angola:'AO',Georgia:'GE','North Macedonia':'MK',Croatia:'HR',Malaysia:'MY','United Arab Emirates':'AE','Puerto Rico':'PR',Ecuador:'EC',Romania:'RO',Egypt:'EG',Nepal:'NP' };

const norm = s => s.normalize('NFD').replace(/[̀-ͯ]/g,'').toLowerCase().replace(/[^a-z0-9]/g,'');

// slug -> [lat, lon]. Regions get sensible centroids; spellings GeoNames
// transliterates differently (Koeln, Zuerich, Malmoe...) are pinned directly.
const OVERRIDES = {
  mumbaibombay: [19.076, 72.877], cologne: [50.937, 6.96], kolkatacalcutta: [22.573, 88.364],
  zurich: [47.374, 8.541], kiev: [50.45, 30.524], frankfurt: [50.11, 8.682],
  sicily: [37.6, 14.015], stpetersburg: [59.939, 30.316], westbengal: [22.99, 87.85],
  bangalore: [12.972, 77.594], denhaag: [52.078, 4.312], corsica: [42.15, 9.1],
  gujarat: [22.69, 71.57], southtyrol: [46.5, 11.35], tampabay: [27.95, -82.46],
  orangecounty: [33.7, -117.77], haryana: [29.06, 76.09], bihar: [25.68, 85.6],
  odisha: [20.44, 84.4], dusseldorf: [51.227, 6.773], malm: [55.605, 13.003],
  londonderry: [54.997, -7.309], paisvasco: [43.04, -2.62], uttarakhand: [30.09, 79.32],
  manipur: [24.75, 93.95], assam: [26.2, 92.94], newcastle: [54.978, -1.618],
  jammuandkashmir: [34.08, 74.8], cornwall: [50.4, -4.75], victoriabc: [48.428, -123.365],
  friesland: [53.16, 5.78], newbrunswick: [45.96, -66.64], rebro: [59.274, 15.207],
  berne: [46.948, 7.447],
};

const rows = readFileSync('/tmp/cities15000.txt','utf8').split('\n').map(l => l.split('\t'));
// geonames columns: 1=name 2=asciiname 3=alternatenames 4=lat 5=lon 8=country code 14=population
const byKey = new Map();
for (const r of rows) {
  if (r.length < 15) continue;
  const key = r[8] + '|' + norm(r[2]);
  const pop = +r[14];
  if (!byKey.has(key) || byKey.get(key).pop < pop) byKey.set(key, { lat: +r[4], lon: +r[5], pop });
}

const cities = JSON.parse(readFileSync('public/data/cities.json','utf8'));
const geo = {}; const misses = [];
for (const c of cities) {
  if (OVERRIDES[c.slug]) { const [lat, lon] = OVERRIDES[c.slug]; geo[c.slug] = { lat, lon }; continue; }
  const hit = byKey.get((CC[c.country] ?? '??') + '|' + norm(c.name));
  if (hit) geo[c.slug] = { lat: hit.lat, lon: hit.lon };
  else misses.push(`${c.slug} (${c.name}, ${c.region}, ${c.country})`);
}
writeFileSync('public/data/citygeo.json', JSON.stringify(geo, null, 1));
console.log(`matched ${Object.keys(geo).length}/${cities.length}`);
if (misses.length) console.log('MISSES:\n' + misses.join('\n'));
