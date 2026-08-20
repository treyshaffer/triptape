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
const PUBLIC_PREFIX = '/data/cityplaylists/audio/';
const FORCE = process.argv.includes('--force');

mkdirSync(AUDIO, { recursive: true });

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

async function download(url, dest) {
  const res = await fetch(url);
  if (!res.ok) throw new Error(`download ${res.status}`);
  const buf = Buffer.from(await res.arrayBuffer());
  if (buf.length < 10_000) throw new Error(`suspiciously small (${buf.length} bytes)`);
  writeFileSync(dest, buf);
  return buf.length;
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
  }

  if (changed) writeFileSync(path, JSON.stringify(tape, null, 1));
  console.log(`${file}: ${tape.tracks.filter(t => isLocal(t.previewUrl)).length}/${tape.tracks.length} previews local`);
}

console.log(`\ndownloaded ${localized} (re-resolved ${refreshed}), reused ${skipped}, failed ${failed} — ${(bytes / 1e6).toFixed(1)} MB on disk`);
if (failed) process.exitCode = 1;
