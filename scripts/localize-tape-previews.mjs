/**
 * Localize City Tape previews.
 *
 * scripts/build-city-tapes.ts bakes Deezer CDN urls into the tape JSON, but
 * those urls are Akamai-signed (`?hdnea=exp=…`) and die ~12 minutes after the
 * build — long before anyone demos. This downloads each preview once and
 * rewrites the tape to point at a static file under public/, so playback needs
 * no network and no token at runtime.
 *
 *   node scripts/localize-tape-previews.mjs [--force]
 *
 * Idempotent: a track whose mp3 is already on disk is skipped unless --force.
 * A track whose baked url has expired is re-resolved from its deezerUrl id via
 * the public Deezer API before downloading.
 */
import { readFileSync, writeFileSync, mkdirSync, existsSync, statSync, readdirSync } from 'node:fs';

const ROOT = new URL('../', import.meta.url).pathname;
const TAPES = ROOT + 'public/data/cityplaylists/';
const AUDIO = TAPES + 'audio/';
const COVERS = TAPES + 'covers/';
const PUBLIC_PREFIX = '/data/cityplaylists/audio/';
const COVER_PREFIX = '/data/cityplaylists/covers/';
const FORCE = process.argv.includes('--force');

mkdirSync(AUDIO, { recursive: true });
mkdirSync(COVERS, { recursive: true });

const trackId = t => /\/track\/(\d+)/.exec(t.deezerUrl ?? '')?.[1] ?? null;
const isExpired = url => {
  const m = /[?&]hdnea=exp=(\d+)/.exec(url ?? '');
  return m ? Number(m[1]) * 1000 <= Date.now() : false;
};
const isLocal = url => typeof url === 'string' && url.startsWith(PUBLIC_PREFIX);

async function freshUrl(id) {
  const res = await fetch(`https://api.deezer.com/track/${id}`);
  if (!res.ok) throw new Error(`deezer track ${id}: ${res.status}`);
  const json = await res.json();
  if (!json?.preview) throw new Error(`deezer track ${id}: no preview in response`);
  return json.preview;
}

async function download(url, dest, minBytes = 10_000) {
  const res = await fetch(url);
  if (!res.ok) throw new Error(`download ${res.status}`);
  const buf = Buffer.from(await res.arrayBuffer());
  if (buf.length < minBytes) throw new Error(`suspiciously small (${buf.length} bytes)`);
  writeFileSync(dest, buf);
  return buf.length;
}

/** Cover art is unsigned so it never expires, but localizing it keeps the
 *  tape panel working with no network at all. */
async function localizeCover(track, id) {
  if (!track.cover || track.cover.startsWith(COVER_PREFIX)) return 0;
  const dest = COVERS + id + '.jpg';
  const rel = COVER_PREFIX + id + '.jpg';
  if (!FORCE && existsSync(dest) && statSync(dest).size > 1_000) { track.cover = rel; return statSync(dest).size; }
  const n = await download(track.cover, dest, 1_000);
  track.cover = rel;
  return n;
}

let localized = 0, skipped = 0, refreshed = 0, failed = 0, bytes = 0;

for (const file of readdirSync(TAPES).filter(f => f.endsWith('.json'))) {
  const path = TAPES + file;
  const tape = JSON.parse(readFileSync(path, 'utf8'));
  let changed = false;

  for (const track of tape.tracks) {
    const id = trackId(track);
    if (!id) { console.warn(`  ! ${file}: "${track.title}" has no deezerUrl — cannot localize`); failed++; continue; }
    const dest = AUDIO + id + '.mp3';
    const rel = PUBLIC_PREFIX + id + '.mp3';

    if (!FORCE && existsSync(dest) && statSync(dest).size > 10_000) {
      if (track.previewUrl !== rel) { track.previewUrl = rel; changed = true; }
      skipped++; bytes += statSync(dest).size;
      try { const before = track.cover; bytes += await localizeCover(track, id); if (track.cover !== before) changed = true; }
      catch (err) { console.warn(`  ! ${file}: cover for ${id}: ${err.message}`); }
      continue;
    }

    let source = isLocal(track.previewUrl) ? null : track.previewUrl;
    try {
      if (!source || isExpired(source)) { source = await freshUrl(id); refreshed++; }
      bytes += await download(source, dest);
      track.previewUrl = rel;
      changed = true;
      localized++;
    } catch (err) {
      console.warn(`  ! ${file}: "${track.artist} – ${track.title}" (${id}): ${err.message}`);
      failed++;
    }
    try { await localizeCover(track, id); changed = true; }
    catch (err) { console.warn(`  ! ${file}: cover for ${id}: ${err.message}`); }
  }

  if (changed) writeFileSync(path, JSON.stringify(tape, null, 1));
  const localCovers = tape.tracks.filter(t => t.cover?.startsWith(COVER_PREFIX)).length;
  console.log(`${file}: ${tape.tracks.filter(t => isLocal(t.previewUrl)).length}/${tape.tracks.length} previews local, ${localCovers}/${tape.tracks.length} covers local`);
}

console.log(`\ndownloaded ${localized} (re-resolved ${refreshed}), reused ${skipped}, failed ${failed} — ${(bytes / 1e6).toFixed(1)} MB on disk`);
if (failed) process.exitCode = 1;
