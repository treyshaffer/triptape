import { readFileSync, readdirSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import type { CityTape } from '../types';

/**
 * QA-CORE: City Tape preview urls must still be playable.
 *
 * scripts/build-city-tapes.ts bakes Deezer CDN urls into static JSON, and those
 * urls are Akamai-signed with a short-lived `hdnea` token (`exp=<unix>`).
 * Once it lapses the tape is silent — no error in the UI, just nothing playing.
 * Spotify genre previews (p.scdn.co) are unsigned and are NOT affected.
 */

const DIR = 'public/data/cityplaylists';
const tapes = readdirSync(DIR)
  .filter(f => f.endsWith('.json'))
  .map(file => ({ file, tape: JSON.parse(readFileSync(`${DIR}/${file}`, 'utf8')) as CityTape }));

const expiryOf = (url: string): number | null => {
  const m = /[?&]hdnea=exp=(\d+)/.exec(url);
  return m ? Number(m[1]) : null;
};

describe('city tape preview urls', () => {
  it('have not expired', () => {
    const now = Math.floor(Date.now() / 1000);
    const stale: string[] = [];
    for (const { file, tape } of tapes) {
      for (const t of tape.tracks) {
        const exp = expiryOf(t.previewUrl);
        if (exp !== null && exp <= now) {
          stale.push(`${file}: ${t.artist} – ${t.title} expired ${Math.round((now - exp) / 60)}min ago`);
        }
      }
    }
    expect(
      stale,
      `${stale.length} baked Deezer preview url(s) have expired — "Play tape" is silent.\n` +
      `These are Akamai hdnea-signed and live only minutes from build time, so re-running\n` +
      `scripts/build-city-tapes.ts only buys another few minutes. See QA-BUGS.md.\n` +
      stale.slice(0, 5).join('\n'),
    ).toEqual([]);
  });

  it('still have a usable lifetime, not one measured in minutes', () => {
    const now = Math.floor(Date.now() / 1000);
    const signed = tapes.flatMap(({ file, tape }) =>
      tape.tracks.map(t => ({ file, exp: expiryOf(t.previewUrl) })).filter(x => x.exp !== null),
    );
    if (signed.length === 0) return; // urls are no longer signed — the durable fix landed
    const soonest = Math.min(...signed.map(x => x.exp!));
    expect(
      (soonest - now) / 3600,
      `the soonest tape preview expires in ${Math.round((soonest - now) / 60)} minutes — ` +
      `baking signed CDN urls into static JSON cannot survive a demo slot`,
    ).toBeGreaterThan(6);
  });

  it('keeps every track re-resolvable, so a fix has something to work with', () => {
    // deezerUrl carries a stable track id; the runtime Deezer proxy can mint a
    // fresh preview url from it, which signed static urls cannot do.
    for (const { file, tape } of tapes) {
      for (const t of tape.tracks) {
        expect(t.deezerUrl, `${file}: ${t.title} has no deezerUrl to re-resolve from`).toBeTruthy();
        expect(t.deezerUrl, `${file}: ${t.title}`).toMatch(/^https:\/\/www\.deezer\.com\/track\/\d+$/);
      }
    }
  });

  it('confirms Spotify genre previews are unsigned and unaffected', () => {
    const genres: Record<string, { previewUrl: string }> = JSON.parse(readFileSync('public/data/genres.json', 'utf8'));
    for (const [slug, g] of Object.entries(genres)) {
      expect(expiryOf(g.previewUrl), `${slug} preview is now signed — it will rot like the tapes`).toBeNull();
    }
  });
});
