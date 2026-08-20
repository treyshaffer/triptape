# Data pipeline (prepared BEFORE the build window — disclosed prep)
These scripts scraped and cleaned the public Every Noise at Once dataset (everynoise.com,
Glenn McDonald's frozen Spotify-genre research site) into the JSON in `public/data/`:
- parse-everynoise.mjs  -> cities.json (314 cities, scored genres) + genres.json (6,291 genres w/ map x/y, preview mp3, example track)
- fetch-playlists.mjs / retry-playlists.mjs -> playlists.json ("The Sound of X" Spotify playlist ids, 100% coverage)
Everything under src/ was written during the 2-hour build window.
