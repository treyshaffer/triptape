# TripTape

Hear your trip before you take it. Enter a multi-city itinerary and TripTape builds the
journey's soundtrack from what locals in each city actually listen to: per-city genre
profiles with 30-second previews, embedded Spotify playlists, and a generated Trip Mix
that traces the whole route.

Data comes from [Every Noise at Once](https://everynoise.com), Glenn McDonald's
Spotify-genre research project: 314 cities with distinctiveness-scored genres, and 6,291
genres with coordinates in a 2D sound-similarity embedding, preview audio, and "The Sound
of X" playlists. The dataset was scraped and cleaned ahead of the build window; see
`scripts/README.md` for provenance.

## Run

```sh
npm i
npm run dev    # world map + itinerary builder; try Paris -> Amsterdam -> Berlin
npm test
npm run build
```

## How it works

Three layers, dependencies pointing down only:

- `src/components/` — presentational React. Props in, callbacks out; no data access.
- `src/App.tsx` — wiring and state.
- `src/lib/` — the engine: pure TypeScript, React-free, tested. Data loading and city
  search (`data.ts`), the Trip Mix generator (`comboPlaylist.ts`), per-city playlist
  assembly (`cityTape.ts`), the whole-trip tape (`tripTape.ts`), seam interpolation
  (`journey.ts`), the super-genre classifier and Taste Lens (`superGenres.ts`), seeded
  randomness (`random.ts`), a singleton preview player (`audio.ts`), and the provider
  layer (`providers/`).
- `public/data/` — static JSON is the backend at this scale (314 cities). At real scale
  this becomes a database and server-side search behind the same interfaces.

All audio and playlists resolve through the `MusicProvider` interface. `LocalProvider`
answers from bundled data — real Spotify preview mp3s and no-auth playlist embeds — so the
app never blocks on an external API. `DeezerProvider` (`?provider=deezer`) is the live
implementation, falling back to local per call. An OAuth'd Spotify client would be a third
implementation of the same two methods.

The Trip Mix generator: stops group into per-city chapters in itinerary order; scores are
normalized within each leg so a 21-genre city competes fairly with a 165-genre one; a genre
shared by two cities plays only where it scores highest; each chapter opens with the genre
nearest in the everynoise embedding to the previous chapter's close (marked as a bridge);
and a seeded RNG draws from a score-weighted pool, so a remix is a fresh-but-honest
variation and the same seed always rebuilds the same mix.

Layered on top of the same embedding and seeds: **City Tapes** (per-city playlists of
real tracks generated from genre tags via three Deezer sourcing channels, with cross-city
artist-IDF so 96% of songs appear on exactly one city's tape); the **Trip Tape** (one
playlist for the whole journey, composed client-side from the city tapes,
artist-unique across the trip); the **Journey view** (the mix with its seams made
audible — transit stops walk the embedding between cities, waypoint count scaled to seam
distance); and the **Taste Lens** (8 super-genres bootstrapped by keyword-seeded kNN label
propagation over the embedding — filtering bends every generator toward your taste, and
cities with no native match get taste-translated to their closest genres instead of
filtered out).

## AI workflow

Built in a two-hour window using parallel Claude Code sessions on git worktrees: an engine
session and a UI session developing against a shared types contract (`src/lib/types.ts`),
plus two QA sessions continuously merging the dev branches, running the suites, and
committing fixes on their own branches for a human integrator to merge. Dataset prep ran
before the window and is disclosed in `scripts/README.md`.
