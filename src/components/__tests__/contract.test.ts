/**
 * The architectural contract for src/components: props-driven, no data access.
 * These are the rules that do not fail locally but blow up at integration, so
 * they are asserted against the source text rather than behaviour.
 *
 * Not style policing — each rule below is something that changes who owns state.
 */
import { describe, test, expect } from 'vitest';

const sources = import.meta.glob('../*.{ts,tsx}', {
  eager: true,
  query: '?raw',
  import: 'default',
}) as Record<string, string>;

const files = Object.entries(sources).map(([path, text]) => ({
  name: path.replace('../', ''),
  text,
}));

/**
 * The app shells: they own trip state and (today) a preview <audio> element.
 * Everything else under src/components is a props-driven leaf.
 *
 * Deliberately a deny-list, not an allow-list of leaves — components are landing
 * every few minutes right now, and a new one should be held to the leaf rules by
 * default rather than being invisible to this file until someone remembers it.
 */
const SHELLS = ['TripTape.tsx'];

/** Third-party runtime deps a leaf may pull in (rendering only, no I/O). */
const ALLOWED_PACKAGES = ['react', 'topojson-client', 'topojson-specification'];

/**
 * Known, filed exceptions to the no-I/O rule. Each entry is a bug someone has
 * decided not to fix yet — see QA-BUGS — not a licence to add more.
 */
const IO_EXCEPTIONS: Record<string, string> = {
  // Fetches the land-110m topojson backdrop itself (qa-ui 14:41). Merged from
  // main; means the map cannot render offline and cannot be tested without a
  // network stub. Should take the topology as a prop like every other component.
  'WorldMap.tsx': 'fetch()',
};

const leaves = () => files.filter(f => !SHELLS.includes(f.name));

describe('component contract', () => {
  test('src/components is not empty and every shell listed still exists', () => {
    expect(files.length).toBeGreaterThan(0);
    for (const shell of SHELLS) expect(files.map(f => f.name)).toContain(shell);
  });

  test('leaves import only render-time deps, siblings, and ../lib/types', () => {
    // Shells are the composition layer — they are allowed to wire src/lib in
    // (TripTape drives `lib/audio`, which is the single global player, and is
    // exactly where that wiring belongs). Leaves stay strict.
    for (const { name, text } of leaves()) {
      const specifiers = [...text.matchAll(/from\s+'([^']+)'/g)].map(m => m[1]);
      for (const spec of specifiers) {
        const ok =
          ALLOWED_PACKAGES.includes(spec) ||
          spec === '../lib/types' ||
          (spec.startsWith('./') && !spec.includes('..'));
        expect(
          ok,
          `${name} imports "${spec}" — components may only use ${ALLOWED_PACKAGES.join('/')}, ./siblings, ../lib/types. ` +
            'Reaching into ../lib for anything but types means the component now owns data.',
        ).toBe(true);
      }
    }
  });

  test('no props-driven leaf reaches for data or globals it was not handed', () => {
    const banned = [
      [/\bfetch\s*\(/, 'fetch()'],
      [/\bXMLHttpRequest\b/, 'XMLHttpRequest'],
      [/\blocalStorage\b/, 'localStorage'],
      [/\bsessionStorage\b/, 'sessionStorage'],
      [/\bnew Audio\s*\(/, 'new Audio() — audio playback is the store\'s job'],
      [/\bimport\s*\(/, 'dynamic import()'],
      [/from\s+['"][^'"]*\.json['"]/, 'a .json import'],
    ] as const;
    for (const { name, text } of leaves()) {
      for (const [re, label] of banned) {
        if (IO_EXCEPTIONS[name] === label) continue;
        expect(re.test(text), `${name} uses ${label}`).toBe(false);
      }
    }
  });

  test('only a declared shell owns an audio element', () => {
    const owners = files.filter(f => /new Audio\s*\(/.test(f.text)).map(f => f.name);
    for (const o of owners) {
      expect(SHELLS, `${o} constructs an Audio but is not a declared shell`).toContain(o);
    }
  });

  test('every .tsx component default-exports a function', () => {
    for (const { name, text } of files.filter(f => f.name.endsWith('.tsx'))) {
      expect(text, `${name} has no default export`).toMatch(/export default function \w+/);
    }
  });

  test('SpotifyEmbed keeps loading="lazy" off the iframe (verified to break the carousel)', () => {
    const text = files.find(f => f.name === 'SpotifyEmbed.tsx')!.text;
    expect(text).toContain('open.spotify.com/embed/playlist/');
    // Strip comments first — the file documents the ban in prose, which is not
    // the same as shipping the attribute.
    const code = text.replace(/\/\*[\s\S]*?\*\//g, '').replace(/\/\/.*$/gm, '');
    expect(code).not.toMatch(/loading=["{]/);
  });
});
