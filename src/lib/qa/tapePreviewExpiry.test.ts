import { readFileSync, readdirSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import type { CityTape } from '../types';

/**
 * QA-CORE: City Tape previews must not be able to rot.
 *
 * scripts/build-city-tapes.ts sources previews from Deezer, whose CDN urls are
 * Akamai-signed with a short-lived `hdnea` token (`exp=<unix>`) — they died
 * ~12 minutes after the build, silently, with nothing playing and no error.
 * scripts/localize-tape-previews.mjs now downloads them into public/ so the
 * tape plays from static files. These tests keep it that way.
 * Spotify genre previews (p.scdn.co) are unsigned and were never affected.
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

  it('carry no expiring signature at all', () => {
    const signed = tapes.flatMap(({ file, tape }) =>
      tape.tracks.filter(t => expiryOf(t.previewUrl) !== null).map(t => `${file}: ${t.artist} – ${t.title}`),
    );
    expect(
      signed,
      `${signed.length} preview(s) are signed CDN urls again — they will expire minutes after build.\n` +
      `Run: node scripts/localize-tape-previews.mjs`,
    ).toEqual([]);
  });

  it('are served from our own static files, not a third-party CDN', () => {
    for (const { file, tape } of tapes) {
      for (const t of tape.tracks) {
        expect(
          t.previewUrl.startsWith('/data/cityplaylists/audio/'),
          `${file}: "${t.title}" still points at ${t.previewUrl.slice(0, 60)}… — run scripts/localize-tape-previews.mjs`,
        ).toBe(true);
      }
    }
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
