# TripTape 🎧✈️

**Hear your trip before you take it.** Enter a multi-city itinerary and TripTape builds the
soundtrack of the journey from what locals in each city actually listen to — per-city
playlists you can flip through, 30-second previews, embedded Spotify playlists, and a
live-generated **Trip Mix** that traces the whole route.

Data: [Every Noise at Once](https://everynoise.com) (Glenn McDonald's Spotify-genre research
project) — 314 cities with distinctiveness-scored genres, and 6,291 genres with positions in
a 2D sound-similarity embedding, preview audio, and official "The Sound of X" playlists.

## Run it

```sh
npm i
npm run dev     # then build a trip — or click "Demo trip" for Paris → Amsterdam → Berlin
npm test        # 12 tests: engine behavior + a contract gate over the bundled dataset
```

## Feature tour

- **World listening map** — all 314 cities on a real map (GeoNames join, see
  `scripts/build-geo.mjs`), dots colored by top genre and sized by sonic richness.
  Click a dot to hear that city; ⌘-click adds it to the trip.
- **Itinerary builder** — typeahead over the dataset, ordered, reorderable legs.
- **City cards** — each leg's ranked genres with previews and Spotify embeds, plus
  **"Play the Sound of ‹city›"**: a weighted sampler across the city's genres.
  Under the hood a city sampler is literally a one-leg Trip Mix — same engine call.
- **Trip Mix** — the generated cross-city playlist (algorithm below), with 🎲 remix,
  play-all radio, and per-stop "tracks ▾" expansion resolved through the provider
  interface (live Deezer with `?provider=deezer`, bundled data otherwise).
- **Route through music-space** — the mix drawn as a path across the actual
  everynoise 2D genre embedding, bridges emphasized where two cities' sounds meet.

## Architecture

Three layers, dependency arrows pointing down only:

```
src/components/*         UI: props in, callbacks out. No data fetching, no singletons.
src/App.tsx              Wiring: owns state, feeds components from lib.
src/lib/                 Core: pure TypeScript, React-free (audio.ts's hook excepted).
  data.ts                Load + index the dataset; ranked city search.
  comboPlaylist.ts       Trip Mix generator (see below).
  providers/             MusicProvider interface + Local (default) and Deezer (live API).
  audio.ts               Singleton preview player — one 30s clip at a time, app-wide.
public/data/*.json       The dataset. Static JSON *is* the backend at this scale
                         (314 cities / 2,157 city-genre pairs). At real scale this becomes
                         a DB + server-side search; the interfaces wouldn't change.
scripts/                 Data pipeline. Everynoise parsing ran BEFORE the build window
                         (see scripts/README.md); build-geo.mjs (GeoNames lat/lon join,
                         280/314 matched + 34 curated overrides) was written live.
```

**The Spotify-API-never-blocks rule.** Everything musical resolves through the
`MusicProvider` interface. The default `LocalProvider` answers instantly from bundled data —
and that "mock" is real Spotify content: preview mp3s off Spotify's CDN and playlist embeds
that need no auth. `DeezerProvider` (`?provider=deezer`) is the live-API implementation with
per-call fallback to local. An OAuth'd Spotify Web API client would be a third implementation
of the same two methods.

**The Trip Mix algorithm** (`src/lib/comboPlaylist.ts`) — per-city playlists are static data,
so the combined playlist is where generation actually happens:
1. Chapters, not shuffle — stops group by city, in itinerary order. It reads as a journey.
2. Scores normalize *within* each leg, so a 21-genre city competes fairly with a 165-genre one.
3. Cross-city duplicate genres play only where they're most distinctive.
4. **Bridges:** each chapter opens with its genre nearest (Euclidean, in the everynoise 2D
   embedding) to the genre the previous chapter ended on — the seams sound smooth, and the
   UI marks them ⌁.
5. **Remix:** a seeded PRNG re-picks from a score-weighted candidate pool. Every seed is a
   fresh-but-plausible variation; the same seed always rebuilds the same mix (seed shown in UI).

## How AI was used

- **Before the window (disclosed prep):** AI agents scouted and validated the dataset —
  scraped/cleaned it (`scripts/`), liveness-checked every demo-route preview and playlist,
  and killed a planned "sonic twin cities" feature when three similarity metrics all
  produced big-city-biased noise. Evidence over vibes.
- **During the window:** two parallel Claude sessions on git worktrees. This (core) session
  wrote `lib/` test-first and an integration skeleton, browser-verified end-to-end before
  merging; the UI session built components against `types.ts` contracts and fixture data
  only — interface-first split means the merge is additive, not conflicting.
- **Division of labor:** contracts, algorithm design, scope cuts, and review stayed human;
  AI filled in implementations against tests and did the verification legwork.
