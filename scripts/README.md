# Data pipeline

## Prepared BEFORE the build window (disclosed prep — archival)
These scraped and cleaned the public Every Noise at Once dataset (everynoise.com, Glenn
McDonald's frozen Spotify-genre research site) into the JSON now in `public/data/`. They
are kept as provenance; their relative paths reference the original prep tree and they are
not meant to be re-run from here:
- `parse-everynoise.mjs` → cities.json (314 cities, scored genres) + genres.json (6,291
  genres w/ embedding x/y, preview mp3, example track)
- `fetch-playlists.mjs` / `retry-playlists.mjs` → playlists.json ("The Sound of X"
  Spotify playlist ids, 100% coverage)

## Written DURING the build window (runnable)
- `build-geo.mjs` → public/data/citygeo.json. Joins cities to GeoNames cities15000
  (CC-BY; expects the extracted dump at /tmp/cities15000.txt) by country +
  diacritic-normalized name, highest population wins; 34 curated overrides for regions
  and transliterations. 314/314 matched.
- `build-city-tapes.ts` (`npm run build:tapes`) → public/data/cityplaylists/*.json.
  Generates the per-city tapes from Deezer (three sourcing channels, disk cache under
  scripts/.cache/). `-- --all` for all 314; `-- --fresh <cities>` re-fetches because
  Deezer preview urls expire after a few hours — run for the demo cities before presenting.

Everything under src/ was written during the build window.
